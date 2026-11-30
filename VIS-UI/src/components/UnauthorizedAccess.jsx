import React, { useContext, useEffect, useMemo, useState, useRef } from "react";
import moment from "moment";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { AlertCircle, Clock, Camera } from "lucide-react";
import { ReportIncidentModal } from "./modals/ReportIncidentModal";
import { HTTP_METHODS, invokeApi } from "../utils/http-service";
import { HOSTNAME, REST_URLS } from "../utils/endpoints";
import { toast } from "./ui/toast";
import { incidentColumns } from "./helpers/incident-helper";
import { UserContext } from "../context";
import IncidentFilters from "./helpers/incident-filters";
import { useRealtime } from "../context/realtime-context";
import { unauthColumns } from "./helpers/unauth-access";
import CommonTable from "./ui/custom-table";
import { EvidenceMediaModal } from "./modals/EvidenceVideosModal";
import UnauthFilters from "./helpers/unauth-filters";
import { fetchIncidentsForAggregation } from "./helpers/unauth-aggregation";
import UnauthLocationCharts from "./helper-components/UnauthLocationCharts";
import UnauthLocationDrilldown from "./helper-components/UnauthLocationDrilldown";
import { useBranch, getCameraId } from "../context/branch-context";
import { BranchBadge } from "./BranchBadge";

