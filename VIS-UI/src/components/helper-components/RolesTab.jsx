import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Badge } from "../ui/badge";
import { Search, Edit, Trash2, Shield } from "lucide-react";
import CommonTable from "../ui/custom-table";
import { AddRoleModal } from "../modals/AddRoleModal";
import {
  formatPermission,
  APP_SECTIONS,
  USER_PERMISSIONS,
  hasPermission,
  getRoleColor,
} from "../../utils/statusUtils";
import { HTTP_METHODS, invokeApi } from "../../utils/http-service";
import { HOSTNAME, REST_URLS } from "../../utils/endpoints";
import { toast } from "../ui/toast";

export function RolesTab({ user }) {
  const [roles, setRoles] = useState([]);
  const [roleFilters, setRoleFilters] = useState({
    page: 1,
    limit: 20,
    sortBy: "-createdAt",
  });
  const [showAddRoleModal, setShowAddRoleModal] = useState(false);
  const [showEditRoleModal, setShowEditRoleModal] = useState(false);
  const [editRole, setEditRole] = useState(null);
  const [totalPages, setTotalPages] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const observer = useRef();

  const rolesContainerRef = useRef(null);
  const loadRoles = (page = 1, append = false) => {
    setIsLoading(true);
    const params = Object.fromEntries(
      Object.entries(roleFilters).filter(
        ([, value]) => value !== "" && value !== null
      )
    );
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.ROLE}`, null, {
      ...params,
      page,
    })
      .then((res) => {
        if (res && !res.message) {
          setTotalPages(res?.totalPages);
          if (page === 1) {
            setRoles(res?.results);
          } else {
            setRoles((prevRoles) => [...prevRoles, ...res?.results]);
          }
        }
        setIsLoading(false);
      })
      .catch((err) => {
        console.error("Error fetching roles:", err);
      });
  };

  useEffect(() => {
    loadRoles();
  }, []);

  const handleAddRole = (roleData) => {
    if (roleData.id) {
      handleEditRole(roleData);
    } else {
      invokeApi(HTTP_METHODS.POST, `${HOSTNAME}${REST_URLS.ROLE}`, roleData)
        .then((res) => {
          if (res.message) {
            toast.error(res.message);
          } else {
            toast.success("Role added successfully");
            loadRoles();
            setShowAddRoleModal(false);
          }
        })
        .catch((err) => {
          console.error("Error adding role:", err);
        });
    }
  };

  const handleEditRole = (roleData) => {
    invokeApi(
      HTTP_METHODS.PUT,
      `${HOSTNAME}${REST_URLS.ROLE}/${roleData.id}`,
      roleData
    )
      .then((res) => {
        if (res.message) {
          toast.error(res.message);
        } else {
          toast.success("Role updated successfully");
          loadRoles();
          setShowEditRoleModal(false);
          setEditRole(null);
        }
      })
      .catch((err) => {
        console.error("Error updating role:", err);
      });
  };

  const handleDeleteRole = (roleId) => {
    invokeApi(HTTP_METHODS.DELETE, `${HOSTNAME}${REST_URLS.ROLE}/${roleId}`)
      .then(() => {
        loadRoles();
      })
      .catch((err) => {
        console.error("Error deleting role:", err);
      });
  };
  const lastItemRef = useCallback(
    (node) => {
      if (observer.current) observer.current.disconnect();
      observer.current = new IntersectionObserver((entries) => {
        if (
          entries[0].isIntersecting &&
          roleFilters.page < totalPages &&
          !isLoading
        ) {
          const nextPage = roleFilters.page + 1;
          setRoleFilters((prev) => ({ ...prev, page: nextPage }));
          loadRoles(nextPage, true);
        }
      });
      if (node) observer.current.observe(node);
    },
    [roleFilters.page, totalPages, isLoading]
  );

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
            onClick={() => setShowAddRoleModal(true)}
            className="flex items-center gap-2"
          >
            <Shield className="h-4 w-4" />
            Add Role
          </Button>
        )}
      </div>

      <Card ref={rolesContainerRef}>
        <CardHeader>
          <CardTitle>Role Management</CardTitle>
          <CardDescription>
            Manage user roles and their associated permissions
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {roles.map((roleDef, index) => {
              const enabledPermissions = Object.entries(
                roleDef.permissions || {}
              )
                .filter(([_, value]) => value !== "NULL")
                .map(([key]) => key);

              if (index + 1 === roles.length && roleFilters.page < totalPages) {
                return (
                  <div
                    ref={lastItemRef}
                    style={{
                      textAlign: "center",
                      padding: "10px",
                    }}
                  >
                    Loading...
                  </div>
                );
              } else {
                return (
                  <>
                    <Card key={roleDef.id}>
                      <CardContent className="p-4">
                        <div className="flex items-center justify-between mb-3">
                          <Badge className={getRoleColor(roleDef.name)}>
                            {roleDef.name}
                          </Badge>
                          <span className="text-sm text-gray-500">
                            {roleDef.userCount} users
                          </span>
                        </div>

                        <div className="space-y-2">
                          <p className="text-xs text-gray-500">
                            Key Permissions:
                          </p>
                          <div className="flex flex-wrap gap-1">
                            {enabledPermissions
                              .slice(0, 3)
                              .map((permission) => (
                                <Badge
                                  key={permission}
                                  variant="outline"
                                  className="text-xs"
                                >
                                  {formatPermission(permission)}
                                </Badge>
                              ))}
                            {enabledPermissions.length > 3 && (
                              <Badge variant="outline" className="text-xs">
                                +{enabledPermissions.length - 3} more
                              </Badge>
                            )}
                          </div>
                        </div>
                        {(hasPermission(
                          user,
                          APP_SECTIONS.SETTINGS,
                          USER_PERMISSIONS.WRITE
                        ) ||
                          hasPermission(
                            user,
                            APP_SECTIONS.SETTINGS,
                            USER_PERMISSIONS.ADMIN
                          )) && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="w-full mt-3"
                            onClick={() => {
                              setEditRole(roleDef);
                              setShowAddRoleModal(true);
                            }}
                          >
                            <Edit className="h-3 w-3 mr-2" />
                            Edit Role
                          </Button>
                        )}
                      </CardContent>
                    </Card>
                  </>
                );
              }
            })}
          </div>
        </CardContent>

        <AddRoleModal
          isOpen={showAddRoleModal}
          onClose={() => {
            setShowAddRoleModal(false);
            setEditRole(null);
          }}
          onSubmit={handleAddRole}
          role={editRole}
        />
      </Card>
    </div>
  );
}
