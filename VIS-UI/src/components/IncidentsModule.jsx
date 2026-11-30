import React, { useContext, useEffect, useMemo, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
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
import { Search, Plus, XCircle, AlertCircle, CheckCircle } from "lucide-react";
import CommonTable from "./ui/custom-table";
import { ReportIncidentModal } from "./modals/ReportIncidentModal";
import { HTTP_METHODS, invokeApi } from "../utils/http-service";
import { HOSTNAME, REST_URLS } from "../utils/endpoints";
import { toast } from "./ui/toast";
import { incidentColumns } from "./helpers/incident-helper";
import { UserContext } from "../context";
import IncidentFilters from "./helpers/incident-filters";
import { useRealtime } from "../context/realtime-context";
import IncidentLocationChart from "./helper-components/IncidentLocationChart";
import IncidentLocationDrilldown from "./helper-components/IncidentLocationDrilldown";
import {
  fetchIncidentsForIncidentAggregation,
  fetchIncidentCameraLookup,
} from "./helpers/incident-aggregation";
import { useBranch, getCameraId } from "../context/branch-context";
import { BranchBadge } from "./BranchBadge";

export function IncidentsModule() {
  const [incidents, setIncidents] = useState({});
  const [incidentFilters, setIncidentFilters] = useState({
    page: 1,
    limit: 9,
    search: "",
    sortBy: "-createdAt",
    status: "",
    stage: "",
  });
  const [showReportModal, setShowReportModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editIncident, setEditIncident] = useState(null);
  const [statusCounts, setStatusCounts] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [mainFilters, setMainFilters] = useState({});
  const [allIncidents, setAllIncidents] = useState([]);
  const [aggLoading, setAggLoading] = useState(false);
  const [chartRange, setChartRange] = useState({
    type: "custom",
    days: null,
    from: moment().subtract(1, "days").format("YYYY-MM-DD"),
    to: moment().format("YYYY-MM-DD"),
  });
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [viewMode, setViewMode] = useState("table");
  const [drilldown, setDrilldown] = useState({ blockKey: null, floorKey: null });
  const [cameraLookup, setCameraLookup] = useState(null);

  const { user } = useContext(UserContext);
  const { branchCameraIds, selectedBranch, isReady, refetchAlerts } =
    useBranch();
  const branchParam = selectedBranch ? { branch: selectedBranch } : {};
  const {
    newIncidents,
    setScreenActive,
    clearNewIncidents,
    loadedIncidentIds,
  } = useRealtime();
  const navigate = useNavigate();

  const inSelectedBranch = (incident) =>
    branchCameraIds.has(getCameraId(incident?.relatedCamera));

  const branchScopedIncidents = useMemo(
    () => (incidents?.results || []).filter(inSelectedBranch),
    [incidents, branchCameraIds]
  );

  const branchScopedNewIncidents = useMemo(
    () => (newIncidents || []).filter(inSelectedBranch),
    [newIncidents, branchCameraIds]
  );

  const branchScopedAllIncidents = useMemo(
    () => (allIncidents || []).filter(inSelectedBranch),
    [allIncidents, branchCameraIds]
  );

  useEffect(() => {
    setScreenActive("incidents", true);

    return () => {
      setScreenActive("incidents", false);
    };
  }, []);

  // Handle new incidents in useEffect

  const handleNewEntriesProcessed = () => {
    if (
      Object.keys(mainFilters).length === 0 &&
      incidentFilters.page === 1 &&
      incidentFilters.search === ""
    ) {
      if (newIncidents.length > 0) {
        setIncidents((prev) => ({
          ...prev,
          results: [...branchScopedNewIncidents, ...(prev?.results || [])],
        }));
        clearNewIncidents();
        loadIncidents({ ...incidentFilters, page: 1 });
      }
    }
  };

  const loadIncidents = (filters = incidentFilters) => {
    // Until the branch is resolved, a request would be unscoped.
    if (!isReady) return;
    const params = Object.fromEntries(
      Object.entries({ ...filters, ...branchParam }).filter(
        ([, value]) => value !== "" && value !== null
      )
    );
    setIsLoading(true);
    invokeApi(
      HTTP_METHODS.GET,
      `${HOSTNAME}${REST_URLS.INCIDENT}`,
      null,
      params
    )
      .then((res) => {
        if (!res.message) {
          // Mark loaded incidents to prevent duplicates
          res.results?.forEach((incident) => {
            loadedIncidentIds.add(incident.id || incident._id);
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

  useEffect(() => {
    if (incidentFilters.search === "") {
      loadIncidents({ ...incidentFilters, ...mainFilters });
      return;
    }
    const handler = setTimeout(() => {
      if (incidentFilters?.search !== "") {
        loadIncidents({ ...incidentFilters, ...mainFilters });
      }
    }, 500);

    return () => {
      clearTimeout(handler);
    };
  }, [incidentFilters.search]);

  const handleReportIncident = (incidentData) => {
    invokeApi(
      HTTP_METHODS.POST,
      `${HOSTNAME}${REST_URLS.INCIDENT}`,
      incidentData
    )
      .then((res) => {
        if (res?.message) {
          toast.error(res.message);
        } else {
          toast.success("Incident reported successfully!");
          loadIncidents();
          refetchAlerts();
          setShowReportModal(false);
        }
      })
      .catch((err) => {
        console.error("Error reporting incident:", err);
      });
  };

  const handleEditIncident = (incidentData, id) => {
    invokeApi(
      HTTP_METHODS.PUT,
      `${HOSTNAME}${REST_URLS.INCIDENT}/${id}`,
      incidentData
    )
      .then(() => {
        loadIncidents();
        refetchAlerts();
        setShowEditModal(false);
        setEditIncident(null);
      })
      .catch((err) => {
        console.error("Error updating incident:", err);
      });
  };

  const handleDeleteIncident = (incidentId) => {
    invokeApi(
      HTTP_METHODS.DELETE,
      `${HOSTNAME}${REST_URLS.INCIDENT}/${incidentId}`
    )
      .then(() => {
        loadIncidents();
        refetchAlerts();
      })
      .catch((err) => {
        console.error("Error deleting incident:", err);
      });
  };

  const clickHandler = (incident, type) => {
    if (type === "DELETE") {
      handleDeleteIncident(incident.id);
    }
    if (type === "EDIT") {
      setEditIncident(incident);
      setShowEditModal(true);
    }
  };

  const getStats = () => {
    invokeApi(
      HTTP_METHODS.GET,
      `${HOSTNAME}${REST_URLS.INCIDENT_STATS}`,
      null,
      branchParam
    )
      .then((res) => {
        const counts = {
          open: 0,
          investigating: 0,
          resolved: 0,
          closed: 0,
        };
        res.forEach((item) => {
          switch (item.status.toUpperCase()) {
            case "OPEN":
            case "OPENED":
              counts.open = item.count;
              break;
            case "INVESTIGATING":
              counts.investigating = item.count;
              break;
            case "RESOLVED":
              counts.resolved = item.count;
              break;
            case "CLOSED":
              counts.closed = item.count;
              break;
            default:
              break;
          }
        });
        setStatusCounts(counts);
      })
      .catch((err) => console.error(err));
  };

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
    fetchIncidentCameraLookup()
      .then(setCameraLookup)
      .catch((err) => console.error("Error loading camera lookup:", err));
  }, []);

  const loadAggregationData = (range = chartRange, priority = priorityFilter) => {
    setAggLoading(true);
    const dateParams =
      range.type === "custom"
        ? { startDate: range.from, endDate: range.to }
        : {
            startDate: moment().subtract(range.days, "days").format("YYYY-MM-DD"),
            endDate: moment().format("YYYY-MM-DD"),
          };
          
    const severityParams = priority !== "all" ? { severity: priority } : {};
    fetchIncidentsForIncidentAggregation({
      ...dateParams,
      ...severityParams,
      ...mainFilters,
      ...branchParam,
    })
      .then((results) => setAllIncidents(results))
      .catch((err) => console.error("Error loading incidents for charts:", err))
      .finally(() => setAggLoading(false));
  };

  const handleBlockChartClick = (blockLabel, blockKey) => {
    setDrilldown({ blockKey, floorKey: null });
    setViewMode("drilldown");
  };

  useEffect(() => {
    if (!isReady) return;
    if (chartRange.type === "custom" && (!chartRange.from || !chartRange.to)) return;
    loadAggregationData(chartRange, priorityFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chartRange, priorityFilter, mainFilters, isReady, selectedBranch]);

  return (
    <div>
      <div>
        <h1 className="text-2xl text-gray-900 mb-2">
          Incident Management
          <BranchBadge />
        </h1>
        <p className="text-gray-600">
          Track, investigate, and resolve security incidents
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4 mt-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-red-100 rounded-lg">
                <XCircle className="h-4 w-4 text-red-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">Open</p>
                <p className="text-xl text-gray-900">{statusCounts.open}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-yellow-100 rounded-lg">
                <AlertCircle className="h-4 w-4 text-yellow-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">Investigating</p>
                <p className="text-xl text-gray-900">
                  {statusCounts.investigating}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-green-100 rounded-lg">
                <CheckCircle className="h-4 w-4 text-green-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">Resolved</p>
                <p className="text-xl text-gray-900">{statusCounts.resolved}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-gray-100 rounded-lg">
                <CheckCircle className="h-4 w-4 text-gray-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">Closed</p>
                <p className="text-xl text-gray-900">{statusCounts.closed}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Incidents by Block / by Type */}
      <div className="mb-4">
        <IncidentLocationChart
          incidents={branchScopedAllIncidents}
          isLoading={aggLoading}
          chartRange={chartRange}
          onRangeChange={setChartRange}
          onBlockClick={handleBlockChartClick}
          cameraLookup={cameraLookup}
          priority={priorityFilter}
          onPriorityChange={setPriorityFilter}
        />
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
            <div>
              <CardTitle>Incident Management</CardTitle>
              <CardDescription>
                Track, investigate, and resolve security incidents
              </CardDescription>
            </div>
            <div className="md:flex gap-2 items-center flex-wrap">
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
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  placeholder="Search incidents..."
                  value={incidentFilters.search}
                  onChange={(e) =>
                    handleIncidentFilterChange("search", e.target.value)
                  }
                  className="pl-10 w-64"
                />
              </div>
              <IncidentFilters
                loadData={loadIncidents}
                setMainFilters={setMainFilters}
                filter={incidentFilters}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {viewMode === "drilldown" ? (
            <IncidentLocationDrilldown
              key={`${drilldown.blockKey || ""}-${drilldown.floorKey || ""}`}
              incidents={branchScopedAllIncidents}
              initialBlockKey={drilldown.blockKey}
              initialFloorKey={drilldown.floorKey}
              cameraLookup={cameraLookup}
              onExit={() => setViewMode("table")}
            />
          ) : (
            <CommonTable
              columns={incidentColumns({ userRole: user, navigate })}
              data={branchScopedIncidents}
              pageCount={incidents?.totalPages || 1}
              onChange={(page) => handleIncidentFilterChange("page", page)}
              onClick={clickHandler}
              newEntries={
                Object.keys(mainFilters).length === 0 &&
                incidentFilters.page === 1 &&
                incidentFilters.search === ""
                  ? branchScopedNewIncidents
                  : []
              }
              onNewEntriesProcessed={handleNewEntriesProcessed}
              isLoading={isLoading}
            />
          )}
        </CardContent>
        <ReportIncidentModal
          isOpen={showReportModal}
          onClose={() => setShowReportModal(false)}
          onSubmit={handleReportIncident}
        />
      </Card>
    </div>
  );
}
