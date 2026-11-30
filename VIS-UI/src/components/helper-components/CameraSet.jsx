import React, { useEffect, useState } from "react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Search, Plus, Edit, Trash2 } from "lucide-react";
import CommonTable from "../ui/custom-table";
import { HTTP_METHODS, invokeApi } from "../../utils/http-service";
import { HOSTNAME, REST_URLS } from "../../utils/endpoints";
import {
  APP_SECTIONS,
  hasPermission,
  USER_PERMISSIONS,
} from "../../utils/statusUtils";
import { AddCameraSetModal } from "../modals/AddCameraSetModel";
import { EditCameraSetModal } from "../modals/EditCameraSetModel";
import { toast } from "../ui/toast";

export default function CameraSet({ user }) {
  const [cameraSets, setCameraSets] = useState({});
  const [cameraSetFilters, setCameraSetFilters] = useState({
    page: 1,
    limit: 10,
    search: "",
    sortBy: "-createdAt",
  });
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editCameraSet, setEditCameraSet] = useState(null);
  const [cameras, setCameras] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

  // Fetch cameras for camera selection
  const loadCameras = () => {
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.ALL_CAMERA}`)
      .then((res) => {
        if (!res.message) {
          const results = res?.map((cam) => {
            cam["id"] = cam?.id || cam?._id;
            return cam;
          });
          setCameras(results || []);
        }
      })
      .catch(() => setCameras([]));
  };

  // Fetch camera sets
  const loadCameraSets = (filters = cameraSetFilters) => {
    const params = Object.fromEntries(
      Object.entries(filters).filter(
        ([_, value]) => value !== "" && value !== null
      )
    );
    setIsLoading(true);
    invokeApi(
      HTTP_METHODS.GET,
      `${HOSTNAME}${REST_URLS.CAMERA_SET}`,
      null,
      params
    )
      .then((res) => {
        if (!res.message) {
          setCameraSets(res);
        }
        setIsLoading(false);
      })
      .catch(() => {
        setCameraSets({ results: [] });
        setIsLoading(false);
      });
  };

  useEffect(() => {
    loadCameraSets(cameraSetFilters);
    loadCameras();
    // eslint-disable-next-line
  }, []);

  const handleCameraSetFilterChange = (key, value) => {
    const updatedFilters = {
      ...cameraSetFilters,
      [key]: value,
      page: key === "search" ? 1 : cameraSetFilters.page,
    };
    if (key === "page") {
      updatedFilters.page = value;
    }
    setCameraSetFilters(updatedFilters);
    if (key !== "search") {
      loadCameraSets(updatedFilters);
    }
  };

  useEffect(() => {
    if (cameraSetFilters.search === "") {
      loadCameraSets({ ...cameraSetFilters });
      return;
    }
    const handler = setTimeout(() => {
      if (cameraSetFilters?.search !== "") {
        loadCameraSets({ ...cameraSetFilters });
      }
    }, 500);

    return () => {
      clearTimeout(handler);
    };
  }, [cameraSetFilters.search]);

  const handleAddCameraSet = (cameraSetData) => {
    invokeApi(
      HTTP_METHODS.POST,
      `${HOSTNAME}${REST_URLS.CAMERA_SET}`,
      cameraSetData
    )
      .then((res) => {
        if (res.message) {
          toast.error(res.message);
        } else {
          toast.success("Camera set added successfully");
          loadCameraSets();
          setShowAddModal(false);
        }
      })
      .catch((err) => console.log(err));
  };

  const handleEditCameraSet = (cameraSetData) => {
    invokeApi(
      HTTP_METHODS.PUT,
      `${HOSTNAME}${REST_URLS.CAMERA_SET}/${cameraSetData.id}`,
      cameraSetData
    )
      .then((res) => {
        if (res.message) {
          toast.error(res.message);
        } else {
          toast.success("Camera set updated successfully");
          loadCameraSets();
          setShowEditModal(false);
          setEditCameraSet(null);
        }
      })
      .catch(() => {});
  };

  const handleDeleteCameraSet = (cameraSetId) => {
    invokeApi(
      HTTP_METHODS.DELETE,
      `${HOSTNAME}${REST_URLS.CAMERA_SET}/${cameraSetId}`
    )
      .then((res) => {
        if (res.message) {
          toast.error(res.message);
        } else {
          toast.success("Camera set deleted successfully");
          loadCameraSets();
        }
      })
      .catch((err) => console.log(err));
  };

  const clickHandler = (cameraSet, type) => {
    if (type === "DELETE") {
      handleDeleteCameraSet(cameraSet.id);
    }
    if (type === "EDIT") {
      setEditCameraSet(cameraSet);
      setShowEditModal(true);
    }
  };

  // Table columns
  const cameraSetColumns = [
    {
      key: "name",
      header: "Camera Set Name",
      render: (cameraSet) => (
        <span className="font-medium">{cameraSet.name}</span>
      ),
    },
    {
      key: "entry",
      header: "Entry Cameras",
      render: (cameraSet) => (
        <span className="text-sm">
          {cameraSet.entry?.length || 0} camera(s)
        </span>
      ),
    },
    {
      key: "exit",
      header: "Exit Cameras",
      render: (cameraSet) => (
        <span className="text-sm">{cameraSet.exit?.length || 0} camera(s)</span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (cameraSet) => (
        <div className="flex gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => clickHandler(cameraSet, "EDIT")}
            disabled={
              !hasPermission(user, APP_SECTIONS.SETTINGS, "ADMIN") &&
              !hasPermission(
                user,
                APP_SECTIONS.SETTINGS,
                USER_PERMISSIONS.ADMIN
              )
            }
          >
            <Edit className="h-3 w-3" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-red-600"
            onClick={() => {
              if (window.confirm(`Delete camera set "${cameraSet.name}"?`)) {
                clickHandler(cameraSet, "DELETE");
              }
            }}
            disabled={
              !hasPermission(user, APP_SECTIONS.SETTINGS, "ADMIN") &&
              !hasPermission(
                user,
                APP_SECTIONS.SETTINGS,
                USER_PERMISSIONS.ADMIN
              )
            }
          >
            <Trash2 className="h-3 w-3" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <div className="flex w-full mb-4" style={{ justifyContent: "flex-end" }}>
        {(hasPermission(user, APP_SECTIONS.SETTINGS, USER_PERMISSIONS.WRITE) ||
          hasPermission(
            user,
            APP_SECTIONS.SETTINGS,
            USER_PERMISSIONS.ADMIN
          )) && (
          <Button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-2"
          >
            <Plus className="h-4 w-4" />
            Add Camera Set
          </Button>
        )}
      </div>
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
            <div>
              <CardTitle>Camera Set Management</CardTitle>
              <CardDescription>
                Manage camera sets with entry and exit cameras
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  placeholder="Search camera sets..."
                  value={cameraSetFilters.search}
                  onChange={(e) =>
                    handleCameraSetFilterChange("search", e.target.value)
                  }
                  className="pl-10 w-64"
                />
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <CommonTable
            columns={cameraSetColumns}
            data={cameraSets?.results || []}
            pageCount={cameraSets?.totalPages || 1}
            onChange={(page) => handleCameraSetFilterChange("page", page)}
            onClick={clickHandler}
            isLoading={isLoading}
          />
        </CardContent>
      </Card>
      <AddCameraSetModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSubmit={handleAddCameraSet}
        cameras={cameras}
      />
      <EditCameraSetModal
        isOpen={showEditModal}
        onClose={() => {
          setShowEditModal(false);
          setEditCameraSet(null);
        }}
        cameraSet={editCameraSet}
        onSubmit={handleEditCameraSet}
        cameras={cameras}
      />
    </div>
  );
}
