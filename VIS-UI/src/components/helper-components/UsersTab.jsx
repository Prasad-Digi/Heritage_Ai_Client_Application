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
import { Search, UserPlus } from "lucide-react";
import CommonTable from "../ui/custom-table";
import { AddUserModal } from "../modals/AddUserModal";
import { EditUserModal } from "../modals/EditUserModal";
import {
  APP_SECTIONS,
  USER_PERMISSIONS,
  hasPermission,
} from "../../utils/statusUtils";
import { HTTP_METHODS, invokeApi } from "../../utils/http-service";
import { HOSTNAME, REST_URLS } from "../../utils/endpoints";
import { userColumns } from "../helpers/users-helper";
import { toast } from "../ui/toast";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import { useBranch } from "../../context/branch-context";
export function UsersTab({ user }) {
  const { branchMaster } = useBranch();
  const [systemUsers, setSystemUsers] = useState({});
  const [userFilters, setUserFilters] = useState({
    page: 1,
    limit: 10,
    search: "",
    branch: "all",
    sortBy: "-createdAt",
  });
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editUser, setEditUser] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const loadUsers = (filters = userFilters) => {
    const params = Object.fromEntries(
      Object.entries(filters).filter(
        ([, value]) => value !== "" && value !== null && value !== "all"
      )
    );
    setIsLoading(true);
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.USER}`, null, params)
      .then((res) => {
        if (!res.message) {
          setSystemUsers(res);
        }
        setIsLoading(false);
      })
      .catch((err) => {
        console.error("Error fetching users:", err);
      });
  };

  useEffect(() => {
    loadUsers(userFilters);
  }, []);

  const handleUserFilterChange = (key, value) => {
    const updatedFilters = {
      ...userFilters,
      [key]: value,
      page: key === "page" ? value : 1,
    };
    setUserFilters(updatedFilters);
    if (key !== "search") {
      loadUsers(updatedFilters);
    }
  };
  useEffect(() => {
    if (userFilters.search === "") {
      loadUsers({ ...userFilters });
      return;
    }
    const handler = setTimeout(() => {
      if (userFilters?.search !== "") {
        loadUsers({ ...userFilters });
      }
    }, 500);

    return () => {
      clearTimeout(handler);
    };
  }, [userFilters.search]);
  const handleAddUser = (userData) => {
    invokeApi(
      HTTP_METHODS.POST,
      `${HOSTNAME}${REST_URLS.REGISTER_USER}`,
      userData
    )
      .then((res) => {
        if (res?.message) {
          toast.error(res.message);
        } else {
          toast.success("User added successfully");
          loadUsers();
          setShowAddUserModal(false);
        }
      })
      .catch((err) => {
        console.error("Error adding user:", err);
      });
  };

  const handleEditUser = (userData, id) => {
    invokeApi(HTTP_METHODS.PUT, `${HOSTNAME}${REST_URLS.USER}/${id}`, userData)
      .then((res) => {
        if (res?.message) toast.error(res.message);
        loadUsers();
        setShowEditModal(false);
        setEditUser(null);
      })
      .catch((err) => {
        console.error("Error updating user:", err);
      });
  };

  const handleDeleteUser = (userId) => {
    invokeApi(HTTP_METHODS.DELETE, `${HOSTNAME}${REST_URLS.USER}/${userId}`)
      .then(() => {
        loadUsers();
      })
      .catch((err) => {
        console.error("Error deleting user:", err);
      });
  };
  const clickHandler = (user, type) => {
    if (type === "DELETE") {
      handleDeleteUser(user.id);
    }
    if (type === "EDIT") {
      setEditUser(user);
      setShowEditModal(true);
    }
  };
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
            onClick={() => setShowAddUserModal(true)}
            className="flex items-center gap-2 "
          >
            <UserPlus className="h-4 w-4" />
            Add User
          </Button>
        )}
      </div>
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
            <div>
              <CardTitle>User Management</CardTitle>
              <CardDescription>
                Manage system users and their access permissions
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <Select
                value={userFilters.branch}
                onValueChange={(v) => handleUserFilterChange("branch", v)}
              >
                <SelectTrigger className="w-40">
                  <SelectValue placeholder="Branch" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Branches</SelectItem>
                  {branchMaster.map((b) => (
                    <SelectItem key={b.id} value={b.name}>
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  placeholder="Search users..."
                  value={userFilters.search}
                  onChange={(e) =>
                    handleUserFilterChange("search", e.target.value)
                  }
                  className="pl-10 w-64"
                />
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <CommonTable
            columns={userColumns(user)}
            data={systemUsers?.results || []}
            pageCount={systemUsers?.totalPages || 1}
            onChange={(page) => handleUserFilterChange("page", page)}
            onClick={clickHandler}
            isLoading={isLoading}
          />
        </CardContent>
        <AddUserModal
          isOpen={showAddUserModal}
          onClose={() => setShowAddUserModal(false)}
          onSubmit={handleAddUser}
        />
        <EditUserModal
          isOpen={showEditModal}
          onClose={() => {
            setShowEditModal(false);
            setEditUser(null);
          }}
          user={editUser}
          onSubmit={handleEditUser}
        />
      </Card>
    </div>
  );
}
