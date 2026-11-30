import React, { useEffect, useState } from "react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Edit, Building2 } from "lucide-react";
import {
  APP_SECTIONS,
  USER_PERMISSIONS,
  hasPermission,
} from "../../utils/statusUtils";
import { HTTP_METHODS, invokeApi } from "../../utils/http-service";
import { HOSTNAME, REST_URLS } from "../../utils/endpoints";
import { toast } from "../ui/toast";
import { AddOrganizationModal } from "../modals/AddOrganisationModel";

export function OrganizationsTab({ user }) {
  const [organizations, setOrganizations] = useState({ results: [] });
  const [orgFilters, setOrgFilters] = useState({
    page: 1,
    limit: 100,
    sortBy: "-createdAt",
  });
  const [showAddOrgModal, setShowAddOrgModal] = useState(false);
  const [editOrg, setEditOrg] = useState(null);

  const loadOrganizations = (filters = orgFilters) => {
    const params = Object.fromEntries(
      Object.entries(filters).filter(
        ([, value]) => value !== "" && value !== null
      )
    );
    invokeApi(
      HTTP_METHODS.GET,
      `${HOSTNAME}${REST_URLS.ORGANIZATION}`,
      null,
      params
    )
      .then((res) => {
        if (!res.message) {
          setOrganizations(res);
        }
      })
      .catch((err) => {
        console.error("Error fetching organizations:", err);
      });
  };

  useEffect(() => {
    loadOrganizations(orgFilters);
  }, [orgFilters]);

  const handleAddOrganization = (orgData) => {
    if (orgData.id) {
      handleEditOrganization(orgData);
    } else {
      invokeApi(
        HTTP_METHODS.POST,
        `${HOSTNAME}${REST_URLS.ORGANIZATION}`,
        orgData
      )
        .then((res) => {
          if (res.message) {
            toast.error(res.message);
          } else {
            toast.success("Organization added successfully");
            loadOrganizations();
            setShowAddOrgModal(false);
          }
        })
        .catch((err) => {
          console.error("Error adding organization:", err);
        });
    }
  };

  const handleEditOrganization = (orgData) => {
    invokeApi(
      HTTP_METHODS.PUT,
      `${HOSTNAME}${REST_URLS.ORGANIZATION}/${orgData.id}`,
      orgData
    )
      .then((res) => {
        if (res.message) {
          toast.error(res.message);
        } else {
          toast.success("Organization updated successfully");
          loadOrganizations();
          setShowAddOrgModal(false);
          setEditOrg(null);
        }
      })
      .catch((err) => {
        console.error("Error updating organization:", err);
      });
  };

  const handleDeleteOrganization = (orgId) => {
    invokeApi(
      HTTP_METHODS.DELETE,
      `${HOSTNAME}${REST_URLS.ORGANIZATION}/${orgId}`
    )
      .then(() => {
        loadOrganizations();
      })
      .catch((err) => {
        console.error("Error deleting organization:", err);
      });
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
            onClick={() => {
              setEditOrg(null);
              setShowAddOrgModal(true);
            }}
            className="flex items-center gap-2"
          >
            <Building2 className="h-4 w-4" />
            Add Organization
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Organization Management</CardTitle>
          <CardDescription>
            Manage organizations within the system
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {organizations?.results.map((org) => (
              <Card key={org.id}>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between mb-3">
                    <Badge variant="outline">{org.name}</Badge>
                  </div>

                  <p className="text-sm text-gray-600 mb-3">
                    {org.description || "No description provided."}
                  </p>

                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full"
                    onClick={() => {
                      setEditOrg(org);
                      setShowAddOrgModal(true);
                    }}
                  >
                    <Edit className="h-3 w-3 mr-2" />
                    Edit Organization
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </CardContent>

        <AddOrganizationModal
          isOpen={showAddOrgModal}
          onClose={() => setShowAddOrgModal(false)}
          onSubmit={handleAddOrganization}
          organization={editOrg}
        />
      </Card>
    </div>
  );
}
