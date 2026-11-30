import React, { useState, useEffect, useMemo, useContext } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./ui/card";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import {
  FileText,
  Download,
  BarChart3,
  TrendingUp,
  Users,
  Shield,
  Clock,
} from "lucide-react";
import { GenerateReportModal } from "./modals/GenerateReportModal";
import { toast } from "./ui/toast";
import moment from "moment";
import { HTTP_METHODS, invokeApi } from "../utils/http-service";
import { HOSTNAME, REST_URLS } from "../utils/endpoints";
import SiAutocomplete from "../core/si-autocomplete";
import { UserContext } from "../context";
import { useBranch, getCameraId } from "../context/branch-context";
import { BranchBadge } from "./BranchBadge";

export function ReportsModule({ userRole }) {
  const [selectedReport, setSelectedReport] = useState("attendance");
  const { user } = useContext(UserContext);
  const { cameras: allCameraList, branchCameraIds, selectedBranch } =
    useBranch();
  const [attendanceReportType, setAttendanceReportType] =
    useState("employeetracking");
  const [incidentReportType, setIncidentReportType] = useState(
    "incidentMasterReport"
  );
  const [timeRange, setTimeRange] = useState("last-30-days");
  const [showCustomReportModal, setShowCustomReportModal] = useState(false);
  const [customReportType, setCustomReportType] = useState("custom");
  const [customRange, setCustomRange] = useState({ start: "", end: "" });
  // ✅ Camera-related states
  const [selectedCameras, setSelectedCameras] = useState([]);
  const [selectedCameraSet, setSelectedCameraSet] = useState(null);
  const [cameraList, setCameraList] = useState([]);
  const [cameraSetList, setCameraSetList] = useState([]);
  const [cameraSearch, setCameraSearch] = useState("");

  // ✅ Memoized filtered list for performance (especially with 900+ items)
  const filteredCameraList = useMemo(() => {
    if (!cameraSearch) return cameraList;
    const lower = cameraSearch.toLowerCase();
    return cameraList.filter((cam) => cam.label?.toLowerCase().includes(lower));
  }, [cameraList, cameraSearch]);

  const reportTemplates = [
    {
      id: "attendance-summary",
      name: "People Tracking Report",
      description: "Users attendance rates and trends",
      type: "attendance",
      frequency: "daily",
      icon: Users,
    },
    {
      id: "incident-summary",
      name: "Incident Summary",
      description: "Incidents rates and trends",
      type: "incident",
      frequency: "daily",
      icon: Users,
    },
  ];

  const quickStats = [
    {
      label: "Total Reports Generated",
      value: "1,247",
      change: "+12%",
      icon: FileText,
    },
    {
      label: "Avg. Response Time",
      value: "2.3 hrs",
      change: "-8%",
      icon: Clock,
    },
    {
      label: "Compliance Score",
      value: "94.2%",
      change: "+1.8%",
      icon: Shield,
    },
    { label: "System Uptime", value: "99.8%", change: "0%", icon: TrendingUp },
  ];

  const handleGenerateTemplate = (templateId) => {
    const template = reportTemplates.find((t) => t.id === templateId);
    if (template) {
      toast.success(`${template.name} has been generated successfully!`);
      console.log("Generating template report:", template);
    }
  };

  const handleDownloadTemplate = (templateId) => {
    const template = reportTemplates.find((t) => t.id === templateId);

    if (template.id === "attendance-summary") {
      invokeApi(
        HTTP_METHODS.POST,
        `${HOSTNAME}${REST_URLS.USER_WISE_DOWNLOAD_ATTENDANCE_REPORT}`,
        null,
        null,
        "blob"
      )
        .then((res) => {
          if (!res.message) {
            const url = window.URL.createObjectURL(res);
            const link = document.createElement("a");
            link.href = url;
            link.setAttribute("download", `Attendance Master.xlsx`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            toast.success(`${template.name} has been downloaded successfully!`);
          }
        })
        .catch((err) => console.error(err, "here"));
    }
    if (template.id === "incident-summary") {
      const start = new Date();
      start.setHours(0, 0, 0, 0);

      const end = new Date();
      end.setHours(23, 59, 59, 999);
      invokeApi(
        HTTP_METHODS.GET,
        `${HOSTNAME}${REST_URLS.INCIDENT_REPORT}`,
        null,
        {
          startDate: start.toISOString(),
          endDate: end.toISOString(),
        },
        "blob"
      )
        .then((res) => {
          if (!res.message) {
            const url = window.URL.createObjectURL(res);
            const link = document.createElement("a");
            link.href = url;
            link.setAttribute("download", `Incident Master.xlsx`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            toast.success(`${template.name} has been downloaded successfully!`);
          }
        })
        .catch((err) => console.error(err, "here"));
    }
  };

  const handleQuickGenerate = () => {
    const { startDate, endDate } = getDateRange();

    if (timeRange === "custom" && (!startDate || !endDate)) {
      toast.error("Please select a valid custom date range");
      return;
    }

    const reportConfig = {
      dateRange: { startDate, endDate },
    };
    if (
      selectedReport === "attendance" &&
      attendanceReportType === "department"
    ) {
      invokeApi(
        HTTP_METHODS.POST,
        `${HOSTNAME}${REST_URLS.ATTENDANCE_DEPARTMENT_SUMMARY}`,
        reportConfig,
        { download: true },
        "blob"
      )
        .then((res) => {
          const url = window.URL.createObjectURL(res);
          const link = document.createElement("a");
          link.href = url;
          link.setAttribute("download", `Attendance Master.xlsx`);
          document.body.appendChild(link);
          link.click();
          link.remove();
          toast.success("Report generated successfully");
        })
        .catch((err) => console.error(err, "here"));
    }
    if (
      selectedReport === "attendance" &&
      attendanceReportType === "userWise"
    ) {
      invokeApi(
        HTTP_METHODS.POST,
        `${HOSTNAME}${REST_URLS.USER_WISE_DOWNLOAD_ATTENDANCE_REPORT}`,
        reportConfig,
        null,
        "blob"
      )
        .then((res) => {
          const url = window.URL.createObjectURL(res);
          const link = document.createElement("a");
          link.href = url;
          link.setAttribute("download", `Attendance Master.xlsx`);
          document.body.appendChild(link);
          link.click();
          link.remove();
          toast.success("Report generated successfully");
        })
        .catch((err) => console.error(err, "here"));
    }
    if (
      selectedReport === "attendance" &&
      attendanceReportType === "userSummary"
    ) {
      invokeApi(
        HTTP_METHODS.POST,
        `${HOSTNAME}${REST_URLS.USER_WISE_DOWNLOAD_ATTENDANCE_SUMMARY}`,
        reportConfig,
        null,
        "blob"
      )
        .then((res) => {
          const url = window.URL.createObjectURL(res);
          const link = document.createElement("a");
          link.href = url;
          link.setAttribute("download", `Users Attendance Master.xlsx`);
          document.body.appendChild(link);
          link.click();
          link.remove();
          toast.success("Report generated successfully");
        })
        .catch((err) => console.error(err, "here"));
    }
    if (
      selectedReport === "attendance" &&
      attendanceReportType === "cameraWise"
    ) {
      if (selectedCameras.length === 0) {
        toast.error("Please select at least one camera");
        return;
      } else {
        invokeApi(
          HTTP_METHODS.POST,
          `${HOSTNAME}${REST_URLS.CAMERA_WISE_ATTENDANCE_REPORT}`,
          {
            cameraId: selectedCameras?.map((camera) => camera.value),
            ...reportConfig,
          },
          null,
          "blob"
        )
          .then((res) => {
            const url = window.URL.createObjectURL(res);
            const link = document.createElement("a");
            link.href = url;
            link.setAttribute("download", `CameraWise_Attendance_Report.xlsx`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            toast.success("Camera Wise Report generated successfully");
          })
          .catch(console.error);
      }
    }

    if (
      selectedReport === "attendance" &&
      attendanceReportType === "cameraSetWise"
    ) {
      if (!selectedCameraSet) {
        toast.error("Please select a camera set");
        return;
      } else {
        invokeApi(
          HTTP_METHODS.POST,
          `${HOSTNAME}${REST_URLS.CAMERA_SET_WISE_ATTENDANCE_REPORT}/${selectedCameraSet?.value}`,
          reportConfig,
          null,
          "blob"
        )
          .then((res) => {
            const url = window.URL.createObjectURL(res);
            const link = document.createElement("a");
            link.href = url;
            link.setAttribute(
              "download",
              `CameraSetWise_Attendance_Report.xlsx`
            );
            document.body.appendChild(link);
            link.click();
            link.remove();
            toast.success("Camera Set Wise Report generated successfully");
          })
          .catch(console.error);
      }
    }
    if (
      selectedReport === "attendance" &&
      attendanceReportType === "employeetracking"
    ) {
      invokeApi(
        HTTP_METHODS.POST,
        `${HOSTNAME}${REST_URLS.EMPLOYEE_TRACKING}`,
        reportConfig,
        null,
        "blob"
      )
        .then((res) => {
          const url = window.URL.createObjectURL(res);
          const link = document.createElement("a");
          link.href = url;
          link.setAttribute("download", `People Tracking Report.xlsx`);
          document.body.appendChild(link);
          link.click();
          link.remove();
          toast.success("Report generated successfully");
        })
        .catch((err) => console.error(err, "here"));
    }
    // <SelectItem value="wasteAudit">Waste Audit</SelectItem>
    if (
      selectedReport === "incidents" &&
      incidentReportType === "cameringTampering"
    ) {
      invokeApi(
        HTTP_METHODS.POST,
        `${HOSTNAME}${REST_URLS.CAMERA_TEMPERING_REPORT}`,
        reportConfig,
        null,
        "blob"
      )
        .then((res) => {
          const url = window.URL.createObjectURL(res);
          const link = document.createElement("a");
          link.href = url;
          link.setAttribute("download", `Camera Tampering Report.xlsx`);
          document.body.appendChild(link);
          link.click();
          link.remove();
          toast.success("Report generated successfully");
        })
        .catch((err) => console.error(err, "here"));
    }

    if (
      selectedReport === "attendance" &&
      attendanceReportType === "headcountMonitoring"
    ) {
      invokeApi(
        HTTP_METHODS.POST,
        `${HOSTNAME}${REST_URLS.HEAD_COUNT_REPORT}`,
        reportConfig,
        null,
        "blob"
      )
        .then((res) => {
          const url = window.URL.createObjectURL(res);
          const link = document.createElement("a");
          link.href = url;
          link.setAttribute("download", `Headcount Monitoring Report.xlsx`);
          document.body.appendChild(link);
          link.click();
          link.remove();
          toast.success("Report generated successfully");
        })
        .catch((err) => console.error(err, "here"));
    }

    if (
      selectedReport === "attendance" &&
      attendanceReportType === "accident"
    ) {
      const link = document.createElement("a");
      link.href =
        "https://vis-ai-evidences.s3.ap-south-1.amazonaws.com/2025/10/18/5a1a37c8-f21f-4592-b25e-139b2743d25a.xlsx";
      link.setAttribute("download", `Accident.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success("Generated successfully");
    }

    if (selectedReport === "incidents" && incidentReportType === "geoFencing") {
      invokeApi(
        HTTP_METHODS.GET,
        `${HOSTNAME}${REST_URLS.GEO_FENCING_REPORT}`,
        null,
        { download: true, startDate, endDate },
        "blob"
      )
        .then((res) => {
          const url = window.URL.createObjectURL(res);
          const link = document.createElement("a");
          link.href = url;
          link.setAttribute("download", `Geo Fencing Master.xlsx`);
          document.body.appendChild(link);
          link.click();
          link.remove();
          toast.success("Report generated successfully");
        })
        .catch((err) => console.error(err, "here"));
    }

    if (selectedReport === "incidents" && incidentReportType === "smoke&Fire") {
      invokeApi(
        HTTP_METHODS.POST,
        `${HOSTNAME}${REST_URLS.SMOKE_FIRE_REPORT}`,
        reportConfig,
        null,
        "blob"
      )
        .then((res) => {
          const url = window.URL.createObjectURL(res);
          const link = document.createElement("a");
          link.href = url;
          link.setAttribute("download", `Smoke and Fire Report.xlsx`);
          document.body.appendChild(link);
          link.click();
          link.remove();
          toast.success("Report generated successfully");
        })
        .catch((err) => console.error(err, "here"));
    }

    if (
      selectedReport === "attendance" &&
      attendanceReportType === "sanitaising"
    ) {
      const link = document.createElement("a");
      link.href =
        "https://vis-ai-evidences.s3.ap-south-1.amazonaws.com/2025/10/18/674cfe8c-dc19-4639-b38b-671338f9abc9.xlsx";
      link.setAttribute("download", `Sanitaising.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success("Generated successfully");
    }

    if (
      selectedReport === "attendance" &&
      attendanceReportType === "wasteAudit"
    ) {
      const link = document.createElement("a");
      link.href =
        "https://vis-ai-evidences.s3.ap-south-1.amazonaws.com/2025/10/18/9ae517aa-2d0c-47d3-9e8c-d0360b9996ae.xlsx";
      link.setAttribute("download", `Waste Audit.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success("Generated successfully");
    }

    if (
      selectedReport === "incidents" &&
      incidentReportType === "incidentMasterReport"
    ) {
      invokeApi(
        HTTP_METHODS.GET,
        `${HOSTNAME}${REST_URLS.INCIDENT_REPORT}`,
        null,
        { startDate, endDate },
        "blob"
      )
        .then((res) => {
          const url = window.URL.createObjectURL(res);
          const link = document.createElement("a");
          link.href = url;
          link.setAttribute("download", `Incident Master.xlsx`);
          document.body.appendChild(link);
          link.click();
          link.remove();
          toast.success("Report generated successfully");
        })
        .catch((err) => console.error(err, "here"));
    }
  };

  const handleCreateCustomReport = (reportConfig) => {
    toast.success(
      `Custom report "${
        reportConfig.title || "Custom Report"
      }" has been created successfully!`
    );
    console.log("Creating custom report with config:", reportConfig);
  };

  const availableReports = reportTemplates.filter((template) => {
    if (userRole === "hr")
      return template.type === "attendance" || template.type === "compliance";
    if (userRole === "it") return template.type === "system";
    if (userRole === "executive") return true;
    return template.type !== "system";
  });
  const getDateRange = () => {
    let startDate, endDate;
    endDate = moment().endOf("day");

    switch (timeRange) {
      case "last-7-days":
        startDate = moment().subtract(6, "days").startOf("day");
        break;
      case "last-30-days":
        startDate = moment().subtract(29, "days").startOf("day");
        break;
      case "last-90-days":
        startDate = moment().subtract(89, "days").startOf("day");
        break;
      case "custom":
        if (customRange.start && customRange.end) {
          startDate = moment(customRange.start).startOf("day");
          endDate = moment(customRange.end).endOf("day");
        }
        break;
      default:
        startDate = moment().startOf("day");
        break;
    }

    return {
      startDate: startDate?.toISOString(),
      endDate: endDate?.toISOString(),
    };
  };

  // ✅ Fetch camera list and sets efficiently
  useEffect(() => {
    if (attendanceReportType === "cameraWise") {
      setCameraList(
        allCameraList
          .filter((cam) => branchCameraIds.has(getCameraId(cam)))
          .map((cam) => ({
            label: cam.name || cam.cameraName || "Unnamed Camera",
            value: cam.id || cam._id,
          }))
      );
    }

    if (attendanceReportType === "cameraSetWise") {
      invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.CAMERA_SET}`, null, {
        limit: 100,
      })
        .then((res) => {
          if (res && !res.message)
            setCameraSetList(
              res.results?.map((set) => ({
                label: set.name || "Unnamed Set",
                value: set.id || set._id,
              })) || []
            );
        })
        .catch(console.error);
    }
  }, [attendanceReportType, allCameraList, branchCameraIds]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl text-gray-900 mb-2">
            Reports & Analytics
            <BranchBadge />
          </h1>
          <p className="text-gray-600">
            Generate and schedule comprehensive security reports
          </p>
        </div>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {quickStats.map((stat, index) => {
          const Icon = stat.icon;
          return (
            <Card key={index}>
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-blue-100 rounded-lg">
                    <Icon className="h-4 w-4 text-blue-600" />
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">{stat.label}</p>
                    <p className="text-xl text-gray-900">{stat.value}</p>
                    <p className="text-xs text-gray-500">
                      {stat.change} this month
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left side: Reports list */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Available Reports</CardTitle>
              <CardDescription>Pre-configured templates</CardDescription>
            </CardHeader>
            <CardContent>
              {reportTemplates.map((template) => {
                const Icon = template.icon;
                return (
                  <div
                    key={template.id}
                    className="flex items-center justify-between p-4 border border-gray-200 rounded-lg mb-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-gray-100 rounded-lg">
                        <Icon className="h-4 w-4 text-gray-600" />
                      </div>
                      <div>
                        <h4 className="text-sm">{template.name}</h4>
                        <p className="text-xs text-gray-500">
                          {template.description}
                        </p>
                        <Badge variant="outline" className="text-xs mt-1">
                          {template.frequency}
                        </Badge>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleDownloadTemplate(template.id)}
                    >
                      <Download className="h-3 w-3" />
                    </Button>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>

        {/* Right side: Quick Report */}
        <Card>
          <CardHeader>
            <CardTitle>Quick Report</CardTitle>
            <CardDescription>Generate reports quickly</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm">Report Type</label>
              <Select value={selectedReport} onValueChange={setSelectedReport}>
                <SelectTrigger>
                  <SelectValue placeholder="Select Report" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="attendance">People Tracking</SelectItem>
                  <SelectItem value="incidents">Incidents</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {selectedReport === "attendance" && (
              <div>
                <label className="text-sm">People Tracking Report Type</label>
                <Select
                  value={attendanceReportType}
                  onValueChange={setAttendanceReportType}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent>
                    {/* <SelectItem value="department">
                      Department wise report
                    </SelectItem> */}

                    <>
                      <SelectItem value="employeetracking">
                        People Tracking Report
                      </SelectItem>

                      <SelectItem value="headcountMonitoring">
                        Headcount Monitoring Report
                      </SelectItem>
                      {/* <SelectItem value="accident">Accident Report</SelectItem> */}

                      {/* <SelectItem value="sanitaising">
                        Sanitaising Report
                      </SelectItem> */}
                      {/* <SelectItem value="wasteAudit">
                        Waste Audit Report
                      </SelectItem> */}
                    </>

                    <SelectItem value="userSummary">
                      User Wise Summary Report
                    </SelectItem>
                    <SelectItem value="userWise">
                      User Wise Attendance Tracking
                    </SelectItem>
                    <SelectItem value="cameraWise">
                      Camera Wise Report
                    </SelectItem>
                    <SelectItem value="cameraSetWise">
                      Camera Set Wise Report
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
            {selectedReport === "incidents" && (
              <div>
                <label className="text-sm">Incidents Report Type</label>
                <Select
                  value={incidentReportType}
                  onValueChange={setIncidentReportType}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent>
                    {/* <SelectItem value="department">
                      Department wise report
                    </SelectItem> */}

                    <>
                      <SelectItem value="incidentMasterReport">
                        Incident Master Report
                      </SelectItem>
                      <SelectItem value="cameringTampering">
                        Camering Tampering Report
                      </SelectItem>

                      <SelectItem value="geoFencing">
                        Geo Fencing Report
                      </SelectItem>
                      <SelectItem value="smoke&Fire">
                        Smoke & Fire Report
                      </SelectItem>
                    </>
                  </SelectContent>
                </Select>
              </div>
            )}

            {selectedReport === "attendance" &&
              attendanceReportType === "cameraWise" && (
                <div>
                  <label className="text-sm" style={{ fontWeight: 400 }}>
                    Select Cameras
                  </label>
                  <SiAutocomplete
                    // label="Select Cameras"
                    multiple
                    value={selectedCameras}
                    onChange={(newValue) => setSelectedCameras(newValue || [])}
                    options={filteredCameraList}
                    placeholder="Search and select cameras"
                    onInputChange={(val) => setCameraSearch(val)}
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Showing cameras in branch{" "}
                    <span className="font-medium">{selectedBranch}</span>
                  </p>
                </div>
              )}

            {selectedReport === "attendance" &&
              attendanceReportType === "cameraSetWise" && (
                <div>
                  <label className="text-sm" style={{ fontWeight: 400 }}>
                    Select Camera Set
                  </label>
                  <SiAutocomplete
                    // label="Select Camera Set"
                    value={selectedCameraSet}
                    onChange={(newValue) => setSelectedCameraSet(newValue)}
                    options={cameraSetList}
                    placeholder="Select a camera set"
                  />
                </div>
              )}

            <div>
              <label className="text-sm">Time Range</label>
              <Select value={timeRange} onValueChange={setTimeRange}>
                <SelectTrigger>
                  <SelectValue placeholder="Select range" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="last-7-days">Last 7 Days</SelectItem>
                  <SelectItem value="last-30-days">Last 30 Days</SelectItem>
                  <SelectItem value="last-90-days">Last 90 Days</SelectItem>
                  <SelectItem value="custom">Custom Range</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {timeRange === "custom" && (
              <div className="flex gap-2">
                <div className="flex flex-col w-full">
                  <label className="text-xs text-gray-600">Start Date</label>
                  <input
                    type="date"
                    className="border rounded p-2 text-sm"
                    value={customRange.start}
                    onChange={(e) =>
                      setCustomRange({ ...customRange, start: e.target.value })
                    }
                  />
                </div>
                <div className="flex flex-col w-full">
                  <label className="text-xs text-gray-600">End Date</label>
                  <input
                    type="date"
                    className="border rounded p-2 text-sm"
                    value={customRange.end}
                    onChange={(e) =>
                      setCustomRange({ ...customRange, end: e.target.value })
                    }
                  />
                </div>
              </div>
            )}

            <div className="space-y-4">
              <Button className="w-full" onClick={handleQuickGenerate}>
                <BarChart3 className="h-4 w-4 mr-2" />
                Generate Report
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Custom Report Modal */}
      <GenerateReportModal
        isOpen={showCustomReportModal}
        onClose={() => setShowCustomReportModal(false)}
        onGenerate={handleCreateCustomReport}
        reportType={customReportType}
      />
    </div>
  );
}
