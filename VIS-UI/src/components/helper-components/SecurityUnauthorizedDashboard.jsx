import React, { useEffect, useState } from "react";
import {
  Shield,
  AlertTriangle,
  Camera,
  MapPin,
  TrendingUp,
  Calendar,
  Activity,
  Target,
} from "lucide-react";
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
import { Line, Bar, Pie } from "react-chartjs-2";
import { HTTP_METHODS, invokeApi } from "../../utils/http-service";
import { HOSTNAME, REST_URLS } from "../../utils/endpoints";
import "../../styles/incident.scss";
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

// Empty state component
const EmptyState = ({ icon: Icon, message }) => (
  <div className="flex flex-col items-center justify-center py-12 text-gray-400">
    <Icon className="h-16 w-16 mb-4 opacity-30" />
    <p className="text-lg font-medium">{message}</p>
    <p className="text-sm mt-1">No data available for this period</p>
  </div>
);

// Last 7 Days Trend Component
const Last7DaysTrendChart = ({ data }) => {
  const hasData = data.some((d) => d.count > 0);

  const chartData = {
    labels: data.map((d) => d.day),
    datasets: [
      {
        label: "Unauthorized Presence Events",
        data: data.map((d) => d.count),
        borderColor: "rgb(239, 68, 68)",
        backgroundColor: "rgba(239, 68, 68, 0.1)",
        fill: true,
        tension: 0.4,
        pointRadius: 6,
        pointBackgroundColor: "rgb(239, 68, 68)",
        pointBorderColor: "#fff",
        pointBorderWidth: 2,
        pointHoverRadius: 8,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: false,
      },
      tooltip: {
        backgroundColor: "rgba(0, 0, 0, 0.8)",
        padding: 12,
        titleFont: { size: 14, weight: "bold" },
        bodyFont: { size: 13 },
        callbacks: {
          label: (context) => `Events: ${context.parsed.y}`,
        },
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        grid: { color: "rgba(0, 0, 0, 0.05)" },
        ticks: {
          stepSize: 1,
          font: { size: 11 },
        },
      },
      x: {
        grid: { display: false },
        ticks: { font: { size: 12, weight: "500" } },
      },
    },
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6 ">
      <div className="flex items-center gap-3 mb-4">
        <Calendar className="h-5 w-5 text-red-500" />
        <h2 className="text-lg font-semibold text-gray-900">
          Unauthorized Presence Detected – Last 7 Days
        </h2>
      </div>
      {hasData ? (
        <div style={{ height: "320px" }}>
          <Line data={chartData} options={options} />
        </div>
      ) : (
        <EmptyState icon={Calendar} message="No incidents in the last 7 days" />
      )}
    </div>
  );
};

// Top 10 Cameras Component
const Top10CamerasChart = ({ data }) => {
  const hasData = data.length > 0 && data.some((d) => d.count > 0);

  const chartData = {
    labels: data.map((d) => d.cameraId),
    datasets: [
      {
        label: "Incidents",
        data: data.map((d) => d.count),
        backgroundColor: [
          "rgba(244, 114, 182, 1)", // soft rose pink
          "rgba(250, 204, 21, 1)", // muted gold
          "rgba(134, 239, 172, 1)", // mint green
          "rgba(96, 165, 250, 1)", // soft sky blue
          "rgba(167, 139, 250, 1)", // lavender purple
          "rgba(253, 186, 116, 1)", // peach
          "rgba(147, 197, 253, 1)", // baby blue
          "rgba(187, 247, 208, 1)", // light mint
          "rgba(238, 248, 152, 1)", // soft lilac
          "rgba(254, 144, 156, 1)", // blush pink
        ],
        borderColor: "#fff",
        borderWidth: 2,
        maxBarThickness: 30,
      },
    ],
  };

  const options = {
    indexAxis: "y",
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
          label: (context) => `Incidents: ${context.parsed.x}`,
        },
      },
    },
    scales: {
      x: {
        beginAtZero: true,
        grid: { color: "rgba(0, 0, 0, 0.05)" },
        ticks: { stepSize: 1, font: { size: 11 } },
      },
      y: {
        grid: { display: false },
        ticks: {
          font: { size: 11 },
          callback: function (value, index) {
            const label = this.getLabelForValue(value);
            return label.length > 20 ? label.substring(0, 20) + "..." : label;
          },
        },
      },
    },
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6 ">
      <div className="flex items-center gap-3 mb-6">
        <Camera className="h-5 w-5 text-blue-500" />
        <h2 className="text-lg font-semibold text-gray-900">
          Top 10 Cameras Capturing Unauthorized Events
        </h2>
      </div>
      {hasData ? (
        <div style={{ height: "400px" }}>
          <Bar data={chartData} options={options} />
        </div>
      ) : (
        <EmptyState icon={Camera} message="No camera data available" />
      )}
    </div>
  );
};

