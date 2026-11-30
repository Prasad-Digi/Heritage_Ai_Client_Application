import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useContext,
} from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./ui/card";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Input } from "./ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import {
  CheckCircle,
  WifiOff,
  Settings,
  AlertCircle,
  Plus,
  Search,
  Building2,
  Download,
  ChevronRight,
} from "lucide-react";
import { toast } from "./ui/toast";
import {
  APP_SECTIONS,
  getStatusColor,
  getStatusIcon,
  hasPermission,
  PAGE_LIMIT,
  USER_PERMISSIONS,
} from "../utils/statusUtils";
import { HTTP_METHODS, invokeApi } from "../utils/http-service";
import { HOSTNAME, REST_URLS } from "../utils/endpoints";
import { AddCameraModal } from "./modals/AddCameraModal";
import { EditCameraModal } from "./modals/EditCameraModal";
import CommonTable from "./ui/custom-table";
import { cameraHeaders } from "./helpers/camera-helper";
import { UserContext } from "../context";
import { matchesCameraFilters, getCameraBranchLabel, groupCamerasByBranch, groupCamerasByBlock, groupCamerasByFloor } from "./helpers/camera-block-helper";
import { exportCamerasToExcel } from "./helpers/camera-export-helper";
import { CameraBranchList } from "./helper-components/CameraBranchList";
import { CameraBlockList } from "./helper-components/CameraBlockList";
import { CameraBlockDetail } from "./helper-components/CameraBlockDetail";
import { useBranch, getCameraId } from "../context/branch-context";
import { useLocation, useNavigate } from "react-router-dom";

