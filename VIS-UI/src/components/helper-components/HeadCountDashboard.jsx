import React, { useEffect, useMemo, useState } from "react";
import "../../styles/incident.scss";
import {
  Users,
  TrendingUp,
  Calendar,
  Activity,
  Zap,
  Clock,
  BarChart3,
  Camera,
  Download,
} from "lucide-react";
import * as XLSX from "xlsx";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  Filler,
} from "chart.js";
import { Bar } from "react-chartjs-2";
import { HTTP_METHODS, invokeApi } from "../../utils/http-service";
import { HOSTNAME, REST_URLS } from "../../utils/endpoints";
import {
  Autocomplete,
  TextField,
  ToggleButtonGroup,
  ToggleButton,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
} from "@mui/material";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import dayjs from "dayjs";
import {
  useBranch,
  getCameraId,
  normalizeBranchName,
} from "../../context/branch-context";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  Filler
);

export function normalizeLabel(value) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ") // collapse internal whitespace
    .toUpperCase(); // canonical case for comparison/grouping
}

export function toTitleCase(value) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function sumBucketArrays(arrays, keyField, valueFields) {
  const map = new Map();
  arrays.forEach((arr) => {
    (arr || []).forEach((item) => {
      const key = item[keyField];
      const existing = map.get(key);
      if (!existing) {
        map.set(key, { ...item });
      } else {
        valueFields.forEach((field) => {
          existing[field] = (existing[field] || 0) + (item[field] || 0);
        });
      }
    });
  });
  return [...map.values()];
}

async function fetchCombinedBuckets(url, cameraIds, params, keyField, valueFields) {
  if (!cameraIds || cameraIds.length === 0) {
    const res = await invokeApi(HTTP_METHODS.GET, url, null, params);
    return !res?.message ? res : [];
  }
  const results = await Promise.all(
    cameraIds.map((id) =>
      invokeApi(HTTP_METHODS.GET, url, null, { ...params, camera: id }).catch(
        () => null
      )
    )
  );
  const valid = results.filter((res) => res && !res.message);
  return sumBucketArrays(valid, keyField, valueFields);
}

async function fetchCombinedSlots(url, cameraIds, params) {
  const unwrapSlots = (res) => (res && Array.isArray(res.slots) ? res.slots : []);
  if (!cameraIds || cameraIds.length === 0) {
    const res = await invokeApi(HTTP_METHODS.GET, url, null, params);
    return unwrapSlots(res);
  }
  const results = await Promise.all(
    cameraIds.map((id) =>
      invokeApi(HTTP_METHODS.GET, url, null, { ...params, camera: id }).catch(
        () => null
      )
    )
  );
  const arrays = results.filter(Boolean).map(unwrapSlots);
  return sumBucketArrays(arrays, "startTime", ["count"]);
}

// Empty state component
const EmptyState = ({ icon: Icon, message }) => (
  <div className="flex flex-col items-center justify-center py-12 text-gray-400">
    <Icon className="h-16 w-16 mb-4 opacity-30" />
    <p className="text-lg font-medium">{message}</p>
    <p className="text-sm mt-1">No data available for this period</p>
  </div>
);

// Camera Autocomplete Component using MUI
const CameraAutocomplete = ({ cameras, selectedCamera, onSelect, onClear }) => {
  return (
    <div className="w-full max-w-md">
      <Autocomplete
        value={selectedCamera}
        onChange={(event, newValue) => {
          if (newValue) {
            onSelect(newValue);
          } else {
            onClear();
          }
        }}
        options={cameras}
        getOptionLabel={(option) => option.name || ""}
        renderOption={(props, option) => (
          <li {...props} key={option.id}>
            <div className="flex flex-col">
              <span className="font-medium text-gray-900">{option.name}</span>
              <span className="text-sm text-gray-500">{option.location}</span>
            </div>
          </li>
        )}
        renderInput={(params) => (
          <TextField
            {...params}
            placeholder="Search and select a camera..."
            variant="outlined"
            size="small"
            InputProps={{
              ...params.InputProps,
              startAdornment: (
                <>
                  <Camera className="h-5 w-5 text-gray-400 ml-2" />
                  {params.InputProps.startAdornment}
                </>
              ),
            }}
          />
        )}
        isOptionEqualToValue={(option, value) => option.id === value.id}
        noOptionsText="No cameras found"
        clearText="Clear selection"
        openText="Open"
        closeText="Close"
      />
    </div>
  );
};

