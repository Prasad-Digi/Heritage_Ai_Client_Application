import React, { useState, useEffect } from "react";
import { BarChart3, TrendingUp, Users, Clock, Briefcase } from "lucide-react";
import "../../styles/incident.scss";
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
} from "chart.js";
import { Bar, Doughnut } from "react-chartjs-2";
import { HTTP_METHODS, invokeApi, plainApi } from "../../utils/http-service";
import { HOSTNAME, REST_URLS } from "../../utils/endpoints";
import moment from "moment";
import SiAutocomplete from "../../core/si-autocomplete";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  Title,
  Tooltip,
  Legend,
  ArcElement
);

// Mock Data
const mockdepartmentAttendanceData = [
  { department: "Sales", late: 2, onTime: 1, absent: 10 },
  { department: "HR", late: 0, onTime: 1, absent: 1 },
  { department: "IT Department", late: 10, onTime: 5, absent: 2 },
  { department: "Security Department", late: 5, onTime: 5, absent: 2 },
];

const mockdepartmentProductivityData = [
  { department: "Sales", productivity: 59.38 },
  { department: "HR", productivity: 66.67 },
  { department: "HR security department", productivity: 66.67 },
];

const mockuserInsightsData = [
  {
    userId: "Viswanath",
    avgProductivity: 91.67,
    avgCheckIn: "06:29 AM",
    avgCheckOut: "02:48 PM",
  },
  {
    userId: "Anita",
    avgProductivity: 81.25,
    avgCheckIn: "06:15 AM",
    avgCheckOut: "02:25 PM",
  },
];

const mockdepartmentInsightsData = [
  {
    department: "Sales",
    avgProductivity: 91.67,
    avgCheckIn: "06:29 AM",
    avgCheckOut: "02:48 PM",
  },
  {
    department: "HR",
    avgProductivity: 81.25,
    avgCheckIn: "06:15 AM",
    avgCheckOut: "02:25 PM",
  },
];

const userOvertimeData = [
  {
    userName: "Viswanath",
    avgOvertimeHours: 0.88,
    totalOvertimeHours: 1.75,
    records: 2,
  },
  {
    userName: "Anita",
    avgOvertimeHours: 0.17,
    totalOvertimeHours: 0.17,
    records: 1,
  },
];

const mockDepartmentOvertimeData = [
  {
    department: "Sales",
    avgOvertimeHours: 0.64,
    totalOvertimeHours: 1.92,
    records: 3,
  },

  {
    department: "IT Department",
    avgOvertimeHours: 0.8,
    totalOvertimeHours: 2.92,
    records: 5,
  },
  {
    department: "Security Department",
    avgOvertimeHours: 0.85,
    totalOvertimeHours: 1.82,
    records: 3,
  },
];
const NoDataScreen = ({ message = "No data available" }) => (
  <div className="flex flex-col items-center justify-center h-64 text-gray-500">
    <BarChart3 className="h-12 w-12 mb-3 text-gray-400" />
    <p className="text-sm font-medium">{message}</p>
  </div>
);
// Component 1: Department Wise Attendance
export const DepartmentAttendanceChart = ({ departmentAttendanceData }) => {
  if (!departmentAttendanceData?.length)
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-6 ">
        <div className="flex items-center gap-2 mb-4">
          <Briefcase className="h-5 w-5 text-blue-500" />
          <h2 className="text-lg font-semibold text-gray-900">
            Department Wise Attendance
          </h2>
        </div>
        <NoDataScreen message="No attendance data available" />
      </div>
    );
  const chartData = {
    labels: departmentAttendanceData.map((d) => d.department),
    datasets: [
      {
        label: "Present",
        data: departmentAttendanceData.map((d) => d.onTime),
        backgroundColor: "rgba(34, 197, 94, 0.8)",
        borderColor: "rgb(34, 197, 94)",
        borderWidth: 1,
        maxBarThickness: 50,
      },
      {
        label: "Late",
        data: departmentAttendanceData.map((d) => d.late),
        backgroundColor: "rgba(251, 191, 36, 0.8)",
        borderColor: "rgb(251, 191, 36)",
        borderWidth: 1,
        maxBarThickness: 50,
      },
      {
        label: "Absent",
        data: departmentAttendanceData.map((d) => d.absent),
        backgroundColor: "rgba(239, 68, 68, 0.8)",
        borderColor: "rgb(239, 68, 68)",
        borderWidth: 1,
        maxBarThickness: 50,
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
        titleFont: { size: 13, weight: "bold" },
        bodyFont: { size: 12 },
      },
    },
    scales: {
      x: {
        stacked: true,
        grid: { display: false },
        ticks: { font: { size: 12, weight: "500" } },
      },
      y: {
        stacked: true,
        beginAtZero: true,
        grid: { color: "rgba(0, 0, 0, 0.05)" },
        ticks: { stepSize: 1, font: { size: 11 } },
      },
    },
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <div className="flex items-center gap-2 mb-4">
        <Briefcase className="h-5 w-5 text-blue-500" />
        <h2 className="text-lg font-semibold text-gray-900">
          Department Wise Attendance
        </h2>
      </div>
      <div style={{ height: "360px" }}>
        <Bar data={chartData} options={options} />
      </div>
    </div>
  );
};