// Top 5 Locations Component
const Top5LocationsChart = ({ data }) => {
  const hasData = data.length > 0 && data.some((d) => d.count > 0);

  const maxCount = Math.max(...data.map((d) => d.count));

  // Soothing color palette (all visible with white text)
  const colors = [
    "#EF4444", // red
    "#F97316", // orange
    "#EAB308", // amber
    "#10B981", // green
    "#3B82F6", // blue
  ];

  // Matching gradient backgrounds
  const gradients = [
    "linear-gradient(90deg, #F87171, #EF4444)", // red
    "linear-gradient(90deg, #FB923C, #F97316)", // orange
    "linear-gradient(90deg, #FACC15, #EAB308)", // amber
    "linear-gradient(90deg, #34D399, #10B981)", // green
    "linear-gradient(90deg, #60A5FA, #3B82F6)", // blue
  ];

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6  ">
      <div className="flex items-center gap-3 mb-4">
        <MapPin className="h-5 w-5 text-purple-500" />
        <h2 className="text-lg font-semibold text-gray-900">
          Locations with the Highest Unauthorized Events
        </h2>
      </div>

      {hasData ? (
        <div className="space-y-6">
          {data.map((loc, idx) => {
            const percentage = (loc.count / maxCount) * 100;
            const baseColor = colors[idx] || "#6B7280";
            const barGradient =
              gradients[idx] || "linear-gradient(90deg, #9CA3AF, #6B7280)";

            return (
              <div key={loc.location} className="space-y-2">
                <div className="flex items-center justify-between">
                  {/* Rank badge */}
                  <div className="flex items-center gap-3">
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-white shadow-sm"
                      style={{ backgroundColor: baseColor }}
                    >
                      {idx + 1}
                    </div>
                    <span className="font-medium text-gray-700">
                      {loc.location}
                    </span>
                  </div>
                  <span className="text-lg font-bold text-gray-900">
                    {loc.count}
                  </span>
                </div>

                {/* Progress bar */}
                <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
                  <div
                    className="h-3 rounded-full transition-all duration-500"
                    style={{
                      width: `${percentage}%`,
                      minWidth: "10px",
                      background: barGradient,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState icon={MapPin} message="No location data available" />
      )}
    </div>
  );
};

// Category Wise Pie Chart Component
const CategoryWisePieChart = ({ data }) => {
  const hasData = data.length > 0 && data.some((d) => d.count > 0);

  const chartData = {
    labels: data.map((d) => d.category.replace(/_/g, " ")),
    datasets: [
      {
        data: data.map((d) => d.count),
        backgroundColor: [
          "rgba(239, 68, 68, 0.8)",
          "rgba(251, 146, 60, 0.8)",
          "rgba(251, 191, 36, 0.8)",
          "rgba(34, 197, 94, 0.8)",
        ],
        borderColor: "#fff",
        borderWidth: 3,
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
          padding: 20,
          usePointStyle: true,
          font: { size: 12, family: "'Inter', sans-serif" },
          generateLabels: (chart) => {
            const datasets = chart.data.datasets;
            return chart.data.labels.map((label, i) => ({
              text: `${label} (${datasets[0].data[i]})`,
              fillStyle: datasets[0].backgroundColor[i],
              hidden: false,
              index: i,
            }));
          },
        },
      },
      tooltip: {
        backgroundColor: "rgba(0, 0, 0, 0.8)",
        padding: 12,
        titleFont: { size: 14, weight: "bold" },
        bodyFont: { size: 13 },
        callbacks: {
          label: (context) => {
            const total = context.dataset.data.reduce((a, b) => a + b, 0);
            const percentage = ((context.parsed / total) * 100).toFixed(1);
            return `${context.label}: ${context.parsed} (${percentage}%)`;
          },
        },
      },
    },
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6 ">
      <div className="flex items-center gap-3 mb-4">
        <Target className="h-5 w-5 text-indigo-500" />
        <h2 className="text-lg font-semibold text-gray-900">
          Unauthorized Access Distribution by Category
        </h2>
      </div>
      {hasData ? (
        <div style={{ height: "320px" }}>
          <Pie data={chartData} options={options} />
        </div>
      ) : (
        <EmptyState icon={Target} message="No category data available" />
      )}
    </div>
  );
};

export default function SecurityUnauthorizedDashboard() {
  const [last7DayData, setLast7DayData] = useState([]);
  const [top10CamerasData, setTop10CamerasData] = useState([]);
  const [top5LocationsData, setTop5LocationsData] = useState([]);
  const [categoryWiseData, setCategoryWiseData] = useState([]);

  const getLast7DayData = () => {
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.UNAUTH_LAST_WEEK_DATA}`)
      .then((res) => {
        if (!res.message) {
          setLast7DayData(res);
        }
      })
      .catch((err) => console.error(err));
  };
  const getTop10CamerasData = () => {
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.UNAUTH_TOP_CAM_DATA}`)
      .then((res) => {
        if (!res.message) {
          setTop10CamerasData(res);
        }
      })
      .catch((err) => console.error(err));
  };
  const getTop5LocationsData = () => {
    invokeApi(
      HTTP_METHODS.GET,
      `${HOSTNAME}${REST_URLS.UNAUTH_TOP_LOCATION_DATA}`
    )
      .then((res) => {
        if (!res.message) {
          setTop5LocationsData(res);
        }
      })
      .catch((err) => console.error(err));
  };
  const getCategoryWiseData = () => {
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.UNAUTH_CAT_WISE_DATA}`)
      .then((res) => {
        if (!res.message) {
          setCategoryWiseData(res);
        }
      })
      .catch((err) => console.error(err));
  };
  useEffect(() => {
    getLast7DayData();
    getTop10CamerasData();
    getTop5LocationsData();
    getCategoryWiseData();
  }, []);
  return (
    <div className="min-h-screen bg-gray-50 pt-4 pb-4 md:p-6 lg:p-8 dashboard-animation">
      <div className="max-w-7xl mx-auto space-y-6 chart-container">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Top10CamerasChart data={top10CamerasData} />
          <Top5LocationsChart data={top5LocationsData} />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Last7DaysTrendChart data={last7DayData} />
          <CategoryWisePieChart data={categoryWiseData} />
        </div>
      </div>
    </div>
  );
}