export function UnauthorizedAccess() {
  const [incidents, setIncidents] = useState({});
  const [incidentFilters, setIncidentFilters] = useState({
    page: 1,
    limit: 9,
    sortBy: "-createdAt",
  });
  const [statusCounts, setStatusCounts] = useState([]);
  const [issueStats, setIssueStats] = useState({
    total: 0,
    lastMonth: 0,
    topLocation: "",
    topLocationCount: 0,
    topCamera: "",
    topCameraCount: 0,
  });

  const [isLoading, setIsLoading] = useState(false);
  const [mainFilters, setMainFilters] = useState({});
  const [showEvidences, setShowEvidences] = useState({
    isOpen: false,
    data: {},
  });

  const [allIncidents, setAllIncidents] = useState([]);
  const [aggLoading, setAggLoading] = useState(false);
  const [chartRange, setChartRange] = useState({ type: "preset", days: 30, from: "", to: "" });
  const [viewMode, setViewMode] = useState("table");
  const [drilldown, setDrilldown] = useState({ blockKey: null, floorKey: null });
  const { user } = useContext(UserContext);
  const { branchCameraIds, selectedBranch, isReady } = useBranch();
  // Sent with every request so the server filters and paginates within the
  // selected branch (pages are full, totalPages is correct).
  const branchParam = selectedBranch ? { branch: selectedBranch } : {};
  const {
    newUnauthUsers,
    setScreenActive,
    clearUnauthUsersLogs,
    loadedunauthUsersIds,
    evidenceEvent,
    setEvidenceEvent,
  } = useRealtime();

  const inSelectedBranch = (record) =>
    branchCameraIds.has(getCameraId(record?.camera));

  const branchScopedIncidents = useMemo(
    () => (incidents?.results || []).filter(inSelectedBranch),
    [incidents, branchCameraIds]
  );

  const branchScopedNewUnauthUsers = useMemo(
    () => (newUnauthUsers || []).filter(inSelectedBranch),
    [newUnauthUsers, branchCameraIds]
  );

  const branchScopedAllIncidents = useMemo(
    () => (allIncidents || []).filter(inSelectedBranch),
    [allIncidents, branchCameraIds]
  );

  useEffect(() => {
    setScreenActive("unauth", true);

    return () => {
      setScreenActive("unauth", false);
    };
  }, []);

  // Handle new incidents in useEffect
  const handleNewEntriesProcessed = () => {
    if (Object.keys(mainFilters).length === 0 && incidentFilters.page === 1) {
      if (newUnauthUsers.length > 0) {
        setIncidents((prev) => ({
          ...prev,
          results: [...branchScopedNewUnauthUsers, ...(prev?.results || [])],
        }));
        clearUnauthUsersLogs();
        loadIncidents({ ...incidentFilters, page: 1 });
      }
    }
  };

  const loadIncidents = (filters = incidentFilters, isEvent = false) => {
    // Until the branch is resolved, a request would be unscoped.
    if (!isReady) return;
    const params = Object.fromEntries(
      Object.entries({ ...filters, ...branchParam }).filter(
        ([, value]) => value !== "" && value !== null
      )
    );
    if (!isEvent) {
      setIsLoading(true);
    }
    invokeApi(
      HTTP_METHODS.GET,
      `${HOSTNAME}${REST_URLS.UNAUTH_ACCESS}`,
      null,
      params
    )
      .then((res) => {
        if (!res.message) {
          // Mark loaded incidents to prevent duplicates
          res.results?.forEach((incident) => {
            loadedunauthUsersIds.add(incident.id || incident._id);
          });
          setIncidents(res);
          getStats();
        }
        setIsLoading(false);
      })
      .catch((err) => {
        console.error("Error fetching incidents:", err);
        setIsLoading(false);
      });
  };

  const handleIncidentFilterChange = (key, value) => {
    const updatedFilters = {
      ...incidentFilters,
      [key]: value,
      page: key === "search" ? 1 : value,
    };
    setIncidentFilters(updatedFilters);

    if (key !== "search") {
      loadIncidents({ ...updatedFilters, ...mainFilters });
    }
  };

  const clickHandler = (data, type) => {
    if (type === "EVIDENCES") {
      setShowEvidences({ isOpen: true, data: data });
    }
  };

  const getStats = () => {
    invokeApi(
      HTTP_METHODS.GET,
      `${HOSTNAME}${REST_URLS.UNAUTH_STATS}`,
      null,
      branchParam
    )
      .then((res) => {
        const data = res[0];

        setIssueStats({
          total: data?.totalIssueCount?.[0]?.count || 0,
          lastMonth: data?.lastMonthDaysIssueCount?.[0]?.count || 0,
          topLocation: data?.maxIssueLocation?.[0]?.location || "N/A",
          topLocationCount: data?.maxIssueLocation?.[0]?.count || 0,
          topCamera: data?.cameraWithMostIssue?.[0]?.camera || "N/A",
          topCameraCount: data?.cameraWithMostIssue?.[0]?.count || 0,
        });
      })
      .catch((err) => console.error("Error loading stats:", err));
  };

  const loadAggregationData = (range = chartRange) => {
    setAggLoading(true);
    const dateParams =
      range.type === "custom"
        ? { startDate: range.from, endDate: range.to }
        : {
            startDate: moment().subtract(range.days, "days").format("YYYY-MM-DD"),
            endDate: moment().format("YYYY-MM-DD"),
          };
    fetchIncidentsForAggregation({ ...dateParams, ...mainFilters, ...branchParam })
      .then((results) => setAllIncidents(results))
      .catch((err) => console.error("Error loading incidents for charts:", err))
      .finally(() => setAggLoading(false));
  };

  const handleBlockChartClick = (blockLabel, blockKey) => {
    setDrilldown({ blockKey, floorKey: null });
    setViewMode("drilldown");
  };

  const handleLocationFilterSelect = (block, floor) => {
    setDrilldown({ blockKey: block || null, floorKey: floor || null });
    setViewMode("drilldown");
  };

  useEffect(() => {
    if (!isReady) return;
    if (chartRange.type === "custom" && (!chartRange.from || !chartRange.to)) return;
    loadAggregationData(chartRange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chartRange, mainFilters, isReady, selectedBranch]);

  // Initial load, and a reload from page 1 whenever the sidebar branch
  // changes (the previous page number may not exist in the new branch).
  useEffect(() => {
    if (!isReady) return;
    const firstPage = { ...incidentFilters, page: 1 };
    setIncidentFilters(firstPage);
    loadIncidents({ ...firstPage, ...mainFilters });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, selectedBranch]);
  useEffect(() => {
    if (Object.keys(evidenceEvent).length === 0) return;
    loadIncidents({ ...incidentFilters }, true);
    if (
      showEvidences?.isOpen &&
      showEvidences?.data?.id === evidenceEvent?.id
    ) {
      setShowEvidences({
        isOpen: true,
        data: evidenceEvent,
        evidenceMedia:
          evidenceEvent?.evidenceVideos
            ?.map((ele) => ele?.startsWith("http") && ele)
            ?.filter((ele) => ele && ele) || [],
      });
    }
    setEvidenceEvent({});
  }, [evidenceEvent]);
  return (
    <div>
      <div>
        <h1 className="text-2xl text-gray-900 mb-2">
          Unauthorized Access
          <BranchBadge />
        </h1>
        <p className="text-gray-600">Track unauthorized access logs</p>
      </div>

      {/* Stats Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-6 mb-4">
        {/* Total Issues */}
        <Card>
          <CardContent className="p-4 flex items-center gap-4">
            <div className="p-3 bg-blue-100 text-blue-600 rounded-full">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Total Issues</p>
              <p className="text-xl  text-gray-900">{issueStats.total}</p>
            </div>
          </CardContent>
        </Card>

        {/* Last 30 Days */}
        <Card>
          <CardContent className="p-4 flex items-center gap-4">
            <div className="p-3 bg-yellow-100 text-yellow-600 rounded-full">
              <Clock className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Last 30 Days</p>
              <p className="text-xl  text-gray-900">{issueStats.lastMonth}</p>
            </div>
          </CardContent>
        </Card>

        {/* Most Affected Camera */}
        <Card>
          <CardContent className="p-4 flex items-center gap-4">
            <div className="p-3 bg-green-100 text-green-600 rounded-full">
              <Camera className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm text-gray-500">Top Camera</p>
              <p className="text-lg  text-gray-900">{issueStats.topCamera}</p>
              <p className="text-sm text-gray-500">
                {issueStats.topCameraCount} Issues
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Incidents by Block / by Type*/}
      <div className="mb-4">
        <UnauthLocationCharts
          incidents={branchScopedAllIncidents}
          isLoading={aggLoading}
          chartRange={chartRange}
          onRangeChange={setChartRange}
          onBlockClick={handleBlockChartClick}
        />
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
            <div>
              <CardTitle>Unauthorized Access</CardTitle>
              <CardDescription>
                Track and investigate unauthorized activities
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {viewMode === "table" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setDrilldown({ blockKey: null, floorKey: null });
                    setViewMode("drilldown");
                  }}
                >
                  Browse by location
                </Button>
              )}
              <UnauthFilters
                loadData={loadIncidents}
                setMainFilters={setMainFilters}
                filter={incidentFilters}
                onLocationSelect={handleLocationFilterSelect}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {viewMode === "drilldown" ? (
            <UnauthLocationDrilldown
              key={`${drilldown.blockKey || ""}-${drilldown.floorKey || ""}`}
              incidents={branchScopedAllIncidents}
              initialBlockKey={drilldown.blockKey}
              initialFloorKey={drilldown.floorKey}
              onClick={clickHandler}
              onExit={() => setViewMode("table")}
            />
          ) : (
            <CommonTable
              columns={unauthColumns({ userRole: user })}
              data={branchScopedIncidents}
              pageCount={incidents?.totalPages || 1}
              onChange={(page) => handleIncidentFilterChange("page", page)}
              onClick={clickHandler}
              newEntries={
                Object.keys(mainFilters).length === 0 &&
                incidentFilters.page === 1
                  ? branchScopedNewUnauthUsers
                  : []
              }
              onNewEntriesProcessed={handleNewEntriesProcessed}
              isLoading={isLoading}
            />
          )}
        </CardContent>

        <EvidenceMediaModal
          isOpen={showEvidences?.isOpen}
          onClose={() => setShowEvidences({ isOpen: false, data: {} })}
          evidenceMedia={
            showEvidences?.data?.evidenceVideos
              ?.map((ele) => ele?.startsWith("http") && ele)
              ?.filter((ele) => ele && ele) || []
          }
          data={showEvidences?.data}
        />
      </Card>
    </div>
  );
}
