import React, { useEffect, useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import {
  Users,
  Search,
  Download,
  FileText,
  UserCheck,
  UserX,
  Clock,
  BarChart3,
  MapPin,
} from "lucide-react";
import { GenerateReportModal } from "./modals/GenerateReportModal";
import { toast } from "./ui/toast";
import CustomTable from "./ui/custom-table";
import { HTTP_METHODS, invokeApi } from "../utils/http-service";
import { HOSTNAME, REST_URLS } from "../utils/endpoints";
import { attendanceColumns } from "./helpers/attendance-helper";
import { AttendanceHistoryModal } from "./modals/AttendanceHistoryModel";
import AttendanceLogs from "./helper-components/AttendanceLogs";
import EmployeeLocationTrail from "./helper-components/EmployeeLocationTrail";
// import { fetchTodaysTrackingStats } from "./helper-components/EmployeeLocationTrail";
import { mockAttendanceRecords, mockDepartmentSummary } from "../data/mockData";
import { useRealtime } from "../context/realtime-context";
import { BranchBadge } from "./BranchBadge";

export function AttendanceModule({ userRole }) {
  const { unseenCounts } = useRealtime();
  const [attendanceData, setAttendanceData] = useState({
    results: {},
  });
  const [departmentSummary, setDepartmentSummary] = useState([]);
  const [departmentSummaryFilters, setDepartmentSummaryFilters] = useState({
    shiftId: "all",
  });
  const [departmentList, setDepartmentList] = useState([]);
  const [shiftList, setShiftList] = useState([]);
  const [filters, setFilters] = useState({
    page: 1,
    limit: 10,
    department: "all",
    shiftId: "all",
    user: "all",
    sortBy: "-createdAt",
    date: new Date().toLocaleDateString("en-CA"),
  });
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [historyModel, setHistoryModel] = useState({ isOpen: false, data: {} });
  const [activeTab, setActiveTab] = useState("summary");
  const [isLoading, setIsLoading] = useState(false);
  const [attendanceStats, setAttendanceStats] = useState({
    totalEmployees: 0,
    totalPresent: 0,
    totalAbsent: 0,
    totalLate: 0,
    overallAttendanceRate: 0,
  });
  // const [todayTrackingStats, setTodayTrackingStats] = useState({
  //   employeesTrackedToday: 0,
  //   totalDetectionsToday: 0,
  //   topFootfallBlock: "—",
  // });

  const loadAttendance = (params = filters) => {
    const query = Object.fromEntries(
      Object.entries(params).filter(
        ([, value]) => value !== "" && value !== null && value !== "all"
      )
    );
    setIsLoading(true);
    invokeApi(
      HTTP_METHODS.GET,
      `${HOSTNAME}${REST_URLS.ATTENDANCE}`,
      null,
      query
    )
      .then((res) => {
        if (!res?.message) setAttendanceData(res);
        loadAttendanceStats();
        setIsLoading(false);
      })
      .catch((err) => console.error("Error fetching attendance:", err));
  };

  const loadDepartmentSummary = () => {
    const query = Object.fromEntries(
      Object.entries(departmentSummaryFilters).filter(
        ([, value]) => value !== "" && value !== null && value !== "all"
      )
    );
    invokeApi(
      HTTP_METHODS.POST,
      `${HOSTNAME}${REST_URLS.ATTENDANCE_DEPARTMENT_SUMMARY}`,
      null,
      query
    )
      .then((res) => {
        if (!res?.message) {
          setDepartmentSummary(res);
        } else {
          setDepartmentSummary([]);
        }
      })
      .catch((err) => console.error("Error fetching department summary:", err));
  };

  const loadDepartmentsList = () => {
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.DEPARTMENT}`, null, {
      limit: 100,
    })
      .then((res) => {
        if (!res?.message) {
          setDepartmentList(
            res?.results?.map((ele) => ({ label: ele.name, value: ele.id })) ||
              []
          );
        }
      })
      .catch((err) => console.error("Error fetching departments:", err));
  };

  const loadShiftList = () => {
    invokeApi(HTTP_METHODS.PUT, `${HOSTNAME}${REST_URLS.SHIFTS}`, null, {
      limit: 100,
    })
      .then((res) => {
        if (!res?.message) {
          const results = res?.results?.map((ele) => ({
            label: ele?.name,
            value: ele?.id || ele?._id,
          }));
          setShiftList(results || []);
        }
      })
      .catch((err) => console.error("Error fetching shifts:", err));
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

  // const loadTodayTrackingStats = () => {
  //   fetchTodaysTrackingStats()
  //     .then((stats) => setTodayTrackingStats(stats))
  //     .catch((err) =>
  //       console.error("Error fetching today's tracking stats:", err)
  //     );
  // };

  /** ---------------- USE EFFECTS ---------------- */
  useEffect(() => {
    if (activeTab === "summary") {
      loadAttendance(filters);
      loadAttendanceStats();
    }
  }, [activeTab]);
  useEffect(() => {
    loadDepartmentSummary();
  }, [departmentSummaryFilters, activeTab]);
  useEffect(() => {
    loadDepartmentsList();
    loadShiftList();
    // loadTodayTrackingStats();
  }, []);

  /** ---------------- HANDLERS ---------------- */
  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value, page: 1 }));
    loadAttendance({ ...filters, [key]: value, page: 1 });
  };

  const handleExportData = () => {
    const csvData = attendanceData?.results?.map((record) => ({
      "Employee ID": record.employeeId,
      "Employee Name": record.employeeName,
      Department: record.department,
      Date: record.date,
      "Check In": record.checkIn,
      "Check Out": record.checkOut,
      Duration: record.duration,
      Status: record.status,
      Location: record.location,
      "Camera ID": record.cameraId,
    }));
    toast.success("Attendance data exported successfully!");
    console.log("Exporting CSV data:", csvData);
  };

  const handleGenerateReport = (reportConfig) => {
    toast.success(
      `${reportConfig.format.toUpperCase()} report "${
        reportConfig.title || "Attendance Report"
      }" generated successfully!`
    );
    console.log("Generating report with config:", reportConfig);
  };

  const clickHandler = (data, type) => {
    if (type === "HISTORY") {
      setHistoryModel({ isOpen: true, data });
    }
  };

  const permittedTabs = [
    { id: "summary", label: "Summary" },
    { id: "logs", label: "Tracking Logs" },
  ];

  const unseenAttendanceCount = unseenCounts?.attendance || 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl text-gray-900 mb-2">
            People Tracking
            <BranchBadge />
          </h1>
          <p className="text-gray-600">
            Camera-based user tracking and analytics
          </p>
        </div>
      </div>

      {/* --- Overview Stats
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <Users className="h-4 w-4 text-blue-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">Total Employees</p>
              <p className="text-xl text-gray-900">
                {attendanceStats.totalEmployees}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2 bg-green-100 rounded-lg">
              <UserCheck className="h-4 w-4 text-green-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">Present </p>
              <p className="text-xl text-gray-900">
                {attendanceStats.totalPresent}
              </p>
              <p className="text-xs text-gray-500">
                {attendanceStats.overallAttendanceRate.toFixed(1)}% attendance
              </p>
            </div>
          </CardContent>
        </Card>

        NEW CARD: Employees Tracked Today
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2 bg-green-100 rounded-lg">
              <UserCheck className="h-4 w-4 text-green-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">Employees Tracked Today</p>
              <p className="text-xl text-gray-900">
                {todayTrackingStats.employeesTrackedToday}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2 bg-red-100 rounded-lg">
              <UserX className="h-4 w-4 text-red-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">Absent </p>
              <p className="text-xl text-gray-900">
                {attendanceStats.totalAbsent}
              </p>
            </div>
          </CardContent>
        </Card>

        NEW CARD: Total Detections Today
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2 bg-purple-100 rounded-lg">
              <BarChart3 className="h-4 w-4 text-purple-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">Total Detections Today</p>
              <p className="text-xl text-gray-900">
                {todayTrackingStats.totalDetectionsToday}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2 bg-yellow-100 rounded-lg">
              <Clock className="h-4 w-4 text-yellow-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">Late Arrivals</p>
              <p className="text-xl text-gray-900">
                {attendanceStats.totalLate}
              </p>
            </div>
          </CardContent>
        </Card>

        NEW CARD: Top Footfall Block
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2 bg-yellow-100 rounded-lg">
              <MapPin className="h-4 w-4 text-yellow-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">Top Footfall Block</p>
              <p className="text-xl text-gray-900">
                {todayTrackingStats.topFootfallBlock}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
      --- END Overview Stats --- */}

      {/* Employee Location Trail */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MapPin className="h-5 w-5" /> Employee Location Trail
          </CardTitle>
          <CardDescription>
            Drill down by Department, Employee, Block, Floor and Camera
          </CardDescription>
        </CardHeader>
        <EmployeeLocationTrail />
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Department Summary */}
        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5" /> Department Summary
                </CardTitle>
                <CardDescription>Tracking by department</CardDescription>
              </div>
              <Select
                value={departmentSummaryFilters.shiftId}
                onValueChange={(v) =>
                  setDepartmentSummaryFilters((prev) => ({
                    ...prev,
                    shiftId: v,
                  }))
                }
              >
                <SelectTrigger className="w-32">
                  <SelectValue placeholder="Shift" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Shifts</SelectItem>
                  {shiftList?.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {departmentSummary.map((dept) => (
                <div key={dept.department} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm">{dept.department}</span>
                    <span className="text-sm text-gray-500">
                      {dept?.attendanceRate?.toFixed(1)}%
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-gray-500">
                    <UserCheck className="h-3 w-3 text-green-500" />{" "}
                    {dept.present}
                    <UserX className="h-3 w-3 text-red-500" /> {dept.absent}
                    <Clock className="h-3 w-3 text-yellow-500" /> {dept.late}
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-1.5">
                    <div
                      className="bg-green-500 h-1.5 rounded-full"
                      style={{
                        width: `${dept?.attendanceRate}%`,
                        maxWidth: "100%",
                      }}
                    ></div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Attendance Records */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
                <div>
                  <CardTitle>
                    {activeTab === "summary"
                      ? "Daily Presence Summary"
                      : activeTab === "logs"
                      ? "Tracking Logs"
                      : "Attendance"}
                  </CardTitle>
                  <CardDescription>
                    {activeTab === "summary" &&
                      "People Overview by Department & Shift"}
                    {activeTab === "logs" &&
                      "Detailed raw logs of user check-in and check-out events"}
                  </CardDescription>
                </div>

                {/* Filters - hidden if logs tab is active */}
                {activeTab !== "logs" && (
                  <div className="flex flex-wrap gap-2">
                    <Input
                      type="date"
                      className="w-auto"
                      value={
                        filters.date
                          ? filters.date
                          : new Date().toLocaleDateString("en-CA")
                      }
                      max={new Date().toLocaleDateString("en-CA")}
                      onChange={(e) =>
                        handleFilterChange(
                          "date",
                          e.target.value ||
                            new Date().toLocaleDateString("en-CA")
                        )
                      }
                    />

                    {/* Department Filter */}

                    <Select
                      value={filters.department}
                      onValueChange={(v) => handleFilterChange("department", v)}
                    >
                      <SelectTrigger className="w-32">
                        <SelectValue placeholder="Department" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Depts</SelectItem>
                        {departmentList?.map((dept) => (
                          <SelectItem key={dept.value} value={dept.value}>
                            {dept.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    {/* Shift Filter */}
                    <Select
                      value={filters.shiftId}
                      onValueChange={(v) => handleFilterChange("shiftId", v)}
                    >
                      <SelectTrigger className="w-32">
                        <SelectValue placeholder="Shift" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Shifts</SelectItem>
                        {shiftList?.map((s) => (
                          <SelectItem key={s.value} value={s.value}>
                            {s.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>

              {/* Tabs */}
              <div className="flex gap-1 p-1 bg-gray-100 rounded-lg w-fit mt-4">
                {permittedTabs.map((tab) => (
                  <Button
                    key={tab.id}
                    variant={activeTab === tab.id ? "default" : "ghost"}
                    size="sm"
                    onClick={() => setActiveTab(tab.id)}
                    className="flex items-center gap-2 relative"
                  >
                    {tab.label}
                    {tab.id === "logs" && unseenAttendanceCount > 0 && (
                      <span
                        className="flex items-center justify-center min-w-[26px] min-h-[26px]  text-sm font-semibold text-white bg-red-500 rounded-full"
                        style={{ minHeight: "20px", minWidth: "20px" }}
                      >
                        {unseenAttendanceCount > 99
                          ? "99+"
                          : unseenAttendanceCount}
                      </span>
                    )}
                  </Button>
                ))}
              </div>
            </CardHeader>

            {activeTab === "summary" && (
              <CardContent>
                <CustomTable
                  columns={attendanceColumns()}
                  data={attendanceData?.results || []}
                  pageCount={attendanceData?.totalPages || 1}
                  onChange={(page) => {
                    handleFilterChange("page", page);
                    loadAttendance({ ...filters, page: page });
                  }}
                  onClick={clickHandler}
                  isLoading={isLoading}
                />
              </CardContent>
            )}
            {activeTab === "logs" && <AttendanceLogs activeTab={activeTab} />}
          </Card>
        </div>
      </div>

      {/* Modals */}
      <GenerateReportModal
        isOpen={showGenerateModal}
        onClose={() => setShowGenerateModal(false)}
        onGenerate={handleGenerateReport}
        reportType="attendance"
      />
      <AttendanceHistoryModal
        isOpen={historyModel?.isOpen}
        onClose={() => setHistoryModel({ isOpen: false, data: {} })}
        attendanceRecord={historyModel.data}
      />
    </div>
  );
}