// Hierarchical camera filter: Branch / Block / Floor / Individual Camera.
const CameraFilterControls = ({
  cameras,
  branchOptions,
  selectedBranchFilter,
  onBranchChange,
  filterMode,
  onFilterModeChange,
  blockOptions,
  selectedBlockKey,
  onBlockChange,
  floorOptions,
  selectedFloorKey,
  onFloorChange,
  selectedCamera,
  onCameraSelect,
  onCameraClear,
}) => {
  return (
    <div className="flex flex-col gap-3 w-full sm:w-auto">
      <FormControl size="small" sx={{ minWidth: 220 }}>
        <InputLabel id="branch-filter-label">Branch</InputLabel>
        <Select
          labelId="branch-filter-label"
          label="Branch"
          value={selectedBranchFilter || ""}
          onChange={(event) => onBranchChange(event.target.value || null)}
        >
          <MenuItem value="">All branches</MenuItem>
          {branchOptions.map((b) => (
            <MenuItem key={b.name} value={b.name}>
              {b.name}
            </MenuItem>
          ))}
        </Select>
      </FormControl>

      <ToggleButtonGroup
        value={filterMode}
        exclusive
        size="small"
        onChange={(event, value) => value && onFilterModeChange(value)}
        sx={{
          gap: 1,
          "& .MuiToggleButtonGroup-grouped": {
            border: "1px solid rgba(0, 0, 0, 0.12) !important",
            borderRadius: "4px !important",
            marginRight: 0,
          },
        }}
      >
        <ToggleButton value="block">Block</ToggleButton>
        <ToggleButton value="floor">Floor</ToggleButton>
        <ToggleButton value="camera">Individual Camera</ToggleButton>
      </ToggleButtonGroup>

      {filterMode === "block" && (
        <FormControl size="small" sx={{ minWidth: 220 }}>
          <InputLabel id="block-filter-label">Block</InputLabel>
          <Select
            labelId="block-filter-label"
            label="Block"
            value={selectedBlockKey || ""}
            onChange={(event) => onBlockChange(event.target.value || null)}
          >
            <MenuItem value="">All Blocks</MenuItem>
            {blockOptions.map((opt) => (
              <MenuItem key={opt.key} value={opt.key}>
                {opt.label}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      )}

      {filterMode === "floor" && (
        <div className="flex flex-col sm:flex-row gap-3">
          <FormControl size="small" sx={{ minWidth: 220, flex: 1 }}>
            <InputLabel id="floor-block-filter-label">Block</InputLabel>
            <Select
              labelId="floor-block-filter-label"
              label="Block"
              value={selectedBlockKey || ""}
              onChange={(event) => onBlockChange(event.target.value || null)}
            >
              <MenuItem value="">Select a block</MenuItem>
              {blockOptions.map((opt) => (
                <MenuItem key={opt.key} value={opt.key}>
                  {opt.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControl
            size="small"
            sx={{ minWidth: 220, flex: 1 }}
            disabled={!selectedBlockKey}
          >
            <InputLabel id="floor-filter-label">Floor</InputLabel>
            <Select
              labelId="floor-filter-label"
              label="Floor"
              value={selectedFloorKey || ""}
              onChange={(event) => onFloorChange(event.target.value || null)}
            >
              <MenuItem value="">
                {selectedBlockKey ? "All Floors" : "Select a block first"}
              </MenuItem>
              {floorOptions.map((opt) => (
                <MenuItem key={opt.key} value={opt.key}>
                  {opt.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </div>
      )}

      {filterMode === "camera" && (
        <CameraAutocomplete
          cameras={cameras}
          selectedCamera={selectedCamera}
          onSelect={onCameraSelect}
          onClear={onCameraClear}
        />
      )}
    </div>
  );
};

const formatHourRange = (hourStr) => {
  const [start, end] = hourStr.split("-");
  const startNum = parseInt(start);
  const endNum = parseInt(end);

  const formatTime = (num) => {
    if (num === 0) return "12 AM";
    if (num === 12) return "12 PM";
    if (num < 12) return `${num} AM`;
    return `${num - 12} PM`;
  };

  return { startLabel: formatTime(startNum), endLabel: formatTime(endNum) };
};

const formatSlotTime = (isoString) => dayjs(isoString).format("h:mm A");

const formatSlotRange = (slot) =>
  `${formatSlotTime(slot.startTime)} - ${formatSlotTime(slot.endTime)}`;

const HeadcountDistributionChart = ({
  data,
  subtitle,
  selectedSlot,
  onSlotSelect,
  filterControls,
  dateControls,
  exportButton,
}) => {
  const hasData = data.length > 0;

  const chartData = {
    labels: data.map((d) => formatSlotRange(d)),
    datasets: [
      {
        label: "Headcount",
        data: data.map((d) => d.count),
        backgroundColor: data.map((d) =>
          selectedSlot && selectedSlot.startTime === d.startTime
            ? "rgba(99, 102, 241, 0.9)"
            : "rgba(99, 102, 241, 0.35)"
        ),
        borderRadius: 4,
        maxBarThickness: 28,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    onClick: (event, elements) => {
      if (elements.length > 0) {
        onSlotSelect(data[elements[0].index]);
      }
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: "rgba(0, 0, 0, 0.8)",
        padding: 12,
        titleFont: { size: 14, weight: "bold" },
        bodyFont: { size: 13 },
        callbacks: {
          title: (context) => formatSlotRange(data[context[0].dataIndex]),
          label: (context) => `Headcount: ${context.parsed.y}`,
        },
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        grid: { color: "rgba(0, 0, 0, 0.05)" },
        ticks: { stepSize: 1, font: { size: 11 } },
      },
      x: {
        grid: { display: false },
        ticks: { font: { size: 9 }, maxRotation: 60, minRotation: 60 },
      },
    },
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-1">
        <div className="flex items-center gap-3">
          <Activity className="h-5 w-5 text-indigo-500" />
          <h2 className="text-lg font-semibold text-gray-900">
            Headcount Distribution
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          {filterControls}
          {exportButton}
        </div>
      </div>
      {subtitle && (
        <p className="text-sm text-gray-500 mb-4 ml-8">{subtitle}</p>
      )}
      <div className="flex flex-wrap items-end gap-3 mb-5">{dateControls}</div>
      {hasData ? (
        <>
          <div style={{ height: "320px" }}>
            <Bar data={chartData} options={options} />
          </div>
          <div className="mt-4 pt-3 border-t border-gray-100 text-center text-sm">
            {selectedSlot ? (
              <div className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 shadow-sm">
                <span className="text-sm text-gray-500">
                  {formatSlotRange(selectedSlot)}:
                </span>
                <span className="font-medium text-gray-900">
                  {selectedSlot.count} {selectedSlot.count === 1 ? "person" : "people"}
                </span>
              </div>
            ) : (
              <span className="text-gray-500">
                Click a bar to see the exact headcount for that slot
              </span>
            )}
          </div>
        </>
      ) : (
        <EmptyState
          icon={Activity}
          message="No headcount distribution data available"
        />
      )}
    </div>
  );
};

const WeeklyAverageChart = ({ data = [] }) => {
  // Check if any count > 0 to show chart

  const hasData = data?.some((d) => d.count > 0);

  // Define correct day order
  const daysOrder = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
  ];
  const dayLabels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  // Map data to counts based on correct order
  const counts = daysOrder.map((day) => {
    const found = data.find(
      (item) => item.day.toLowerCase() === day.toLowerCase()
    );
    return found ? found.count : 0;
  });

  const chartData = {
    labels: dayLabels,
    datasets: [
      {
        label: "Average Headcount",
        data: counts,
        backgroundColor: [
          "rgba(239, 68, 68, 0.8)",
          "rgba(251, 146, 60, 0.8)",
          "rgba(251, 191, 36, 0.8)",
          "rgba(34, 197, 94, 0.8)",
          "rgba(59, 130, 246, 0.8)",
          "rgba(139, 92, 246, 0.8)",
          "rgba(236, 72, 153, 0.8)",
        ],
        borderColor: "#fff",
        borderWidth: 2,
        maxBarThickness: 50,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: "rgba(0, 0, 0, 0.8)",
        padding: 12,
        titleFont: { size: 14, weight: "bold" },
        bodyFont: { size: 13 },
        callbacks: {
          label: (context) => `Average: ${context.parsed.y}`,
        },
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        grid: { color: "rgba(0, 0, 0, 0.05)" },
        ticks: { stepSize: 1, font: { size: 11 } },
      },
      x: {
        grid: { display: false },
        ticks: { font: { size: 12, weight: "500" } },
      },
    },
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <div className="flex items-center gap-3 mb-4">
        <TrendingUp className="h-5 w-5 text-green-500" />
        <h2 className="text-lg font-semibold text-gray-900">
          Head Counts (Last 7 Days Average Per Day)
        </h2>
      </div>

      {hasData ? (
        <div style={{ height: "320px" }}>
          <Bar data={chartData} options={options} />
        </div>
      ) : (
        <div className="text-gray-500 text-center py-10">
          No weekly average data available
        </div>
      )}
    </div>
  );
};

// Busiest Hours Component
const BusiestHoursChart = ({ data }) => {
  const hasData = data.length > 0;

  const formatHour = (hourStr) => {
    const { startLabel, endLabel } = formatHourRange(hourStr);
    return `${startLabel}-${endLabel}`;
  };

  const colors = ["#EF4444", "#F97316", "#EAB308", "#10B981", "#3B82F6"];
  const gradients = [
    "linear-gradient(90deg, #F87171, #EF4444)",
    "linear-gradient(90deg, #FB923C, #F97316)",
    "linear-gradient(90deg, #FACC15, #EAB308)",
    "linear-gradient(90deg, #34D399, #10B981)",
    "linear-gradient(90deg, #60A5FA, #3B82F6)",
  ];

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <div className="flex items-center gap-3 mb-4">
        <Zap className="h-5 w-5 text-yellow-500" />
        <h2 className="text-lg font-semibold text-gray-900">
          Most Busy Hours In Last 7 Days
        </h2>
      </div>
      {hasData ? (
        <div className="space-y-4">
          {data.map((item, idx) => {
            const maxCount = Math.max(...data.map((d) => d.count));
            const percentage = item.count !== 0 ? (item.count / maxCount) * 100 : 0;
            const baseColor = colors[idx] || "#6B7280";
            const barGradient = gradients[idx] || "linear-gradient(90deg, #9CA3AF, #6B7280)";
            return (
              <div key={item.hour} className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-8 h-8 rounded-full bg-gradient-to-br from-yellow-400 to-orange-500 flex items-center justify-center font-bold text-white shadow-sm"
                      style={{ backgroundColor: baseColor }}
                    >
                      {idx + 1}
                    </div>
                    <span className="font-medium text-gray-700">
                      {formatHour(item.hour)}
                    </span>
                  </div>
                  <span className="text-lg font-bold text-gray-900">{item.count}</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
                  <div
                    className="h-3 rounded-full transition-all duration-500 bg-gradient-to-r from-yellow-400 to-orange-500"
                    style={{
                      width: `${percentage}%`,
                      minWidth: "10px",
                      background: item?.count !== 0 ? barGradient : "transparent",
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState icon={Zap} message="No busy hours data available" />
      )}
    </div>
  );
};

// Month Comparison Chart Component
const MonthComparisonChart = ({ data }) => {
  const hasData = data.length > 0;

  const formatHour = (hourStr) => {
    const { startLabel, endLabel } = formatHourRange(hourStr);
    return `${startLabel}-${endLabel}`;
  };

  const getMonthNames = () => {
    const now = new Date();
    const currentMonth = now.toLocaleString("default", { month: "long" });
    const lastMonth = new Date(
      now.getFullYear(),
      now.getMonth() - 1,
      1
    ).toLocaleString("default", { month: "long" });
    return { currentMonth, lastMonth };
  };

  const { currentMonth, lastMonth } = getMonthNames();

  const chartData = {
    labels: data.map((d) => formatHour(d.hour)),
    datasets: [
      {
        label: lastMonth,
        data: data.map((d) => d.lastMonth),
        backgroundColor: "rgba(168, 85, 247, 0.8)",
        borderColor: "rgb(168, 85, 247)",
        borderWidth: 1,
      },
      {
        label: currentMonth,
        data: data.map((d) => d.currentMonth),
        backgroundColor: "rgba(34, 197, 94, 0.8)",
        borderColor: "rgb(34, 197, 94)",
        borderWidth: 1,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: "bottom",
        labels: {
          padding: 15,
          usePointStyle: true,
          font: { size: 12, family: "'Inter', sans-serif" },
        },
      },
      tooltip: {
        backgroundColor: "rgba(0, 0, 0, 0.8)",
        padding: 12,
        titleFont: { size: 14, weight: "bold" },
        bodyFont: { size: 13 },
        callbacks: {
          label: (context) => `${context.dataset.label}: ${context.parsed.y}`,
        },
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        grid: { color: "rgba(0, 0, 0, 0.05)" },
        ticks: { stepSize: 1, font: { size: 11 } },
      },
      x: {
        grid: { display: false },
        ticks: {
          font: { size: 10 },
          //   maxRotation: 45,
          //   minRotation: 45,
        },
      },
    },
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <div className="flex items-center gap-3 mb-4">
        <Calendar className="h-5 w-5 text-purple-500" />
        <h2 className="text-lg font-semibold text-gray-900">
          Busy Hours: {lastMonth} vs {currentMonth}
        </h2>
      </div>
      {hasData ? (
        <div style={{ height: "320px" }}>
          <Bar data={chartData} options={options} />
        </div>
      ) : (
        <EmptyState
          icon={Calendar}
          message="No month comparison data available"
        />
      )}
    </div>
  );
};

// Stats Cards Component
const StatsCards = ({ data }) => {
  const totalHeadcount = data.reduce((sum, item) => sum + item.count, 0);
  const peakHour = data.reduce(
    (max, item) => (item.count > max.count ? item : max),
    { hour: "N/A", count: 0 }
  );
  const avgHeadcount =
    data.length > 0 ? (totalHeadcount / data.length).toFixed(1) : 0;
  const activeHours = data.filter((item) => item.count > 0).length;

  const formatHour = (hourStr) => {
    if (hourStr === "N/A") return "N/A";
    const [start] = hourStr.split("-");
    const startNum = parseInt(start);
    if (startNum === 0) return "12 AM";
    if (startNum === 12) return "12 PM";
    if (startNum < 12) return `${startNum} AM`;
    return `${startNum - 12} PM`;
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      <div className="bg-white rounded-xl border border-gray-200 p-6 hover:shadow-md transition-shadow">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2 rounded-lg bg-gradient-to-br from-blue-500 to-blue-600">
            <Users className="h-5 w-5 text-white" />
          </div>
          <span className="text-sm font-medium text-gray-600">
            Total Headcount
          </span>
        </div>
        <p className="text-3xl font-bold text-gray-900">{totalHeadcount}</p>
        <p className="text-sm text-gray-500 mt-1">Today's total</p>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-6 hover:shadow-md transition-shadow">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2 rounded-lg bg-gradient-to-br from-orange-500 to-orange-600">
            <Zap className="h-5 w-5 text-white" />
          </div>
          <span className="text-sm font-medium text-gray-600">Peak Hour</span>
        </div>
        <p className="text-3xl font-bold text-gray-900">{peakHour.count}</p>
        <p className="text-sm text-gray-500 mt-1">
          at {formatHour(peakHour.hour)}
        </p>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-6 hover:shadow-md transition-shadow">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2 rounded-lg bg-gradient-to-br from-green-500 to-green-600">
            <BarChart3 className="h-5 w-5 text-white" />
          </div>
          <span className="text-sm font-medium text-gray-600">Average</span>
        </div>
        <p className="text-3xl font-bold text-gray-900">{avgHeadcount}</p>
        <p className="text-sm text-gray-500 mt-1">per hour</p>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-6 hover:shadow-md transition-shadow">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2 rounded-lg bg-gradient-to-br from-purple-500 to-purple-600">
            <Clock className="h-5 w-5 text-white" />
          </div>
          <span className="text-sm font-medium text-gray-600">
            Active Hours
          </span>
        </div>
        <p className="text-3xl font-bold text-gray-900">{activeHours}</p>
        <p className="text-sm text-gray-500 mt-1">out of 24</p>
      </div>
    </div>
  );
};

// Main Component
export default function HeadcountDashboard() {
  const [weeklyAvgData, setWeeklyAvgData] = useState([]);
  const [monthComparisonData, setMonthComparisonData] = useState([]);
  const [busiestHoursData, setBusiestHoursData] = useState([]);
  const [loading, setLoading] = useState(false);
  const {
    cameras: allCameraList,
    branches,
    isLoading: isBranchLoading,
  } = useBranch();
  const [branchFilter, setBranchFilter] = useState(null);

  const cameras = useMemo(() => {
    const normalizedFilter = normalizeBranchName(branchFilter);
    return allCameraList
      .filter(
        (cam) =>
          !normalizedFilter ||
          normalizeBranchName(cam?.branch) === normalizedFilter
      )
      .map((cam) => ({ ...cam, id: getCameraId(cam) }));
  }, [allCameraList, branchFilter]);

  // Hierarchical camera filter: 'block' | 'floor' | 'camera'
  const [filterMode, setFilterMode] = useState("camera");
  const [selectedCamera, setSelectedCamera] = useState(null);
  const [selectedBlockKey, setSelectedBlockKey] = useState(null);
  const [selectedFloorKey, setSelectedFloorKey] = useState(null);

  const handleBranchFilterChange = (name) => {
    setBranchFilter(name);
    const normalized = normalizeBranchName(name);
    const inBranch = (cam) =>
      !normalized || normalizeBranchName(cam?.branch) === normalized;
    const nextCameras = allCameraList.filter(inBranch);

    if (
      selectedCamera &&
      !nextCameras.some((cam) => getCameraId(cam) === selectedCamera.id)
    ) {
      setSelectedCamera(null);
    }
    const blockStillValid =
      selectedBlockKey &&
      nextCameras.some((cam) => normalizeLabel(cam.block) === selectedBlockKey);
    if (!blockStillValid) {
      setSelectedBlockKey(null);
      setSelectedFloorKey(null);
    } else if (
      selectedFloorKey &&
      !nextCameras.some(
        (cam) =>
          normalizeLabel(cam.block) === selectedBlockKey &&
          normalizeLabel(cam.floor) === selectedFloorKey
      )
    ) {
      setSelectedFloorKey(null);
    }
  };

  const [selectedDate, setSelectedDate] = useState(() => dayjs());
  const [busyStartTime, setBusyStartTime] = useState("00:00");
  const [busyEndTime, setBusyEndTime] = useState("23:59");
  const [busyInterval, setBusyInterval] = useState(60); // 15 | 30 | 60 (minutes)
  const [selectedSlot, setSelectedSlot] = useState(null); // { startTime, endTime, count } | null
  const [distributionSlots, setDistributionSlots] = useState([]); // per-slot data for the selected date

  const blockOptions = useMemo(() => {
    const map = new Map();
    cameras.forEach((cam) => {
      const key = normalizeLabel(cam.block);
      if (key && !map.has(key)) {
        map.set(key, toTitleCase(cam.block));
      }
    });
    return [...map.entries()].map(([key, label]) => ({ key, label }));
  }, [cameras]);

  const floorOptions = useMemo(() => {
    if (!selectedBlockKey) return [];
    const map = new Map();
    cameras
      .filter((cam) => normalizeLabel(cam.block) === selectedBlockKey)
      .forEach((cam) => {
        const key = normalizeLabel(cam.floor);
        if (key && !map.has(key)) {
          map.set(key, toTitleCase(cam.floor));
        }
      });
    return [...map.entries()].map(([key, label]) => ({ key, label }));
  }, [cameras, selectedBlockKey]);

  const activeCameraIds = useMemo(() => {
    const branchIds = branchFilter ? cameras.map((cam) => cam.id) : null;
    if (filterMode === "camera") {
      return selectedCamera ? [selectedCamera.id] : branchIds;
    }
    if (filterMode === "block") {
      if (!selectedBlockKey) return branchIds;
      return cameras
        .filter((cam) => normalizeLabel(cam.block) === selectedBlockKey)
        .map((cam) => cam.id);
    }
    if (filterMode === "floor") {
      if (!selectedBlockKey || !selectedFloorKey) return branchIds;
      return cameras
        .filter(
          (cam) =>
            normalizeLabel(cam.block) === selectedBlockKey &&
            normalizeLabel(cam.floor) === selectedFloorKey
        )
        .map((cam) => cam.id);
    }
    return branchIds;
  }, [filterMode, selectedCamera, selectedBlockKey, selectedFloorKey, cameras, branchFilter]);

  const handleFilterModeChange = (mode) => {
    setFilterMode(mode);
    setSelectedCamera(null);
    setSelectedBlockKey(null);
    setSelectedFloorKey(null);
  };

  // Switching block clears the floor selection (floors are scoped to a block).
  const handleBlockChange = (key) => {
    setSelectedBlockKey(key);
    setSelectedFloorKey(null);
  };

  const handleFloorChange = (key) => {
    setSelectedFloorKey(key);
  };

  const handleCameraSelect = (camera) => setSelectedCamera(camera);
  const handleCameraClear = () => setSelectedCamera(null);

  const distributionSubtitle = useMemo(() => {
    let label = selectedDate.format("MMM D, YYYY");
    const isFullDay = busyStartTime === "00:00" && busyEndTime === "23:59";
    if (!isFullDay) {
      const dateStr = selectedDate.format("YYYY-MM-DD");
      const start = dayjs(`${dateStr}T${busyStartTime}`).format("h:mm A");
      const end = dayjs(`${dateStr}T${busyEndTime}`).format("h:mm A");
      label += `, ${start}–${end}`;
    }
    return label;
  }, [selectedDate, busyStartTime, busyEndTime]);

  const getWeeklyAvgData = (cameraIds) => {
    return fetchCombinedBuckets(
      `${HOSTNAME}${REST_URLS.WEEKLY_AVG_HEADCOUNT}`,
      cameraIds,
      {},
      "day",
      ["count"]
    )
      .then(setWeeklyAvgData)
      .catch((err) => console.error(err));
  };

  const getBusiestHoursData = (cameraIds) => {
    return fetchCombinedBuckets(
      `${HOSTNAME}${REST_URLS.BUSIEST_HOURS}`,
      cameraIds,
      {},
      "hour",
      ["count"]
    )
      .then(setBusiestHoursData)
      .catch((err) => console.error(err));
  };

  const getDistributionData = (cameraIds, date, startTime, endTime, interval) => {
    const params = {
      date: date.format("YYYY-MM-DD"),
      startTime,
      endTime,
      interval,
    };
    fetchCombinedSlots(
      `${HOSTNAME}${REST_URLS.AGGREGATED_HEADCOUNT}`,
      cameraIds,
      params
    )
      .then(setDistributionSlots)
      .catch((err) => console.error(err));
  };

  const getMonthComparisonData = (cameraIds) => {
    return fetchCombinedBuckets(
      `${HOSTNAME}${REST_URLS.MONTH_COMPARISON}`,
      cameraIds,
      {},
      "hour",
      ["lastMonth", "currentMonth"]
    )
      .then((combined) => {
        const result = combined.filter((ele) => ele?.lastMonth || ele?.currentMonth);
        setMonthComparisonData(result);
      })
      .catch((err) => console.error(err));
  };


  const fetchAllData = (cameraIds) => {
    setLoading(true);
    Promise.allSettled([
      getWeeklyAvgData(cameraIds),
      getMonthComparisonData(cameraIds),
      getBusiestHoursData(cameraIds),
    ]).finally(() => setLoading(false));
  };

  const hasNoMatchingCameras =
    Array.isArray(activeCameraIds) && activeCameraIds.length === 0;

  useEffect(() => {
    if (hasNoMatchingCameras) return;
    fetchAllData(activeCameraIds);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCameraIds]);

  useEffect(() => {
    if (hasNoMatchingCameras) return;
    getDistributionData(activeCameraIds, selectedDate, busyStartTime, busyEndTime, busyInterval);
    setSelectedSlot(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCameraIds, selectedDate, busyStartTime, busyEndTime, busyInterval]);

  const formatSlotTime = (time) => {
    return dayjs(time).format("h:mm:ss A");
  };

  const exportContext = useMemo(() => {
    if (filterMode === "camera" && selectedCamera) {
      return {
        location: selectedCamera.location || "",
        block: toTitleCase(selectedCamera.block) || "",
        floor: toTitleCase(selectedCamera.floor) || "",
        camera: selectedCamera.name || "",
      };
    }

    if (filterMode === "floor" && selectedBlockKey && selectedFloorKey) {
      const match = cameras.find(
        (cam) =>
          normalizeLabel(cam.block) === selectedBlockKey &&
          normalizeLabel(cam.floor) === selectedFloorKey
      );

      return {
        location: match?.location || "",
        block: toTitleCase(selectedBlockKey),
        floor: toTitleCase(selectedFloorKey),
        camera: "All Cameras",
      };
    }

    if (filterMode === "block" && selectedBlockKey) {
      const match = cameras.find(
        (cam) => normalizeLabel(cam.block) === selectedBlockKey
      );

      return {
        location: match?.location || "",
        block: toTitleCase(selectedBlockKey),
        floor: "All Floors",
        camera: "All Cameras",
      };
    }

    return {
      location: "All Locations",
      block: "All Blocks",
      floor: "All Floors",
      camera: "All Cameras",
    };
  }, [
    filterMode,
    selectedCamera,
    selectedBlockKey,
    selectedFloorKey,
    cameras,
  ]);

  const handleExportExcel = () => {
    const rows = distributionSlots.map((slot) => ({
      Branch: branchFilter || "All branches",
      Location: exportContext.location,
      Block: exportContext.block,
      Floor: exportContext.floor,
      Camera: exportContext.camera,
      Date: selectedDate.format("YYYY-MM-DD"),
      "Start Time": formatSlotTime(slot.startTime),
      "End Time": formatSlotTime(slot.endTime),
      Count: slot.count,
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(workbook, worksheet, "Headcount");

    worksheet["!cols"] = [
      { wch: 14 }, // Branch
      { wch: 18 }, // Location
      { wch: 10 }, // Block
      { wch: 10 }, // Floor
      { wch: 14 }, // Camera
      { wch: 12 }, // Date
      { wch: 14 }, // Start Time
      { wch: 14 }, // End Time
      { wch: 10 }, // Count
    ];

    const branchSlug = (branchFilter || "").trim().replace(/\s+/g, "-");
    const nameParts = ["headcount_export", branchSlug].filter(Boolean);
    XLSX.writeFile(
      workbook,
      `${nameParts.join("_")}_${dayjs().format("YYYY-MM-DD")}.xlsx`
    );
  };

  if (loading || isBranchLoading) {
    return (
      <div className="min-h-screen bg-gray-50 p-4 md:p-6 lg:p-8 flex items-center justify-center">
        <div className="text-center">
          <Activity className="h-12 w-12 text-indigo-500 animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Loading headcount data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 ">
      <div className="max-w-7xl mx-auto space-y-6 chart-container">
        {/* Headcount Distribution (Component B) - Full Width */}
        <HeadcountDistributionChart
          data={distributionSlots}
          subtitle={distributionSubtitle}
          selectedSlot={selectedSlot}
          onSlotSelect={setSelectedSlot}
          exportButton={
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={distributionSlots.length === 0}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download className="h-4 w-4" />
              Export to Excel
            </button>
          }
          filterControls={
            <CameraFilterControls
              cameras={cameras}
              branchOptions={branches}
              selectedBranchFilter={branchFilter}
              onBranchChange={handleBranchFilterChange}
              filterMode={filterMode}
              onFilterModeChange={handleFilterModeChange}
              blockOptions={blockOptions}
              selectedBlockKey={selectedBlockKey}
              onBlockChange={handleBlockChange}
              floorOptions={floorOptions}
              selectedFloorKey={selectedFloorKey}
              onFloorChange={handleFloorChange}
              selectedCamera={selectedCamera}
              onCameraSelect={handleCameraSelect}
              onCameraClear={handleCameraClear}
            />
          }
          dateControls={
            <LocalizationProvider dateAdapter={AdapterDayjs}>
              <DatePicker
                label="Date"
                value={selectedDate}
                onChange={(value) => setSelectedDate(value || dayjs())}
                maxDate={dayjs()}
                slotProps={{ textField: { size: "small" } }}
                sx={{ width: 160 }}
              />
              <TextField
                label="Start time"
                type="time"
                size="small"
                value={busyStartTime}
                onChange={(e) => setBusyStartTime(e.target.value || "00:00")}
                InputLabelProps={{ shrink: true }}
                sx={{ width: 130 }}
              />
              <TextField
                label="End time"
                type="time"
                size="small"
                value={busyEndTime}
                onChange={(e) => setBusyEndTime(e.target.value || "23:59")}
                InputLabelProps={{ shrink: true }}
                sx={{ width: 130 }}
              />
              <FormControl size="small" sx={{ width: 120 }}>
                <InputLabel id="distribution-interval-label">Interval</InputLabel>
                <Select
                  labelId="distribution-interval-label"
                  label="Interval"
                  value={busyInterval}
                  onChange={(e) => setBusyInterval(e.target.value)}
                >
                  <MenuItem value={15}>15 min</MenuItem>
                  <MenuItem value={30}>30 min</MenuItem>
                  <MenuItem value={60}>1 hour</MenuItem>
                </Select>
              </FormControl>
            </LocalizationProvider>
          }
        />

        {/* Month Comparison + Most Busy Hours In Last 7 Days*/}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <MonthComparisonChart data={monthComparisonData} />
          <BusiestHoursChart data={busiestHoursData} />
        </div>
        <WeeklyAverageChart data={weeklyAvgData} />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6"></div>
      </div>
    </div>
  );
}
