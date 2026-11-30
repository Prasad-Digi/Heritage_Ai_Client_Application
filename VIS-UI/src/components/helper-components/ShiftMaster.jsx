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
import { Search, Plus, Download, Upload, RefreshCw } from "lucide-react";
import CommonTable from "../ui/custom-table";
import { CreateShiftModal } from "../modals/CreateShiftModal";
// import { EditShiftModal } from "../modals/EditShiftModal";
import {
  APP_SECTIONS,
  USER_PERMISSIONS,
  hasPermission,
} from "../../utils/statusUtils";
import { HTTP_METHODS, invokeApi } from "../../utils/http-service";
import { HOSTNAME, REST_URLS } from "../../utils/endpoints";
import { shiftColumns } from "../helpers/shift-helper";
import { toast } from "../ui/toast";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import SiFileUpload from "../../core/file-uploader";
import { EditShiftModal } from "../modals/EditShiftModal";
import SiAutocomplete from "../../core/si-autocomplete";

export const ShiftMaster = ({ user }) => {
  const [shifts, setShifts] = useState({
    results: [
      {
        _id: "f3c3c5a0-8d4e-4f9d-90bb-b3bdf52b8c1e",
        orgId: "org-12345",
        department: { id: "324-3423", name: "IT Department" },
        name: "Morning Shift",
        startTime: "17:12",
        endTime: "20:12",
        users: ["user-101", "user-102", "user-103"],
        createdAt: "2025-09-17T06:30:00.000Z",
        updatedAt: "2025-09-17T06:30:00.000Z",
      },
    ],
  });
  const [departments, setDepartments] = useState([
    { label: "Dept1", value: "324-3423" },
    { label: "Dept2", value: "324-34255" },
  ]);
  const [shiftTypes, setShiftTypes] = useState([]);
  const [filters, setFilters] = useState({
    page: 1,
    limit: 10,
    sortBy: "-createdAt",
    _id: "all",
    department: [],
  });
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editShift, setEditShift] = useState(null);
  const [loading, setLoading] = useState(false);

  // Load shifts data
  const loadShifts = (currentFilters = filters) => {
    setLoading(true);
    const params = Object.fromEntries(
      Object.entries(currentFilters).filter(
        ([, value]) => value !== "" && value !== null && value !== "all"
      )
    );
    delete params?.department;
    const payload = {};
    if (filters?.department?.length) {
      payload["department"] = filters.department;
    }
    invokeApi(
      HTTP_METHODS.PUT,
      `${HOSTNAME}${REST_URLS.SHIFTS}`,
      payload,
      params
    )
      .then((res) => {
        if (!res.message) {
          setShifts(res);
        } else {
          toast.error(res.message);
        }
      })
      .catch((err) => {
        console.error("Error fetching shifts:", err);
        toast.error("Failed to load shifts data");
      })
      .finally(() => {
        setLoading(false);
      });
  };

  // Load shift types
  const loadShiftTypes = () => {
    invokeApi(HTTP_METHODS.PUT, `${HOSTNAME}${REST_URLS.SHIFTS}`, null, {
      limit: 100,
    })
      .then((res) => {
        if (!res.message) {
          const shiftsList = res?.results?.map((ele) => ({
            label: `${ele?.name}`,
            value: ele?._id,
          }));

          setShiftTypes(shiftsList);
        }
      })
      .catch((err) => {
        console.error("Error fetching shift types:", err);
      });
  };
  const loadDepartments = () => {
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.DEPARTMENT}`, null, {
      limit: 100,
    })
      .then((res) => {
        if (!res.message) {
          const deptList = res?.results?.map((ele) => ({
            label: `${ele?.name}`,
            value: ele?.id,
          }));

          setDepartments(deptList);
        }
      })
      .catch((err) => {
        console.error("Error fetching shift types:", err);
      });
  };
  useEffect(() => {
    loadShifts(filters);
  }, [filters]);

  useEffect(() => {
    loadShiftTypes();
    loadDepartments();
  }, []);

  // Handle filter changes
  const handleFilterChange = (key, value) => {
    const updatedFilters = {
      ...filters,
      [key]: value,
      page: key === "search" ? 1 : filters.page,
    };
    setFilters(updatedFilters);
  };

  // Handle page change
  const handlePageChange = (page) => {
    setFilters((prev) => ({ ...prev, page }));
  };

  // Handle create shift
  const handleCreateShift = (shiftData) => {
    setLoading(true);
    invokeApi(HTTP_METHODS.POST, `${HOSTNAME}${REST_URLS.SHIFTS}`, shiftData)
      .then((res) => {
        if (res?.message) {
          toast.error(res.message);
        } else {
          toast.success("Shift created successfully");
          loadShifts();
          loadShiftTypes();
        }
        setShowCreateModal(false);
      })
      .catch((err) => {
        console.error("Error creating shift:", err);
        toast.error("Failed to create shift");
      })
      .finally(() => {
        setLoading(false);
      });
  };

  // Handle edit shift
  const handleEditShift = (shiftData, id) => {
    setLoading(true);
    invokeApi(
      HTTP_METHODS.PUT,
      `${HOSTNAME}${REST_URLS.SHIFTS}/${id}`,
      shiftData
    )
      .then((res) => {
        if (res?.message) {
          toast.error(res.message);
        } else {
          toast.success("Shift updated successfully");
          loadShifts();
        }
        setShowEditModal(false);
        setEditShift(null);
      })
      .catch((err) => {
        console.error("Error updating shift:", err);
        toast.error("Failed to update shift");
      })
      .finally(() => {
        setLoading(false);
      });
  };

  // Handle delete shift
  const handleDeleteShift = (shiftId) => {
    if (
      !confirm(
        "Are you sure you want to delete this shift? This action cannot be undone."
      )
    ) {
      return;
    }

    setLoading(true);
    invokeApi(HTTP_METHODS.DELETE, `${HOSTNAME}${REST_URLS.SHIFTS}/${shiftId}`)
      .then((res) => {
        if (res?.message) {
          toast.error(res.message);
        } else {
          toast.success("Shift deleted successfully");
          loadShifts();
        }
      })
      .catch((err) => {
        console.error("Error deleting shift:", err);
        toast.error("Failed to delete shift");
      })
      .finally(() => {
        setLoading(false);
      });
  };

  // Handle table actions
  const handleTableAction = (shift, type) => {
    switch (type) {
      case "DELETE":
        handleDeleteShift(shift.id);
        break;
      case "EDIT":
        setEditShift(shift);
        setShowEditModal(true);
        break;
      default:
        break;
    }
  };

  // Set global reference for table actions
  useEffect(() => {
    window.shiftTableRef = { onClick: handleTableAction };
    return () => {
      delete window.shiftTableRef;
    };
  }, []);

  // Handle Excel download
  const handleDownloadExcel = () => {
    const payload = {};
    if (filters?.department?.length) {
      payload["department"] = filters.department;
    }
    invokeApi(
      HTTP_METHODS.POST,
      `${HOSTNAME}${REST_URLS.DEPARTMENT}/download-users`,
      payload,
      null,
      "blob"
    )
      .then((res) => {
        if (!res.message) {
          const url = window.URL.createObjectURL(res);
          const link = document.createElement("a");
          link.href = url;
          link.setAttribute("download", `Shift Master.xlsx`);
          document.body.appendChild(link);
          link.click();
          link.remove();
        }
      })
      .catch((err) => console.error(err, "here"));
  };

  // Handle Excel upload callback
  const handleUploadCallback = (response) => {
    if (response.success) {
      loadShifts();
    } else {
      toast.error(response.message || "Upload failed");
    }
  };

  const canWrite =
    hasPermission(user, APP_SECTIONS.SETTINGS, USER_PERMISSIONS.WRITE) ||
    hasPermission(user, APP_SECTIONS.SETTINGS, USER_PERMISSIONS.ADMIN);

  const canAdmin = hasPermission(
    user,
    APP_SECTIONS.SETTINGS,
    USER_PERMISSIONS.ADMIN
  );

  return (
    <div className="space-y-6">
      {/* Header Actions */}
      <div className="flex justify-end" style={{ justifyContent: "flex-end" }}>
        <div className="flex gap-2 flex-wrap">
          {canAdmin && (
            <>
              <Button
                onClick={handleDownloadExcel}
                variant="success"
                className="flex items-center gap-2"
                disabled={loading}
              >
                <Download className="h-4 w-4" />
                Download Shift Master
              </Button>

              <SiFileUpload
                title="Upload Shift Master"
                url={`${HOSTNAME}${REST_URLS.SHIFTS}/upload-shift-users`}
                callBack={handleUploadCallback}
                fileTypes={[".xlsx", ".xls"]}
                clsName="inline-block"
              />
            </>
          )}

          {canWrite && (
            <Button
              onClick={() => setShowCreateModal(true)}
              className="flex items-center gap-2"
              disabled={loading}
            >
              <Plus className="h-4 w-4" />
              Create Shift
            </Button>
          )}
        </div>
      </div>

      {/* Main Content Card */}
      <Card>
        <CardHeader>
          <div className="flex  lg:flex-row gap-4 items-start lg:items-center justify-between">
            <div>
              <CardTitle>Shift Master</CardTitle>
              <CardDescription>
                View and manage all employee shifts across departments
              </CardDescription>
            </div>

            {/* Filters */}
            <div className="flex  gap-2  ">
              {/* Department Filter */}
              <div style={{ minWidth: "fit-content", maxWidth: "50%" }}>
                <SiAutocomplete
                  multiple
                  // label="Departments"
                  placeholder="All Departments"
                  options={departments}
                  value={departments.filter((dept) =>
                    filters.department.includes(dept.value)
                  )}
                  onChange={(selected) =>
                    handleFilterChange(
                      "department",
                      selected?.map((s) => s.value)
                    )
                  }
                  optionLabel="label"
                  fullwidth
                  sx={{ minWidth: "200px" }}
                />
              </div>

              {/* Shift Filter */}
              <Select
                value={filters?._id}
                onValueChange={(value) => handleFilterChange("_id", value)}
              >
                <SelectTrigger className="w-full sm:w-48 ">
                  <SelectValue placeholder="All Shifts" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem key="all" value="all">
                    All Shifts
                  </SelectItem>
                  {shiftTypes?.map((shift) => (
                    <SelectItem key={shift.value} value={shift.value}>
                      {shift.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          <CommonTable
            columns={shiftColumns(user)}
            data={shifts?.results || []}
            pageCount={shifts?.totalPages || 1}
            onChange={handlePageChange}
            onClick={handleTableAction}
            loading={loading}
          />
        </CardContent>
      </Card>

      {/* Modals */}
      <CreateShiftModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onSubmit={handleCreateShift}
        departments={departments}
      />

      <EditShiftModal
        isOpen={showEditModal}
        onClose={() => {
          setShowEditModal(false);
          setEditShift(null);
        }}
        shift={editShift}
        onSubmit={handleEditShift}
        departments={departments}
      />
    </div>
  );
};