export function CamerasModule({ userRole }) {
  const location = useLocation();
  const navigate = useNavigate();
  const drillBranch = location.state?.drillBranch;
  const [cameras, setCameras] = useState({});
  const [filters, setFilters] = useState({
    page: 1,
    limit: PAGE_LIMIT,
    sortBy: "-createdAt",
    search: "",
    status: "all",
    site: "all",
  });
  const { user } = useContext(UserContext);
  const { cameras: allCameraList, isLoading: isBranchLoading, refetchCameras } =
    useBranch();
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editCamera, setEditCamera] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [view, setView] = useState("all"); // 'all' | 'branchList' | 'blockList' | 'blockDetail'
  const [selectedViewBranch, setSelectedViewBranch] = useState(null);
  const [selectedBlock, setSelectedBlock] = useState(null);
  const [selectedFloor, setSelectedFloor] = useState(null);

  /** Load Data from API */
  const loaddata = (filter = filters) => {
    // Remove unwanted values: "all", null, ""
    const params = Object.fromEntries(
      Object.entries(filter).filter(
        ([, value]) => value !== "all" && value !== null && value !== ""
      )
    );
    setIsLoading(true);
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.CAMERA}`, null, params)
      .then((res) => {
        if (!res.message) {
          setCameras(res);
        }
        setIsLoading(false);
      })
      .catch((err) => {
        console.error("Error fetching cameras:", err);
      });
  };

  const refreshCameras = () => {
    loaddata();
    refetchCameras();
  };

  /** Add Camera */
  const handleAddCamera = (cameraData) => {
    invokeApi(HTTP_METHODS.POST, `${HOSTNAME}${REST_URLS.CAMERA}`, cameraData)
      .then((res) => {
        if (res.message) {
          toast.error(res.message);
        } else {
          toast.success(
            `Camera "${cameraData.name}" has been added successfully!`
          );
          refreshCameras();
        }
        setShowAddModal(false);
      })
      .catch(() => {
        toast.error("Failed to add camera. Please try again.");
      });
  };

  /** Edit Camera */
  const handleEditCamera = (cameraData) => {
    invokeApi(
      HTTP_METHODS.PUT,
      `${HOSTNAME}${REST_URLS.CAMERA}/${cameraData.id}`,
      cameraData
    ).then((res) => {
      if (res.message) {
        toast.error(res.message);
      } else {
        toast.success(
          `Camera "${cameraData.name}" has been updated successfully!`
        );
        refreshCameras();
      }
      setShowEditModal(false);
      setEditCamera(null);
    })
      .catch(() => {
        toast.error("Failed to update camera. Please try again.");
      });
  };

  /** Delete Camera */
  const handleDeleteCamera = (cameraId) => {
    invokeApi(
      HTTP_METHODS.DELETE,
      `${HOSTNAME}${REST_URLS.CAMERA}/${cameraId}`
    ).then((res) => {
      if (res.message) {
        toast.success(res.message);
      } else {
        toast.success(`Camera deleted successfully!`);
      }
      refreshCameras();
    });
  };

  /** Table Actions */
  const ClickHandler = (camera, action) => {
    const cameraWithId = { ...camera, id: getCameraId(camera) };
    if (action === "EDIT") {
      setEditCamera(cameraWithId);
      setShowEditModal(true);
    }
    if (action === "DELETE") {
      handleDeleteCamera(cameraWithId.id);
    }
  };

  /** Handle filter changes */
  const handleFilterChange = (key, value) => {
    const updatedFilters = {
      ...filters,
      [key]: value,
      page: key === "search" ? 1 : key === "page" ? value : filters.page,
    };
    setFilters(updatedFilters);
    if (view === "all" && key !== "search") {
      // For non-search filters, fetch immediately
      loaddata({ ...updatedFilters });
    }
  };

  const handleOpenBranchView = () => {
    setView("branchList");
    setSelectedViewBranch(null);
    setSelectedBlock(null);
    setSelectedFloor(null);
  };

  const handleBackToAll = () => {
    setView("all");
    setSelectedViewBranch(null);
    setSelectedBlock(null);
    setSelectedFloor(null);
  };

  const handleSelectBranch = (branch) => {
    setSelectedViewBranch(branch);
    setSelectedBlock(null);
    setSelectedFloor(null);
    setView("blockList");
  };

  const handleSelectBlock = (block) => {
    setSelectedBlock(block);
    setSelectedFloor(null);
    setView("blockDetail");
  };

  const handleSelectFloor = (floor) => {
    setSelectedFloor(floor);
  };
  /** Run initial load */
  useEffect(() => {
    loaddata();
  }, []);

  const statsData = useMemo(() => {
    return {
      online: allCameraList.filter((c) => c.status === "online").length,
      offline: allCameraList.filter((c) => c.status === "offline").length,
      maintenance: allCameraList.filter((c) => c.status === "maintenance")
        .length,
      total: allCameraList.length,
    };
  }, [allCameraList]);

  /** Sites list */
  const sites = useMemo(
    () => [...new Set(cameras?.results?.map((camera) => camera.site))],
    [cameras]
  );
  useEffect(() => {
    if (view !== "all") return;
    if (filters.search === "") {
      loaddata({ ...filters });
      return;
    }
    const handler = setTimeout(() => {
      if (filters?.search !== "") {
        loaddata({ ...filters });
      }
    }, 500);

    return () => {
      clearTimeout(handler);
    };
  }, [filters.search, view]);

  const filteredAllCameras = useMemo(
    () => allCameraList.filter((camera) => matchesCameraFilters(camera, filters)),
    [allCameraList, filters.search, filters.status]
  );

  const branchGroups = useMemo(
    () => groupCamerasByBranch(filteredAllCameras),
    [filteredAllCameras]
  );

  useEffect(() => {
    if (!drillBranch || isBranchLoading) return;
    const target = drillBranch.trim().toLowerCase();
    const match = branchGroups.find(
      (group) => group.branch.trim().toLowerCase() === target
    );
    handleSelectBranch(match ? match.branch : drillBranch.trim());
    navigate(`${location.pathname}${location.search}`, {
      replace: true,
      state: null,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillBranch, isBranchLoading, branchGroups]);

  const branchScopedCameras = useMemo(
    () =>
      selectedViewBranch
        ? filteredAllCameras.filter(
            (camera) => getCameraBranchLabel(camera) === selectedViewBranch
          )
        : [],
    [filteredAllCameras, selectedViewBranch]
  );

  const blockGroups = useMemo(
    () => groupCamerasByBlock(branchScopedCameras),
    [branchScopedCameras]
  );

  const selectedBlockCameras = useMemo(
    () =>
      selectedBlock
        ? branchScopedCameras.filter(
            (camera) => (camera.block || "Unassigned") === selectedBlock
          )
        : [],
    [branchScopedCameras, selectedBlock]
  );

  const floorGroups = useMemo(
    () => groupCamerasByFloor(selectedBlockCameras),
    [selectedBlockCameras]
  );

  const blockDetailCameras = useMemo(
    () =>
      selectedFloor
        ? selectedBlockCameras.filter(
            (camera) => (camera.floor || "Unassigned") === selectedFloor
          )
        : selectedBlockCameras,
    [selectedBlockCameras, selectedFloor]
  );

  const currentPage = useMemo(() => cameras?.results || [], [cameras]);

  const visibleCameras = useMemo(() => {
    if (view === "blockDetail") return blockDetailCameras;
    if (view === "blockList") return [];
    return currentPage;
  }, [view, blockDetailCameras, currentPage]);

  const handleExport = () => {
    if (visibleCameras.length === 0) return;
    const scopeSegments =
      view === "blockDetail"
        ? selectedFloor
          ? [selectedViewBranch, selectedBlock, selectedFloor]
          : [selectedViewBranch, selectedBlock]
        : ["all"];
    exportCamerasToExcel(visibleCameras, scopeSegments);
  };
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl text-gray-900 mb-2">Camera Management</h1>
          <p className="text-gray-600">
            Monitor and manage your security camera infrastructure
          </p>
          <p className="text-xs text-gray-400 mt-1">
            Always shows cameras from every branch, regardless of the sidebar
            selection.
          </p>
        </div>
        {(hasPermission(user, APP_SECTIONS.CAMERAS, USER_PERMISSIONS.ADMIN) ||
          hasPermission(
            user,
            APP_SECTIONS.CAMERAS,
            USER_PERMISSIONS.ADMIN
          )) && (
          <Button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-2"
          >
            <Plus className="h-4 w-4" />
            Add Camera
          </Button>
        )}
      </div>

      {/* Status Overview */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[
          {
            label: "Online",
            count: statsData.online,
            icon: CheckCircle,
            color: "bg-green-100 text-green-600",
          },
          {
            label: "Offline",
            count: statsData.offline,
            icon: WifiOff,
            color: "bg-red-100 text-red-600",
          },
          {
            label: "Maintenance",
            count: statsData.maintenance,
            icon: Settings,
            color: "bg-yellow-100 text-yellow-600",
          },
          {
            label: "Total",
            count: statsData.total,
            icon: AlertCircle,
            color: "bg-red-100 text-red-600",
          },
        ].map((stat, idx) => (
          <Card key={idx}>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg ${stat.color.split(" ")[0]}`}>
                  <stat.icon
                    className={`h-4 w-4 ${stat.color.split(" ")[1]}`}
                  />
                </div>
                <div>
                  <p className="text-sm text-gray-600">{stat.label}</p>
                  <p className="text-xl text-gray-900">{stat.count}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters and Search */}
      <Card>
        <CardHeader>
          {view !== "all" && (
            <div className="flex items-center gap-1 text-sm text-gray-500 mb-1 flex-wrap">
              <button
                type="button"
                className="hover:text-gray-900 hover:underline"
                onClick={handleBackToAll}
              >
                All Cameras
              </button>
              <ChevronRight className="h-3 w-3" />
              <button
                type="button"
                className={
                  view === "branchList"
                    ? "text-gray-900"
                    : "hover:text-gray-900 hover:underline"
                }
                onClick={() => {
                  setView("branchList");
                  setSelectedViewBranch(null);
                  setSelectedBlock(null);
                  setSelectedFloor(null);
                }}
              >
                Branch
              </button>
              {selectedViewBranch && (
                <>
                  <ChevronRight className="h-3 w-3" />
                  <button
                    type="button"
                    className={
                      view === "blockList"
                        ? "text-gray-900"
                        : "hover:text-gray-900 hover:underline"
                    }
                    onClick={() => {
                      setView("blockList");
                      setSelectedBlock(null);
                      setSelectedFloor(null);
                    }}
                  >
                    {selectedViewBranch}
                  </button>
                </>
              )}
              {selectedBlock && (
                <>
                  <ChevronRight className="h-3 w-3" />
                  <button
                    type="button"
                    className={
                      !selectedFloor
                        ? "text-gray-900"
                        : "hover:text-gray-900 hover:underline"
                    }
                    onClick={() => setSelectedFloor(null)}
                  >
                    {selectedBlock}
                  </button>
                </>
              )}
              {selectedFloor && (
                <>
                  <ChevronRight className="h-3 w-3" />
                  <span className="text-gray-900">{selectedFloor}</span>
                </>
              )}
            </div>
          )}
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
            <div>
              <CardTitle>Camera Inventory</CardTitle>
              <CardDescription>
                Manage and monitor all security cameras
              </CardDescription>
            </div>
            <div className="gap-2 md:flex ">
              {/* Search */}
              <div className="relative mb-2">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  placeholder="Search cameras..."
                  value={filters.search}
                  onChange={(e) => handleFilterChange("search", e.target.value)}
                  className="pl-10 w-64"
                />
              </div>

              {/* Status Filter */}
              <Select
                value={filters.status}
                onValueChange={(val) => handleFilterChange("status", val)}
              >
                <SelectTrigger className="w-32">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="online">Online</SelectItem>
                  <SelectItem value="offline">Offline</SelectItem>
                  <SelectItem value="maintenance">Maintenance</SelectItem>
                </SelectContent>
              </Select>

              {view === "all" && (
                <Button
                  variant="outline"
                  onClick={handleOpenBranchView}
                  className="flex items-center gap-2 mb-2"
                >
                  <Building2 className="h-4 w-4" />
                  Branch
                </Button>
              )}

              <Button
                variant="outline"
                onClick={handleExport}
                disabled={visibleCameras.length === 0}
                title={
                  visibleCameras.length === 0
                    ? "No cameras to export"
                    : undefined
                }
                className="flex items-center gap-2 mb-2"
              >
                <Download className="h-4 w-4" />
                Download Excel
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isBranchLoading &&
            (view === "branchList" ||
              view === "blockList" ||
              view === "blockDetail") && (
              <div className="text-center py-10 text-sm text-gray-500">
                Loading cameras…
              </div>
            )}

          {!isBranchLoading && view === "branchList" && (
            <CameraBranchList
              branchGroups={branchGroups}
              onSelectBranch={handleSelectBranch}
            />
          )}

          {!isBranchLoading && view === "blockList" && (
            <CameraBlockList
              blockGroups={blockGroups}
              onSelectBlock={handleSelectBlock}
            />
          )}

          {!isBranchLoading && view === "blockDetail" && (
            <CameraBlockDetail
              floorGroups={floorGroups}
              selectedFloor={selectedFloor}
              onSelectFloor={handleSelectFloor}
              cameras={blockDetailCameras}
              user={user}
              onClick={ClickHandler}
            />
          )}

          {view === "all" && (
            <CommonTable
              columns={cameraHeaders({ user })}
              data={currentPage}
              onClick={ClickHandler}
              pageCount={cameras?.totalPages}
              onChange={(page) => handleFilterChange("page", page)}
              isLoading={isLoading || isBranchLoading}
            />
          )}
        </CardContent>
      </Card>

      {/* Add Camera Modal */}
      <AddCameraModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSubmit={handleAddCamera}
      />

      {/* Edit Camera Modal */}
      <EditCameraModal
        isOpen={showEditModal}
        onClose={() => {
          setShowEditModal(false);
          setEditCamera(null);
        }}
        camera={editCamera}
        onSubmit={handleEditCamera}
      />
    </div>
  );
}