// Component 2: Average Productivity by Department
export const DepartmentProductivityChart = ({ departmentProductivityData }) => {
  if (!departmentProductivityData?.length)
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center gap-2 mb-4">
          <TrendingUp className="h-5 w-5 text-purple-500" />
          <h2 className="text-lg font-semibold text-gray-900">
            Average Productivity by Department
          </h2>
        </div>
        <NoDataScreen message="No productivity data available" />
      </div>
    );
  const COLORS = [
    "rgba(99, 102, 241, 0.8)",
    "rgba(168, 85, 247, 0.8)",
    "rgba(34, 197, 94, 0.8)",
    "rgba(239, 68, 68, 0.8)",
    "rgba(234, 179, 8, 0.8)",
    "rgba(59, 130, 246, 0.8)",
  ];

  const BORDER_COLORS = [
    "rgb(99, 102, 241)",
    "rgb(168, 85, 247)",
    "rgb(34, 197, 94)",
    "rgb(239, 68, 68)",
    "rgb(234, 179, 8)",
    "rgb(59, 130, 246)",
  ];
  const chartData = {
    labels: departmentProductivityData.map((d) => d.department),
    datasets: [
      {
        label: "Average Productivity (%)",
        data: departmentProductivityData.map((d) => d.productivity),
        backgroundColor: departmentProductivityData.map(
          (_, i) => COLORS[i % COLORS.length]
        ),
        borderColor: departmentProductivityData.map(
          (_, i) => BORDER_COLORS[i % BORDER_COLORS.length]
        ),
        borderWidth: 2,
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
        titleFont: { size: 13, weight: "bold" },
        bodyFont: { size: 12 },
        callbacks: {
          label: (context) => `Productivity: ${context.parsed}%`,
        },
      },
    },
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <div className="flex items-center gap-2 mb-4">
        <TrendingUp className="h-5 w-5 text-purple-500" />
        <h2 className="text-lg font-semibold text-gray-900">
          Average Productivity by Department
        </h2>
      </div>
      <div style={{ height: "320px" }}>
        <Doughnut data={chartData} options={options} />
      </div>
      <div className="grid grid-cols-3 gap-4 mt-4">
        {departmentProductivityData.map((dept, idx) => (
          <div
            key={dept.department}
            className="flex items-center justify-between p-3 bg-gray-50 rounded-lg h-fit"
          >
            <div className="flex items-center gap-3 w-full max-w-[180px]">
              <div
                className="w-4 h-4 rounded-full flex-shrink-0"
                style={{
                  backgroundColor:
                    idx === 0 ? "rgb(99, 102, 241)" : "rgb(168, 85, 247)",
                }}
              />

              <span
                className="font-medium text-gray-700 truncate"
                title={dept.department} // Tooltip for full name
              >
                {dept.department?.length > 10
                  ? `${dept.department?.slice(0, 10)}...`
                  : dept.department}
              </span>
            </div>
            <span className="text-lg font-bold text-gray-900 flex-shrink-0">
              {dept.productivity}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

// Component 3: User Wise Insights
export const UserInsightsTable = ({
  userInsightsData,
  searchedUser,
  userList,
  setSearchedUser,
  handleUserSearch,
}) => {
  if (!userInsightsData?.length)
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center gap-2 mb-4 justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-green-500" />
            <h2 className="text-lg font-semibold text-gray-900">
              User Wise Insights
            </h2>
          </div>
        </div>
        <NoDataScreen message="No user insights found" />
      </div>
    );
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <div className="flex items-center gap-2 mb-4 justify-between">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-green-500" />
          <h2 className="text-lg font-semibold text-gray-900">
            User Wise Insights
          </h2>
        </div>
        <div style={{ width: "200px" }}>
          <SiAutocomplete
            value={searchedUser}
            onChange={(val) => setSearchedUser(val)}
            options={userList}
            placeholder="Search User"
            onInputChange={(newInputValue) =>
              handleUserSearch(newInputValue, "name")
            }
            disablePortal
          />
        </div>
      </div>
      <div
        className="overflow-auto"
        style={{
          maxHeight: "400px",
          scrollbarWidth: "none",
          msOverflowStyle: "none",
        }}
      >
        <table className="w-full">
          <thead>
            <tr className="border-b border-gray-200">
              <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">
                User Name
              </th>
              <th className="text-center py-3 px-4 text-sm font-semibold text-gray-700">
                Avg Productivity
              </th>
              <th className="text-center py-3 px-4 text-sm font-semibold text-gray-700">
                Avg Check-In
              </th>
              <th className="text-center py-3 px-4 text-sm font-semibold text-gray-700">
                Avg Check-Out
              </th>
            </tr>
          </thead>
          <tbody>
            {userInsightsData.map((user, idx) => (
              <tr
                key={user.userName}
                className={idx % 2 === 0 ? "bg-gray-50" : "bg-white"}
              >
                <td className="py-3 px-4 font-medium text-gray-900">
                  {user.userId}
                </td>
                <td className="py-3 px-4 text-center">
                  <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-semibold bg-green-100 text-green-800">
                    {user.avgProductivity}%
                  </span>
                </td>
                <td className="py-3 px-4 text-center text-gray-700">
                  {moment(user?.avgCheckIn).format("hh:mm A")}
                </td>
                <td className="py-3 px-4 text-center text-gray-700">
                  {moment(user.avgCheckOut).format("hh:mm A")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// Component 4: Department Wise Insights
export const DepartmentInsightsTable = ({ departmentInsightsData }) => {
  if (!departmentInsightsData?.length)
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center gap-2 mb-4">
          <Briefcase className="h-5 w-5 text-indigo-500" />
          <h2 className="text-lg font-semibold text-gray-900">
            Department Wise Insights
          </h2>
        </div>
        <NoDataScreen message="No department insights found" />
      </div>
    );
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <div className="flex items-center gap-2 mb-4">
        <Briefcase className="h-5 w-5 text-indigo-500" />
        <h2 className="text-lg font-semibold text-gray-900">
          Department Wise Insights
        </h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-gray-200">
              <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">
                Department
              </th>
              <th className="text-center py-3 px-4 text-sm font-semibold text-gray-700">
                Avg Productivity
              </th>
              <th className="text-center py-3 px-4 text-sm font-semibold text-gray-700">
                Avg Check-In
              </th>
              <th className="text-center py-3 px-4 text-sm font-semibold text-gray-700">
                Avg Check-Out
              </th>
            </tr>
          </thead>
          <tbody>
            {departmentInsightsData.map((dept, idx) => (
              <tr
                key={dept.department}
                className={idx % 2 === 0 ? "bg-gray-50" : "bg-white"}
              >
                <td className="py-3 px-4 font-medium text-gray-900">
                  {dept.department}
                </td>
                <td className="py-3 px-4 text-center">
                  <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-semibold bg-indigo-100 text-indigo-800">
                    {dept.avgProductivity}%
                  </span>
                </td>
                <td className="py-3 px-4 text-center text-gray-700">
                  {moment(dept?.avgCheckIn).format("hh:mm A")}
                </td>
                <td className="py-3 px-4 text-center text-gray-700">
                  {moment(dept?.avgCheckOut).format("hh:mm A")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// Component 5: Overtime Hours Analysis
export const OvertimeAnalysisCharts = ({ departmentOvertimeData }) => {
  const deptOvertimeChartData = {
    labels: departmentOvertimeData.map((d) => d.department),
    datasets: [
      {
        label: "Avg Overtime (hrs)",
        data: departmentOvertimeData.map((d) => d.avgOvertimeHours),
        backgroundColor: "rgba(249, 115, 22, 0.8)",
        borderColor: "rgb(249, 115, 22)",
        borderWidth: 1,
        maxBarThickness: 100,
      },
      {
        label: "Total Overtime (hrs)",
        data: departmentOvertimeData.map((d) => d.totalOvertimeHours),
        backgroundColor: "rgba(239, 68, 68, 0.8)",
        borderColor: "rgb(239, 68, 68)",
        borderWidth: 1,
        maxBarThickness: 100,
      },
    ],
  };

  const chartOptions = {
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
        titleFont: { size: 13, weight: "bold" },
        bodyFont: { size: 12 },
        callbacks: {
          label: (context) =>
            `${context.dataset.label}: ${context.parsed.y} hours`,
        },
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        grid: { color: "rgba(0, 0, 0, 0.05)" },
        ticks: { font: { size: 11 } },
      },
      x: {
        grid: { display: false },
        ticks: { font: { size: 12, weight: "500" } },
      },
    },
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6 ">
      <div className="flex items-center gap-2 mb-4">
        <Clock className="h-5 w-5 text-orange-500" />
        <h2 className="text-lg font-semibold text-gray-900">
          Overtime Hours Analysis
        </h2>
      </div>

      {/* User Wise Chart */}
      <div className="mb-6">
        <h3 className="text-sm font-semibold text-gray-700 mb-3">
          Department wise overview
        </h3>
        <div style={{ height: "350px" }}>
          <Bar data={deptOvertimeChartData} options={chartOptions} />
        </div>
      </div>
    </div>
  );
};

// Main Demo Component
export default function AttendanceAnalyticsDashboard() {
  const [departmentAttendanceData, setDepartmentAttendanceData] = useState([]);
  const [departmentProductivityData, setDepartmentProductivityData] = useState(
    []
  );
  const [userInsightsData, setUserInsightsData] = useState([]);
  const [departmentInsightsData, setDepartmentInsightsData] = useState([]);
  const [departmentOvertimeData, setDepartmentOvertimeData] = useState([]);
  const [searchedUser, setSearchedUser] = useState("");
  const [userList, setUserList] = useState([]);
  let userTimeout = null;
  const loadUserOptions = async (inputValue, type = "name") => {
    try {
      const response = await plainApi(
        HTTP_METHODS.GET,
        `${HOSTNAME}${REST_URLS.SEARCH_USER}`,
        null,
        { searchTerm: inputValue }
      );
      const data = response || [];
      if (type === "name") {
        setUserList(
          data?.results?.map((item) => ({
            label: item.name,
            value: item.id,
          }))
        );
      }
    } catch (error) {
      console.error("Error fetching ticket options:", error);
    }
  };
  const handleUserSearch = (newInputValue, type) => {
    clearTimeout(userTimeout);
    if (newInputValue) {
      userTimeout = setTimeout(() => loadUserOptions(newInputValue, type), 300);
    }
  };
  const getDeptAttendanceData = () => {
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.DEPT_ATTANDANCE_DATA}`)
      .then((res) => {
        if (!res.message) {
          setDepartmentAttendanceData(res);
        }
      })
      .catch((err) => console.error(err));
  };
  const getDeptProductivityData = () => {
    invokeApi(
      HTTP_METHODS.GET,
      `${HOSTNAME}${REST_URLS.DEPT_PRODUCTIVITY_DATA}`
    )
      .then((res) => {
        if (!res.message) {
          setDepartmentProductivityData(res);
        }
      })
      .catch((err) => console.error(err));
  };
  const getUserInsightData = () => {
    const params = {};
    if (searchedUser) {
      params["userId"] = searchedUser?.value;
    }
    invokeApi(
      HTTP_METHODS.GET,
      `${HOSTNAME}${REST_URLS.USER_INSIGHT_DATA}`,
      null,
      params
    )
      .then((res) => {
        if (!res.message) {
          setUserInsightsData(res);
        }
      })
      .catch((err) => console.error(err));
  };
  const getDeptInsightData = () => {
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.DEPT_INSIGHT_DATA}`)
      .then((res) => {
        if (!res.message) {
          setDepartmentInsightsData(res);
        }
      })
      .catch((err) => console.error(err));
  };
  const getDeptOvertimeData = () => {
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.DEPT_OVERTIME_DATA}`)
      .then((res) => {
        if (!res.message) {
          setDepartmentOvertimeData(res);
        }
      })
      .catch((err) => console.error(err));
  };

  useEffect(() => {
    getDeptAttendanceData();
    getDeptProductivityData();
    getDeptInsightData();
    getDeptOvertimeData();
  }, []);
  useEffect(() => {
    getUserInsightData();
  }, [searchedUser]);
  return (
    <div className="min-h-screen bg-gray-50 mt-6 dashboard-animation">
      <div className="max-w-7xl mx-auto space-y-6 chart-container">
        {/* <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            Attendance Analytics Dashboard
          </h1>
          <p className="text-gray-600">
            Comprehensive insights into attendance, productivity, and overtime
            metrics
          </p>
        </div> */}

        {/* Row 1: Department Attendance & Productivity */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 ">
          <DepartmentAttendanceChart
            departmentAttendanceData={departmentAttendanceData}
          />
          <DepartmentProductivityChart
            departmentProductivityData={departmentProductivityData}
          />
        </div>

        {/* Row 2: User & Department Insights Tables */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 ">
          <UserInsightsTable
            userInsightsData={userInsightsData}
            searchedUser={searchedUser}
            userList={userList}
            handleUserSearch={handleUserSearch}
            setSearchedUser={setSearchedUser}
          />
          <DepartmentInsightsTable
            departmentInsightsData={departmentInsightsData}
          />
        </div>

        {/* Row 3: Overtime Analysis */}
        <OvertimeAnalysisCharts
          departmentOvertimeData={departmentOvertimeData}
        />
      </div>
    </div>
  );
}
