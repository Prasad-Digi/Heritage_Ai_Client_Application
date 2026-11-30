import React, { useState, useEffect, useContext, useLayoutEffect } from "react";
import {
  Camera,
  Users,
  AlertTriangle,
  Shield,
  TrendingUp,
  Clock,
  Activity,
  PieChart,
  Zap,
  Calendar,
  BarChart3,
  Building2,
  Scale,
} from "lucide-react";
import "../styles/incident.scss";
import { HOSTNAME, REST_URLS } from "../utils/endpoints";
import { HTTP_METHODS, invokeApi } from "../utils/http-service";
import { navigationItems } from "./Sidebar";
import { UserContext } from "../context";
import { useNavigate } from "react-router-dom";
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
  Filler,
  ArcElement,
} from "chart.js";
import { Bar, Line, Pie } from "react-chartjs-2";
import EmployeeDashboard from "./helper-components/EmployeeDashboard";
import SecurityUnauthorizedDashboard from "./helper-components/SecurityUnauthorizedDashboard";
import HeadcountDashboard, {
  normalizeLabel,
  toTitleCase,
} from "./helper-components/HeadCountDashboard";
import CameraTamperingDashboard from "./helper-components/CameraTamperingDashboard";
import BranchComparison from "./helper-components/BranchComparison";
import { Button } from "./ui/button";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  Title,
  Tooltip,
  Legend,
  Filler,
  ArcElement
);

const initialData = {
  overview: {
    totalCameras: 0,
    onlineCameras: 0,
    offlineCameras: 0,
    maintenanceCameras: 0,
    totalIncidents: 0,
    activeIncidents: 0,
    resolvedIncidents: 0,
    totalEmployees: 0,
    presentEmployees: 0,
    absentEmployees: 0,
    lateArrivals: 0,
  },
  incidents: {
    byStatus: {
      opened: 0,
      investigating: 0,
      resolved: 0,
      closed: 0,
    },
    bySeverity: {
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
    },
    recent: [],
  },
  cameras: {
    byLocation: [],
    recentAlerts: [],
  },
  attendance: {
    todayStats: {
      onTime: 0,
      late: 0,
      veryLate: 0,
      absent: 0,
      earlyCheckout: 0,
    },
    recentLogs: [],
    weeklyTrend: [],
  },
  systemHealth: {
    uptime: 100,
    responseTime: 45,
    storageUsed: 67,
    alertsToday: 23,
  },
  securityMetrics: {
    unauthEvents: {
      today: 0,
      total: 0,
    },
    headCount: {
      today: 0,
      total: 0,
    },
    cameraTampering: {
      today: 0,
      total: 0,
    },
    topIssueCategory: {
      name: "-",
      count: 0,
    },
    mttr: {
      current: 0,
      total: 0,
    },
  },
};

const monthShortMap = {
  January: "Jan",
  February: "Feb",
  March: "Mar",
  April: "Apr",
  May: "May",
  June: "Jun",
  July: "Jul",
  August: "Aug",
  September: "Sep",
  October: "Oct",
  November: "Nov",
  December: "Dec",
};

const initailWeeklyAttendanceData = [
  { day: "Monday", present: 0, absent: 0, late: 0 },
  { day: "Tuesday", present: 0, absent: 0, late: 0 },
  { day: "Wednesday", present: 0, absent: 0, late: 0 },
  { day: "Thursday", present: 0, absent: 0, late: 0 },
  { day: "Friday", present: 0, absent: 0, late: 0 },
  { day: "Saturday", present: 0, absent: 0, late: 0 },
  { day: "Sunday", present: 0, absent: 0, late: 0 },
];

const initialMonthlyIncidentsData = [
  { month: "January", count: 0, closed: 0 },
  { month: "February", count: 0, closed: 0 },
  { month: "March", count: 0, closed: 0 },
  { month: "April", count: 0, closed: 0 },
  { month: "May", count: 0, closed: 0 },
  { month: "June", count: 0, closed: 0 },
  { month: "July", count: 0, closed: 0 },
  { month: "August", count: 0, closed: 0 },
  { month: "September", count: 0, closed: 0 },
  { month: "October", count: 0, closed: 0 },
  { month: "November", count: 0, closed: 0 },
  { month: "December", count: 0, closed: 0 },
];

