import React, { useState, useEffect } from "react";
import "../../styles/incident.scss";
import { TrendingUp, Shield } from "lucide-react";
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
import { Line, Pie, Doughnut } from "react-chartjs-2";
import { HTTP_METHODS, invokeApi } from "../../utils/http-service";
import { HOSTNAME, REST_URLS } from "../../utils/endpoints";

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

const WeeklyTrendChart = ({ data = [] }) => {
  // Define the correct order for days
  const daysOrder = [
    "sunday",
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
  ];
  const dayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  // Map counts based on the ordered days
  const counts = daysOrder.map((day) => {
    const found = data.find(
      (item) => item.day.toLowerCase() === day.toLowerCase()
    );
    return found ? found.count : 0;
  });

  const hasData = data.length > 0 && counts.some((count) => count > 0);

  const chartData = {
    labels: dayLabels,
    datasets: [
      {
        label: "Tampering Incidents",
        data: counts,
        borderColor: "rgb(239, 68, 68)",
        backgroundColor: "rgba(239, 68, 68, 0.1)",
        fill: true,
        tension: 0.4,
        pointRadius: 6,
        pointBackgroundColor: "rgb(239, 68, 68)",
        pointBorderColor: "#fff",
        pointBorderWidth: 3,
        pointHoverRadius: 8,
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
          label: (context) => `Incidents: ${context.parsed.y}`,
        },
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        grid: { color: "rgba(0, 0, 0, 0.05)" },
        ticks: { stepSize: 2, font: { size: 11 } },
      },
      x: {
        grid: { display: false },
        ticks: { font: { size: 12, weight: "500" } },
      },
    },
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <TrendingUp className="h-5 w-5 text-red-500" />
          <h2 className="text-lg font-semibold text-gray-900">
            Weekly Camera Tampering Trend
          </h2>
        </div>
        <span className="text-sm text-gray-500">Last 7 days</span>
      </div>

      {hasData ? (
        <>
          <div style={{ height: "320px" }}>
            <Line data={chartData} options={options} />
          </div>

          <div className="mt-4 pt-4 border-t border-gray-200">
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-600">Weekly Total</span>
              <span className="font-bold text-gray-900">
                {counts.reduce((a, b) => a + b, 0)} incidents
              </span>
            </div>
          </div>
        </>
      ) : (
        <EmptyState
          icon={TrendingUp}
          message="No weekly tampering data available"
        />
      )}
    </div>
  );
};

const CategoryPieChart = ({ data = [] }) => {
  const hasData = data.length > 0 && data.some((item) => item.count > 0);

  // Extract labels (category) and values (count)
  const labels = data.map((item) => item.category);
  const values = data.map((item) => item.count);

  const chartData = {
    labels,
    datasets: [
      {
        data: values,
        backgroundColor: [
          "rgba(239, 68, 68, 0.8)",
          "rgba(251, 146, 60, 0.8)",
          "rgba(251, 191, 36, 0.8)",
          "rgba(139, 92, 246, 0.8)",
          "rgba(59, 130, 246, 0.8)",
        ],
        borderColor: "#fff",
        borderWidth: 3,
        hoverOffset: 10,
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
          font: { size: 11, family: "'Inter', sans-serif" },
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
            const value = context.parsed;
            const percent = ((value / total) * 100).toFixed(1);
            return `${context.label}: ${value} (${percent}%)`;
          },
        },
      },
    },
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6 ">
      <div className="flex items-center justify-between mb-6  chart-container">
        <div className="flex items-center gap-3">
          <Shield className="h-5 w-5 text-purple-500" />
          <h2 className="text-lg font-semibold text-gray-900">
            Camera Tampering by Category
          </h2>
        </div>
      </div>
      {hasData ? (
        <div style={{ height: "320px" }}>
          <Doughnut data={chartData} options={options} />
        </div>
      ) : (
        <EmptyState icon={Shield} message="No category data available" />
      )}
    </div>
  );
};

// Main Component
export default function CameraTamperingDashboard() {
  const [weeklyTrendData, setWeeklyTrendData] = useState([]);
  const [categoryWiseData, setCategoryWiseData] = useState([]);

  const getWeeklyTrendData = () => {
    invokeApi(
      HTTP_METHODS.GET,
      `${HOSTNAME}${REST_URLS.CAMERA_TEMPERING_WEEKLY_TREND}`
    )
      .then((res) => {
        if (!res.message) {
          setWeeklyTrendData(res);
        }
      })
      .catch((err) => console.error(err));
  };
  const getCatWiseData = () => {
    invokeApi(
      HTTP_METHODS.GET,
      `${HOSTNAME}${REST_URLS.CAMERA_TEMPERING_CAT_WISE_DATA}`
    )
      .then((res) => {
        if (!res.message) {
          setCategoryWiseData(res);
        }
      })
      .catch((err) => console.error(err));
  };
  useEffect(() => {
    getWeeklyTrendData();
    getCatWiseData();
  }, []);
  return (
    <div className=" bg-gray-50 ">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 ">
          <WeeklyTrendChart data={weeklyTrendData} />
          <CategoryPieChart data={categoryWiseData} />
        </div>
      </div>
    </div>
  );
}
