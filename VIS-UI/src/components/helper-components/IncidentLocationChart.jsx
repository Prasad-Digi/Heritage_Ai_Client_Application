import React, { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
} from "recharts";
import { AlertCircle, MapPinned, Loader2 } from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import {
  groupIncidentsByBlock,
  groupIncidentsByCategory,
} from "../helpers/incident-aggregation";

const ACCENT = "#6366F1";

const RANGE_OPTIONS = [
  { label: "7d", value: 7 },
  { label: "30d", value: 30 },
  { label: "90d", value: 90 },
];

const PRIORITY_OPTIONS = [
  {
    label: "All",
    value: "all",
    activeClass: "bg-[#EEF2FF] text-[#4F46E5] border-[#C7D2FE]",
  },
  {
    label: "High",
    value: "high",
    activeClass: "bg-red-100 text-red-600 border-red-200",
  },
  {
    label: "Low",
    value: "low",
    activeClass: "bg-green-100 text-green-600 border-green-200",
  },
];

const EmptyState = ({ message }) => (
  <div className="h-56 flex flex-col items-center justify-center text-gray-400">
    <MapPinned className="h-10 w-10 mb-3 opacity-30" />
    <p className="text-sm">{message}</p>
  </div>
);

const LoadingState = () => (
  <div className="h-56 flex flex-col items-center justify-center text-gray-400">
    <Loader2 className="h-8 w-8 mb-3 animate-spin" />
    <p className="text-sm">Loading incidents…</p>
  </div>
);

const ChartTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="bg-white border border-gray-200 rounded-lg shadow-md px-3 py-2 text-xs">
      <p className="font-semibold text-gray-900">{point.label}</p>
      <p className="text-gray-600">
        {point.count} incident{point.count !== 1 ? "s" : ""}
      </p>
    </div>
  );
};

const IncidentLocationChart = ({
  incidents,
  isLoading,
  chartRange,
  onRangeChange,
  onBlockClick,
  cameraLookup,
  priority = "all",
  onPriorityChange,
}) => {
  const [view, setView] = useState("block");
  const [showCustomPicker, setShowCustomPicker] = useState(false);

  const blockGroups = useMemo(
    () => groupIncidentsByBlock(incidents, cameraLookup),
    [incidents, cameraLookup]
  );
  const categoryGroups = useMemo(
    () => groupIncidentsByCategory(incidents),
    [incidents]
  );

  const isCustom = chartRange?.type === "custom";
  const rangeLabel = isCustom
    ? "the selected range"
    : `the last ${chartRange?.days} days`;

  const selectPreset = (days) => {
    setShowCustomPicker(false);
    onRangeChange({ type: "preset", days, from: "", to: "" });
  };

  const handleCustomToggle = () => {
    setShowCustomPicker(true);
    onRangeChange({
      type: "custom",
      days: null,
      from: chartRange?.from || "",
      to: chartRange?.to || "",
    });
  };

  const handleFromChange = (value) => {
    onRangeChange({ type: "custom", days: null, from: value, to: chartRange?.to || "" });
  };

  const handleToChange = (value) => {
    onRangeChange({ type: "custom", days: null, from: chartRange?.from || "", to: value });
  };

  const renderChart = (data, clickable) => {
    if (isLoading) return <LoadingState />;
    if (data.length === 0) {
      return <EmptyState message={`No incidents in ${rangeLabel}`} />;
    }
    const rotateLabels = data.length > 6;
    return (
      <ResponsiveContainer width="100%" height={224}>
        <BarChart data={data} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#E5E7EB" />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: "#6B7280" }}
            axisLine={{ stroke: "#E5E7EB" }}
            tickLine={false}
            interval={0}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fontSize: 11, fill: "#6B7280" }}
            axisLine={false}
            tickLine={false}
            width={36}
          />
          <RechartsTooltip
            content={<ChartTooltip />}
            cursor={{ fill: "rgba(99,102,241,0.08)" }}
          />
          <Bar
            dataKey="count"
            fill={ACCENT}
            radius={[3, 3, 0, 0]}
            maxBarSize={48}
            style={{ cursor: clickable ? "pointer" : "default" }}
            onClick={(entry) => {
              if (!clickable) return;
              const point = entry?.payload || entry;
              onBlockClick?.(point?.label, point?.key);
            }}
          />
        </BarChart>
      </ResponsiveContainer>
    );
  };

  const activeData = view === "block" ? blockGroups : categoryGroups;
  const chartTitle = view === "block" ? "Incidents by block" : "Incidents by type";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <AlertCircle className="h-5 w-5" /> Incidents Overview
        </CardTitle>
        <CardDescription>
          Incident volume by block and by type
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-1.5 p-1.5 bg-gray-100 rounded-lg w-fit">
              <Button
                size="sm"
                variant={view === "block" ? "default" : "ghost"}
                style={view === "block" ? { background: ACCENT } : undefined}
                onClick={() => setView("block")}
              >
                Incidents by Block
              </Button>
              <Button
                size="sm"
                variant={view === "type" ? "default" : "ghost"}
                style={view === "type" ? { background: ACCENT } : undefined}
                onClick={() => setView("type")}
              >
                Incidents by Type
              </Button>
            </div>

            {/* Priority filter — also doubles as a legend via each pill's own color */}
            <div className="flex gap-1.5">
              {PRIORITY_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onPriorityChange?.(opt.value)}
                  className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                    priority === opt.value
                      ? opt.activeClass
                      : "bg-white text-gray-500 border-gray-200 hover:bg-gray-50"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-1">
              <h3 className="text-sm font-semibold text-gray-900">{chartTitle}</h3>
              <div className="flex flex-col items-end gap-2">
                <div className="flex gap-1.5 p-1.5 bg-gray-100 rounded-lg w-fit">
                  {RANGE_OPTIONS.map((opt) => (
                    <Button
                      key={opt.value}
                      size="sm"
                      variant={!isCustom && chartRange?.days === opt.value ? "default" : "ghost"}
                      style={
                        !isCustom && chartRange?.days === opt.value
                          ? { background: ACCENT }
                          : undefined
                      }
                      onClick={() => selectPreset(opt.value)}
                    >
                      {opt.label}
                    </Button>
                  ))}
                  <Button
                    size="sm"
                    variant={isCustom ? "default" : "ghost"}
                    style={isCustom ? { background: ACCENT } : undefined}
                    onClick={handleCustomToggle}
                  >
                    Custom
                  </Button>
                </div>
                {(showCustomPicker || isCustom) && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <Input
                      type="date"
                      value={chartRange?.from || ""}
                      max={chartRange?.to || undefined}
                      onChange={(e) => handleFromChange(e.target.value)}
                      className="h-8 w-auto text-xs"
                    />
                    <span className="text-xs text-gray-500">to</span>
                    <Input
                      type="date"
                      value={chartRange?.to || ""}
                      min={chartRange?.from || undefined}
                      onChange={(e) => handleToChange(e.target.value)}
                      className="h-8 w-auto text-xs"
                    />
                  </div>
                )}
              </div>
            </div>
            <p className="text-[11px] text-gray-400 mb-4">
              Incident volume recorded {rangeLabel}, rolled up by {view === "block" ? "block" : "type"}.
            </p>
            {renderChart(activeData, view === "block")}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default IncidentLocationChart;
