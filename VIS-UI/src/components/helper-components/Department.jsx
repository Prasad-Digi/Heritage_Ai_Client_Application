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
import { Search, UserPlus, Edit, Trash2 } from "lucide-react";
import CommonTable from "../ui/custom-table";
import { AddDepartmentModal } from "../modals/AddDepartmentModal";
import { EditDepartmentModal } from "../modals/EditDepartmentModal";
import { HTTP_METHODS, invokeApi } from "../../utils/http-service";
import { HOSTNAME, REST_URLS } from "../../utils/endpoints";
import {
  APP_SECTIONS,
  hasPermission,
  USER_PERMISSIONS,
} from "../../utils/statusUtils";

export default function Department({ user }) {
  const [departments, setDepartments] = useState({});
  const [deptFilters, setDeptFilters] = useState({
    page: 1,
    limit: 10,
    search: "",
    sortBy: "-createdAt",
  });
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editDept, setEditDept] = useState(null);
  const [users, setUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  // Fetch users for HOD select
  const loadUsers = () => {
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.USER}`, null, {
      limit: 100,
    })
      .then((res) => {
        setUsers(res?.results || []);
      })
      .catch(() => setUsers([]));
  };

  // Fetch departments
  const loadDepartments = (filters = deptFilters) => {
    const params = Object.fromEntries(
      Object.entries(filters).filter(
        ([_, value]) => value !== "" && value !== null
      )
    );
    setIsLoading(true);
    invokeApi(
      HTTP_METHODS.GET,
      `${HOSTNAME}${REST_URLS.DEPARTMENT}`,
      null,
      params
    )
      .then((res) => {
        if (!res.message) {
          setDepartments(res);
        }
        setIsLoading(false);
      })
      .catch(() => setDepartments({ results: [] }));
  };

  useEffect(() => {
    loadDepartments(deptFilters);
    loadUsers();
    // eslint-disable-next-line
  }, []);

  const handleDeptFilterChange = (key, value) => {
    const updatedFilters = {
      ...deptFilters,
      [key]: value,
      page: key === "search" ? 1 : value,
    };
    setDeptFilters(updatedFilters);
    if (key !== "search") {
      loadDepartments(updatedFilters);
    }
  };
  useEffect(() => {
    if (deptFilters.search === "") {
      loadDepartments({ ...deptFilters });
      return;
    }
    const handler = setTimeout(() => {
      if (deptFilters?.search !== "") {
        loadDepartments({ ...deptFilters });
      }
    }, 500);

    return () => {
      clearTimeout(handler);
    };
  }, [deptFilters.search]);
  const handleAddDepartment = (deptData) => {
    invokeApi(HTTP_METHODS.POST, `${HOSTNAME}${REST_URLS.DEPARTMENT}`, deptData)
      .then(() => {
        loadDepartments();
        setShowAddModal(false);
      })
      .catch(() => {});
  };

  const handleEditDepartment = (deptData) => {
    invokeApi(
      HTTP_METHODS.PUT,
      `${HOSTNAME}${REST_URLS.DEPARTMENT}/${deptData.id}`,
      deptData
    )
      .then(() => {
        loadDepartments();
        setShowEditModal(false);
        setEditDept(null);
      })
      .catch(() => {});
  };

  const handleDeleteDepartment = (deptId) => {
    invokeApi(
      HTTP_METHODS.DELETE,
      `${HOSTNAME}${REST_URLS.DEPARTMENT}/${deptId}`
    )
      .then(() => {
        loadDepartments();
      })
      .catch(() => {});
  };

  const clickHandler = (dept, type) => {
    if (type === "DELETE") {
      handleDeleteDepartment(dept.id);
    }
    if (type === "EDIT") {
      setEditDept(dept);
      setShowEditModal(true);
    }
  };

  // Table columns
  const deptColumns = [
    {
      key: "name",
      header: "Department Name",
      render: (dept) => <span>{dept.name}</span>,
    },
    {
      key: "description",
      header: "Description",
      render: (dept) => <span>{dept.description}</span>,
    },
    {
      key: "hod",
      header: "HOD",
      render: (dept) => <span>{dept.hod?.name || "-"}</span>,
    },
    {
      key: "actions",
      header: "Actions",
      render: (dept) => (
        <div className="flex gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => clickHandler(dept, "EDIT")}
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
              if (window.confirm(`Delete department "${dept.name}"?`)) {
                clickHandler(dept, "DELETE");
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
            <UserPlus className="h-4 w-4" />
            Add Department
          </Button>
        )}
      </div>
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
            <div>
              <CardTitle>Department Management</CardTitle>
              <CardDescription>
                Manage departments, descriptions, and HOD assignments
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  placeholder="Search departments..."
                  value={deptFilters.search}
                  onChange={(e) =>
                    handleDeptFilterChange("search", e.target.value)
                  }
                  className="pl-10 w-64"
                />
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <CommonTable
            columns={deptColumns}
            data={departments?.results || []}
            pageCount={departments?.totalPages || 1}
            onChange={(page) => handleDeptFilterChange("page", page)}
            onClick={clickHandler}
            isLoading={isLoading}
          />
        </CardContent>
        <AddDepartmentModal
          isOpen={showAddModal}
          onClose={() => setShowAddModal(false)}
          onSubmit={handleAddDepartment}
          users={users}
        />
        <EditDepartmentModal
          isOpen={showEditModal}
          onClose={() => {
            setShowEditModal(false);
            setEditDept(null);
          }}
          department={editDept}
          onSubmit={handleEditDepartment}
          users={users}
        />
      </Card>
    </div>
  );
}