export function Dashboard() {
  const [dashboardData, setDashboardData] = useState(initialData);
  const [monthlyIncidentsData, setMonthlyIncidentsData] = useState(
    initialMonthlyIncidentsData
  );
  const [weeklyAttendanceData, setWeeklyAttendanceData] = useState(
    initailWeeklyAttendanceData
  );
  const [loading, setLoading] = useState(true);
  const { user } = useContext(UserContext);
  const [attendanceStats, setAttendanceStats] = useState({
    totalEmployees: 0,
    totalPresent: 0,
    totalAbsent: 0,
    totalLate: 0,
    overallAttendanceRate: 0,
  });
  const [activeTab, setActiveTab] = useState("overview");
  // Distribution" cards. Raw per-block rows from the additive
  // overview-by-block endpoint (last-15-minute window).
  const [blockHeadcountOverview, setBlockHeadcountOverview] = useState([]);

  const navigate = useNavigate();

  const loadMonthlyIncidentData = () => {
    invokeApi(
      HTTP_METHODS.GET,
      `${HOSTNAME}${REST_URLS.MONTHLY_INCIDENT}`,
      null,
      { type: "MONTHLY" }
    )
      .then((res) => {
        if (res && !res.message) {
          setMonthlyIncidentsData(res);
        }
      })
      .catch((err) => console.error("Error fetching incident stats:", err));
  };

  const loadWeeklyAttendanceData = () => {
    invokeApi(
      HTTP_METHODS.GET,
      `${HOSTNAME}${REST_URLS.WEEKLY_ATTENDANCE}`,
      null
    )
      .then((res) => {
        if (res && !res.message) {
          setWeeklyAttendanceData(res);
        }
      })
      .catch((err) => console.error("Error fetching Attendance:", err));
  };

  const loadCameraStats = () => {
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.CAMERA_STATS}`)
      .then((res) => {
        if (res && !res.message) {
          setDashboardData((prevVal) => ({
            ...prevVal,
            overview: {
              ...prevVal.overview,
              totalCameras: res?.total || 0,
              onlineCameras: res?.online || 0,
              offlineCameras: res?.offline || 0,
              maintenanceCameras: res?.maintenance || 0,
            },
            cameras: {
              ...prevVal.cameras,
              byLocation: res?.byLocation || [],
            },
          }));
        }
      })
      .catch((err) => console.error("Error fetching camera stats:", err));
  };

  const loadIncidentStats = () => {
    invokeApi(
      HTTP_METHODS.GET,
      `${HOSTNAME}${REST_URLS.DASHBOARD_INCIDENT_STATS}`
    )
      .then((res) => {
        if (res && !res.message) {
          setDashboardData((prevVal) => ({
            ...prevVal,
            overview: {
              ...prevVal.overview,
              totalIncidents: res?.total || 0,
              activeIncidents: res?.active || 0,
              resolvedIncidents: res?.resolved || 0,
              closedIncidents: res?.closed || 0,
            },
            incidents: {
              ...prevVal.incidents,
              byStatus: {
                opened: res?.active || 0,
                investigating: res?.investigating || 0,
                resolved: res?.resolved || 0,
                closed: res?.closed || 0,
              },
              bySeverity: res?.bySeverity || {
                critical: 0,
                high: 0,
                medium: 0,
                low: 0,
              },
            },
          }));
        }
      })
      .catch((err) => console.error("Error fetching incident stats:", err));
  };

  const loadAttendanceStats = () => {
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.ATTENDANCE_STATS}`)
      .then((res) => {
        if (Array.isArray(res)) {
          let stats = {
            totalEmployees: 0,
            totalPresent: 0,
            totalAbsent: 0,
            totalLate: 0,
            overallAttendanceRate: 0,
          };

          res.forEach((item) => {
            switch (item.status) {
              case "TOTAL":
                stats.totalEmployees = item.count || 0;
                break;
              case "PRESENT":
                stats.totalPresent = item.count || 0;
                break;
              case "ABSENT":
                stats.totalAbsent = item.count || 0;
                break;
              case "LATE":
                stats.totalLate = item.count || 0;
                break;
              case "ATTENDANCE_RATE":
                stats.overallAttendanceRate = item.value || 0;
                break;
              default:
                break;
            }
          });

          setAttendanceStats(stats);
        }
      })
      .catch((err) => console.error("Error fetching attendance stats:", err));
  };
  const loadStatsData = () => {
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.DASHBOARD_STATS}`)
      .then((res) => {
        const data = {
          unauthEvents: res?.unauthData,
          headCount: res?.headCountData,
          cameraTampering: res?.cameraTameringData,
          topIssueCategory: {
            name: res?.topIssueCategory?.total[0]?.category,
            count: res?.topIssueCategory?.total[0]?.count,
          },
          mttr: {
            current: res?.mttrData?.today,
            total: res?.mttrData?.total,
          },
        };
        setDashboardData((prevVal) => ({ ...prevVal, securityMetrics: data }));
      })
      .catch((err) => console.error("Error fetching attendance stats:", err));
  };

  const loadHeadCountOverviewByBlock = () => {
    invokeApi(
      HTTP_METHODS.GET,
      `${HOSTNAME}${REST_URLS.HEADCOUNT_OVERVIEW_BY_BLOCK}`
    )
      .then((res) => {
        if (res && Array.isArray(res.blocks)) {
          setBlockHeadcountOverview(res.blocks);
        }
      })
      .catch((err) =>
        console.error("Error fetching block-wise headcount overview:", err)
      );
  };

  const StatCard = ({
    icon: Icon,
    title,
    value,
    subtitle,
    trend,
    color,
    style,
    index,
  }) => {
    return (
      <div
        id={`stat-card-${index}`}
        data-animate
        className={`bg-white rounded-xl border border-gray-200 p-6 hover:shadow-xl transition-all duration-500 transform hover:-translate-y-1 `}
        style={{
          transitionDelay: `${index * 100}ms`,
        }}
      >
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1">
              <div
                className={`p-2 rounded-lg ${color} transform transition-all duration-300 hover:scale-110 hover:rotate-6`}
                style={{ ...style }}
              >
                <Icon className="h-5 w-5 text-white" />
              </div>
              <p className="text-sm font-medium text-gray-600">{title}</p>
            </div>
            <p className="text-2xl font-bold text-gray-800 mt-2 animate-number">
              {loading ? "—" : value}
            </p>
            {subtitle && (
              <p className="text-sm text-gray-500 mt-1">{subtitle}</p>
            )}
          </div>
        </div>
      </div>
    );
  };

  const getSeverityStyles = (severity) => {
    const styles = {
      critical: "bg-red-100 text-red-800 border-red-300",
      high: "bg-orange-100 text-orange-800 border-orange-300",
      medium: "bg-yellow-100 text-yellow-800 border-yellow-300",
      low: "bg-blue-100 text-blue-800 border-blue-300",
    };
    return styles[severity] || styles.low;
  };

  const BLOCK_COLOR_PALETTE = [
    "bg-indigo-100 text-indigo-800 border-indigo-300",
    "bg-teal-100 text-teal-800 border-teal-300",
    "bg-purple-100 text-purple-800 border-purple-300",
    "bg-cyan-100 text-cyan-800 border-cyan-300",
    "bg-slate-100 text-slate-800 border-slate-300",
    "bg-violet-100 text-violet-800 border-violet-300",
  ];
  const getBlockStyles = (index) =>
    BLOCK_COLOR_PALETTE[index % BLOCK_COLOR_PALETTE.length];

  const BLOCK_CHART_COLORS = [
    "rgba(99, 102, 241, 0.8)", // indigo
    "rgba(20, 184, 166, 0.8)", // teal
    "rgba(168, 85, 247, 0.8)", // purple
    "rgba(6, 182, 212, 0.8)", // cyan
    "rgba(100, 116, 139, 0.8)", // slate
    "rgba(139, 92, 246, 0.8)", // violet
  ];

  const weeklyAttendanceChartData = {
    labels: weeklyAttendanceData.map((d) => d.day),
    datasets: [
      {
        label: "Present",
        data: weeklyAttendanceData.map((d) => d.present),
        backgroundColor: "rgba(34, 197, 94, 0.8)",
        borderColor: "rgb(34, 197, 94)",
        borderWidth: 1,
      },
      {
        label: "Late",
        data: weeklyAttendanceData.map((d) => d.late),
        backgroundColor: "rgba(251, 191, 36, 0.8)",
        borderColor: "rgb(251, 191, 36)",
        borderWidth: 1,
      },
      {
        label: "Absent",
        data: weeklyAttendanceData.map((d) => d.absent),
        backgroundColor: "rgba(239, 68, 68, 0.8)",
        borderColor: "rgb(239, 68, 68)",
        borderWidth: 1,
      },
    ],
  };

  const weeklyAttendanceChartOptions = {
    indexAxis: "y",
    responsive: true,
    maintainAspectRatio: false,
    animation: {
      duration: 1500,
      easing: "easeInOutQuart",
    },
    plugins: {
      legend: {
        position: "bottom",
        labels: {
          padding: 15,
          usePointStyle: true,
          font: {
            size: 10,
            family: "'Inter', sans-serif",
          },
        },
      },
      tooltip: {
        backgroundColor: "rgba(0, 0, 0, 0.8)",
        padding: 12,
        titleFont: {
          size: 13,
          weight: "bold",
        },
        bodyFont: {
          size: 12,
        },
        callbacks: {
          label: function (context) {
            return `${context.dataset.label}: ${context.parsed.x} employees`;
          },
        },
      },
    },
    scales: {
      x: {
        stacked: true,
        grid: {
          display: true,
          color: "rgba(0, 0, 0, 0.05)",
        },
        ticks: {
          font: {
            size: 11,
          },
        },
      },
      y: {
        stacked: true,
        grid: {
          display: false,
        },
        ticks: {
          font: {
            size: 12,
            weight: "500",
          },
        },
      },
    },
  };

  const monthlyIncidentsChartData = {
    labels: monthlyIncidentsData.map((d) => monthShortMap[d.month]),
    datasets: [
      {
        label: "Total Incidents",
        data: monthlyIncidentsData.map((d) => d.count),
        borderColor: "rgba(68, 205, 239, 1)",
        backgroundColor: "rgba(158, 227, 250, 0.3)",
        fill: true,
        tension: 0.4,
        pointRadius: 4,
        pointBackgroundColor: "rgba(68, 205, 239, 1)",
      },
      {
        label: "Closed Incidents",
        data: monthlyIncidentsData.map((d) => d.closed),
        borderColor: "rgb(34, 197, 94)",
        backgroundColor: "rgba(34, 197, 94, 0.3)",
        fill: true,
        tension: 0.4,
        pointRadius: 4,
        pointBackgroundColor: "rgb(34, 197, 94)",
      },
    ],
  };

  const monthlyIncidentsChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    animation: {
      duration: 1500,
      easing: "easeInOutQuart",
    },
    plugins: {
      legend: {
        position: "bottom",
        labels: {
          padding: 15,
          usePointStyle: true,
          font: {
            size: 10,
            family: "'Inter', sans-serif",
          },
        },
      },
      tooltip: {
        backgroundColor: "rgba(0, 0, 0, 0.8)",
        padding: 12,
        titleFont: { size: 13, weight: "bold" },
        bodyFont: { size: 12 },
        callbacks: {
          label: function (context) {
            return `${context.dataset.label}: ${context.parsed.y} incidents`;
          },
        },
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        grid: {
          color: "rgba(0, 0, 0, 0.05)",
        },
        ticks: {
          font: { size: 11 },
        },
      },
      x: {
        grid: {
          display: false,
        },
        ticks: {
          font: { size: 12, weight: "500" },
        },
      },
    },
  };

  useEffect(() => {
    const fetchAll = async () => {
      try {
        await Promise.all([
          loadCameraStats(),
          loadIncidentStats(),
          loadAttendanceStats(),
          loadMonthlyIncidentData(),
          loadWeeklyAttendanceData(),
          loadStatsData(),
          loadHeadCountOverviewByBlock(),
        ]);
      } finally {
        setLoading(false);
      }
    };

    fetchAll();
  }, []);

  const accessibleItems = navigationItems.filter(
    (item) => user?.roleId?.permissions?.[item.permissionKey] !== "NULL"
  );

  useEffect(() => {
    const dashboardNav = accessibleItems.find(
      (item) => item.permissionKey === "dashboard"
    );
    if (!dashboardNav) {
      navigate(accessibleItems[0]?.path);
    }
  }, [user]);

  const calculateCameraPercentage = () => {
    if (dashboardData.overview.totalCameras === 0) return "0%";
    return `${Math.round(
      (dashboardData.overview.onlineCameras /
        dashboardData.overview.totalCameras) *
        100
    )}%`;
  };

  const calculateIncidentChange = () => {
    const total = dashboardData.overview.totalIncidents;
    const active = dashboardData.overview.activeIncidents;
    if (total === 0) return "0%";
    return `${Math.round((active / total) * 100)}%`;
  };


  const normalizedBlockOverview = React.useMemo(() => {
    const map = new Map();
    blockHeadcountOverview.forEach((entry) => {
      if (!entry || typeof entry.block !== "string") return;
      const key = normalizeLabel(entry.block);
      const label =
        entry.block === "Unassigned" ? "Unassigned" : toTitleCase(entry.block);
      const busiestFloor = entry.busiestFloor
        ? {
            floor:
              entry.busiestFloor.floor === "Unassigned"
                ? "Unassigned"
                : toTitleCase(entry.busiestFloor.floor),
            count: entry.busiestFloor.count || 0,
          }
        : null;

      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          key,
          label,
          totalCount: entry.totalCount || 0,
          busiestFloor,
        });
      } else {
        existing.totalCount += entry.totalCount || 0;
        if (
          busiestFloor &&
          (!existing.busiestFloor || busiestFloor.count > existing.busiestFloor.count)
        ) {
          existing.busiestFloor = busiestFloor;
        }
      }
    });
    return Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label)
    );
  }, [blockHeadcountOverview]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 p-4 md:p-6 lg:p-8 flex items-center justify-center">
        <div className="text-center">
          <Activity className="h-12 w-12 text-blue-500 animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Loading dashboard data...</p>
        </div>
      </div>
    );
  }
  const TABS = [
    { id: "overview", label: "Overview", icon: Activity },
    { id: "attendance", label: "Attendance Analytics", icon: Users },
    { id: "security", label: "Security Monitoring", icon: Shield },
    { id: "headcount", label: "Headcount Analysis", icon: BarChart3 },
    { id: "tampering", label: "Camera Tampering", icon: Camera },
    { id: "branch-comparison", label: "Branch Comparison", icon: Scale },
  ];
  return (
    <div>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl text-gray-900 mb-2">Dashboard</h1>
          <p className="text-gray-600">
            Monitor key security metrics, incidents, and system performance
          </p>
        </div>
      </div>
      <div
        className="w-full overflow-x-auto m-4"
        style={{ marginTop: "10px", marginBottom: "20px" }}
      >
        <div className="inline-flex gap-2 p-1 bg-gray-100 rounded-lg min-w-max sm:min-w-0 px-4 py-2 ">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <Button
                key={tab.id}
                variant={activeTab === tab.id ? "default" : "ghost"}
                size="sm"
                onClick={() => setActiveTab(tab.id)}
                className="flex items-center gap-2 whitespace-nowrap "
                style={{ cursor: "pointer" }}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </Button>
            );
          })}
        </div>
      </div>

      {activeTab === "overview" && (
        <div className="dashboard-animation animate-number">
          <div className="max-w-7xl mx-auto space-y-6">
            {/* Main Stats Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                icon={Camera}
                title="Active Cameras"
                value={`${dashboardData.overview.onlineCameras}/${dashboardData.overview.totalCameras}`}
                subtitle={`${dashboardData.overview.offlineCameras} offline${
                  dashboardData.overview.maintenanceCameras > 0
                    ? `, ${dashboardData.overview.maintenanceCameras} maintenance`
                    : ""
                }`}
                trend={{
                  type:
                    dashboardData.overview.offlineCameras === 0
                      ? "up"
                      : "neutral",
                  value: calculateCameraPercentage(),
                }}
                color=""
                style={{
                  background: "#33a4faff",
                }}
                index={0}
              />

              <StatCard
                icon={AlertTriangle}
                title="Active Incidents"
                value={dashboardData.overview.activeIncidents}
                subtitle={`${dashboardData.overview.totalIncidents} total, ${dashboardData.overview.resolvedIncidents} resolved, ${dashboardData.overview.closedIncidents} closed`}
                trend={{
                  type:
                    dashboardData.overview.activeIncidents > 0 ? "up" : "down",
                  value: calculateIncidentChange(),
                }}
                color=""
                style={{
                  background: "#fa9e3cff",
                }}
                index={1}
              />

              <StatCard
                icon={Users}
                title="Present Today"
                value={`${attendanceStats.totalPresent}/${attendanceStats.totalEmployees}`}
                subtitle={`${attendanceStats.totalLate} late arrivals`}
                trend={{
                  type: "up",
                  value: attendanceStats.overallAttendanceRate + "%",
                }}
                color=""
                style={{
                  background: "#53e16bff",
                }}
                index={2}
              />

              <StatCard
                icon={Clock}
                title="MTTR"
                value={`${dashboardData.securityMetrics.mttr.total} hrs`}
                subtitle={`Today: ${dashboardData.securityMetrics.mttr.current}h`}
                color=""
                style={{
                  background: "#25d8a3ff",
                }}
                index={3}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
              <StatCard
                icon={Shield}
                title="Unauthorized Access Attempts (Today)"
                value={dashboardData.securityMetrics?.unauthEvents?.today}
                subtitle={`${dashboardData.securityMetrics?.unauthEvents?.total} Total`}
                color=""
                style={{
                  background: "#f95050fe",
                }}
                index={4}
              />

              <StatCard
                icon={Users}
                title="Total On-Site Headcount (Today)"
                value={dashboardData?.securityMetrics?.headCount?.today}
                subtitle={`${dashboardData?.securityMetrics?.headCount?.total} Total`}
                color=""
                style={{
                  background: "#845df9ff",
                }}
                index={5}
              />

              <StatCard
                icon={Camera}
                title="Camera Tampering Alerts (Today)"
                value={dashboardData.securityMetrics.cameraTampering.today}
                subtitle={`${dashboardData.securityMetrics.cameraTampering.total} Total`}
                color=""
                style={{
                  background: "#faa03fff",
                }}
                index={6}
              />

              <StatCard
                icon={AlertTriangle}
                title="Leading Incident Category"
                value={dashboardData.securityMetrics.topIssueCategory.name}
                subtitle={`${dashboardData.securityMetrics.topIssueCategory.count} incidents`}
                color=""
                style={{
                  background: "#7548faff",
                }}
                index={7}
              />
            </div>

            {/* Charts Row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Incident Status Breakdown */}
              <div
                id="incident-status-chart"
                data-animate
                className={`bg-white rounded-xl border border-gray-200 p-6 chart-container hover:shadow-xl transition-all duration-500 opacity-0 -translate-x-8`}
              >
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                    <PieChart className="h-5 w-5 text-blue-500 animate-pulse" />
                    Incident Status
                  </h2>
                </div>
                <div className="space-y-4">
                  {Object.entries(dashboardData.incidents.byStatus)?.map(
                    ([status, count], idx) => {
                      const totalIncidents = Object.values(
                        dashboardData.incidents.byStatus
                      ).reduce((a, b) => a + b, 0);
                      const percentage =
                        totalIncidents > 0 ? (count / totalIncidents) * 100 : 0;

                      return (
                        <div key={status} className="space-y-2 group">
                          <div className="flex items-center justify-between text-sm">
                            <span className="capitalize font-medium text-gray-700 group-hover:text-gray-900 transition-colors">
                              {status}
                            </span>
                            <span className="font-semibold text-gray-900">
                              {count} ({percentage.toFixed(0)}%)
                            </span>
                          </div>
                          <div className="w-full bg-gray-200 rounded-full h-2 overflow-hidden">
                            <div
                              className={`h-2 rounded-full transition-all duration-1000 ease-out relative overflow-hidden ${
                                status === "opened"
                                  ? "bg-red-500"
                                  : status === "investigating"
                                  ? "bg-yellow-600"
                                  : status === "resolved"
                                  ? "bg-green-600"
                                  : "bg-blue-600"
                              }`}
                              style={{
                                width: `${percentage}%`,
                                backgroundColor:
                                  status === "opened"
                                    ? "#ef4444"
                                    : status === "investigating"
                                    ? "#ca8a04"
                                    : status === "resolved"
                                    ? "#16a34a"
                                    : "#2563eb",
                              }}
                            >
                              <div className="progress-bar-animated absolute inset-0"></div>
                            </div>
                          </div>
                        </div>
                      );
                    }
                  )}
                </div>

                {/* Severity Breakdown */}
                <div className="mt-6 pt-6 border-t border-gray-200">
                  <h3 className="text-sm font-semibold text-gray-900 mb-4">
                    By Severity
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    {Object.entries(dashboardData.incidents.bySeverity)?.map(
                      ([severity, count], idx) => (
                        <div
                          key={severity}
                          className={`p-3 rounded-lg border ${getSeverityStyles(
                            severity
                          )} transform transition-all duration-500 hover:scale-105 hover:shadow-lg `}
                          style={{
                            transitionDelay: `${400 + idx * 100}ms`,
                          }}
                        >
                          <p className="text-xs font-medium capitalize mb-1">
                            {severity}
                          </p>
                          <p className="text-2xl font-bold">{count}</p>
                        </div>
                      )
                    )}
                  </div>
                </div>
              </div>

              {/* Weekly Attendance Trend */}
              <div
                id="weekly-attendance-chart"
                data-animate
                className={`bg-white rounded-xl border border-gray-200 p-6 chart-container hover:shadow-xl transition-all duration-500 `}
              >
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-5 w-5 text-blue-500 animate-pulse" />
                    <h2 className="text-lg font-semibold text-gray-900">
                      Weekly Attendance Trend
                    </h2>
                  </div>
                </div>
                <div style={{ height: "320px" }}>
                  <Bar
                    data={weeklyAttendanceChartData}
                    options={weeklyAttendanceChartOptions}
                  />
                </div>
              </div>
            </div>

            {/* Charts Row - Monthly Incidents & Pie Chart */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Monthly Incidents Trend */}
              <div
                id="monthly-incidents-chart"
                data-animate
                className={`bg-white rounded-xl border border-gray-200 p-6 chart-container hover:shadow-xl transition-all duration-500 `}
              >
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="h-5 w-5 text-orange-500 animate-pulse" />
                    <h2 className="text-lg font-semibold text-gray-900">
                      Monthly Incidents Trend
                    </h2>
                  </div>
                </div>
                <div style={{ height: "320px" }}>
                  <Line
                    data={monthlyIncidentsChartData}
                    options={monthlyIncidentsChartOptions}
                  />
                </div>
              </div>

              {/* Pie Chart */}
              <div
                id="incident-distribution-chart"
                data-animate
                className={`bg-white rounded-xl border border-gray-200 p-6 chart-container hover:shadow-xl transition-all duration-500 `}
                style={{ height: "400px" }}
              >
                <div className="flex items-center gap-2 mb-4">
                  <PieChart className="h-5 w-5 text-gray-400 animate-pulse" />
                  <h2 className="text-lg font-semibold text-gray-900">
                    Incident Distribution
                  </h2>
                </div>
                <div style={{ height: "320px" }}>
                  <Pie
                    data={{
                      labels: Object.keys(dashboardData.incidents.byStatus).map(
                        (s) => s.charAt(0).toUpperCase() + s.slice(1)
                      ),
                      datasets: [
                        {
                          data: Object.values(dashboardData.incidents.byStatus),
                          backgroundColor: [
                            "rgba(239, 68, 68, 0.8)",
                            "rgba(251, 191, 36, 0.8)",
                            "rgba(34, 197, 94, 0.8)",
                            "rgba(59, 130, 246, 0.8)",
                          ],
                          borderColor: "#fff",
                          borderWidth: 2,
                        },
                      ],
                    }}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      animation: {
                        duration: 1500,
                        easing: "easeInOutQuart",
                        animateRotate: true,
                        animateScale: true,
                      },
                      plugins: {
                        legend: {
                          position: "bottom",
                          labels: {
                            usePointStyle: true,
                            padding: 15,
                            font: {
                              size: 10,
                              family: "'Inter', sans-serif",
                            },
                          },
                        },
                        tooltip: {
                          backgroundColor: "rgba(0, 0, 0, 0.8)",
                          padding: 12,
                          titleFont: {
                            size: 13,
                            weight: "bold",
                          },
                          bodyFont: {
                            size: 12,
                          },
                          callbacks: {
                            label: function (context) {
                              const total = context.dataset.data.reduce(
                                (a, b) => a + b,
                                0
                              );
                              const value = context.parsed;
                              const percent =
                                total > 0
                                  ? ((value / total) * 100).toFixed(1)
                                  : 0;
                              return `${context.label}: ${value} incidents (${percent}%)`;
                            },
                          },
                        },
                      },
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Charts Row - Block-wise Headcount */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Busiest Floor by Block */}
              <div
                id="block-busiest-floor-card"
                data-animate
                className="bg-white rounded-xl border border-gray-200 p-6 chart-container hover:shadow-xl transition-all duration-500"
                style={{ height: "400px" }}
              >
                <div className="flex items-center gap-2 mb-4">
                  <Building2 className="h-5 w-5 text-indigo-500 animate-pulse" />
                  <h2 className="text-lg font-semibold text-gray-900">
                    Busiest Floor by Block
                  </h2>
                </div>
                <div
                  className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] auto-rows-min gap-3 overflow-y-auto pr-1"
                  style={{ height: "320px" }}
                >
                  {normalizedBlockOverview.length === 0 ? (
                    <p className="text-sm text-gray-500 col-span-full">
                      No block headcount data available for the last 15
                      minutes.
                    </p>
                  ) : (
                    normalizedBlockOverview.map((block, idx) => (
                      <div
                        key={block.key}
                        className={`p-3 rounded-lg border ${getBlockStyles(
                          idx
                        )} transform transition-all duration-500 hover:scale-105 hover:shadow-lg`}
                        style={{ transitionDelay: `${400 + idx * 100}ms` }}
                      >
                        <p
                          className="text-xs font-medium mb-1 truncate"
                          title={block.label}
                        >
                          {block.label}
                        </p>
                        <p className="text-lg font-bold truncate">
                          {block.busiestFloor
                            ? `${block.busiestFloor.floor} — ${block.busiestFloor.count}`
                            : "No data"}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Block-wise Headcount Distribution */}
              <div
                id="block-headcount-distribution-chart"
                data-animate
                className="bg-white rounded-xl border border-gray-200 p-6 chart-container hover:shadow-xl transition-all duration-500"
                style={{ height: "400px" }}
              >
                <div className="flex items-center gap-2 mb-4">
                  <PieChart className="h-5 w-5 text-gray-400 animate-pulse" />
                  <h2 className="text-lg font-semibold text-gray-900">
                    Block-wise Headcount Distribution
                  </h2>
                </div>
                <div style={{ height: "320px" }}>
                  {normalizedBlockOverview.length === 0 ? (
                    <p className="text-sm text-gray-500">
                      No block headcount data available for the last 15
                      minutes.
                    </p>
                  ) : (
                    <Pie
                      data={{
                        labels: normalizedBlockOverview.map((b) => b.label),
                        datasets: [
                          {
                            data: normalizedBlockOverview.map(
                              (b) => b.totalCount
                            ),
                            backgroundColor: normalizedBlockOverview.map(
                              (_, idx) =>
                                BLOCK_CHART_COLORS[
                                  idx % BLOCK_CHART_COLORS.length
                                ]
                            ),
                            borderColor: "#fff",
                            borderWidth: 2,
                          },
                        ],
                      }}
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        animation: {
                          duration: 1500,
                          easing: "easeInOutQuart",
                          animateRotate: true,
                          animateScale: true,
                        },
                        plugins: {
                          legend: {
                            position: "bottom",
                            labels: {
                              usePointStyle: true,
                              padding: 15,
                              font: {
                                size: 10,
                                family: "'Inter', sans-serif",
                              },
                            },
                          },
                          tooltip: {
                            backgroundColor: "rgba(0, 0, 0, 0.8)",
                            padding: 12,
                            titleFont: {
                              size: 13,
                              weight: "bold",
                            },
                            bodyFont: {
                              size: 12,
                            },
                            callbacks: {
                              label: function (context) {
                                const total = context.dataset.data.reduce(
                                  (a, b) => a + b,
                                  0
                                );
                                const value = context.parsed;
                                const percent =
                                  total > 0
                                    ? ((value / total) * 100).toFixed(1)
                                    : 0;
                                return `${context.label}: ${value} (${percent}%)`;
                              },
                            },
                          },
                        },
                      }}
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {activeTab === "attendance" && (
        <div
          id="employee-dashboard"
          data-animate
          className={`transition-all duration-700 `}
        >
          <EmployeeDashboard />
        </div>
      )}
      {activeTab === "security" && (
        <div
          id="security-dashboard"
          data-animate
          className={`transition-all duration-700 `}
        >
          <SecurityUnauthorizedDashboard />
        </div>
      )}
      {activeTab === "headcount" && (
        <div
          id="headcount-dashboard"
          data-animate
          className={`transition-all duration-700 `}
        >
          <HeadcountDashboard />
        </div>
      )}
      {activeTab === "tampering" && (
        <div
          id="tampering-dashboard"
          data-animate
          className={`transition-all duration-700 `}
        >
          <CameraTamperingDashboard />
        </div>
      )}
      {activeTab === "branch-comparison" && (
        <div
          id="branch-comparison-dashboard"
          data-animate
          className={`transition-all duration-700 `}
        >
          <BranchComparison />
        </div>
      )}
    </div>
    // <div className="min-h-screen bg-gradient-to-br from-gray-50 via-blue-50 to-purple-50 p-4 md:p-6 lg:p-8">

    // </div>
  );
}
