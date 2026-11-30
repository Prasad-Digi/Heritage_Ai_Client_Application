import React, { useEffect, useMemo, useState } from "react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Search, Plus, Edit, Trash2, AlertCircle } from "lucide-react";
import CommonTable from "../ui/custom-table";
import { BranchModal } from "../modals/BranchModal";
import { toast } from "../ui/toast";
import { HTTP_METHODS, invokeApi } from "../../utils/http-service";
import { HOSTNAME, REST_URLS } from "../../utils/endpoints";
import {
  APP_SECTIONS,
  hasPermission,
  USER_PERMISSIONS,
} from "../../utils/statusUtils";
import { normalizeBranchName, useBranch } from "../../context/branch-context";

export default function BranchMaster({ user }) {
  const {
    branches: cameraBranches,
    branchMaster,
    refetchBranchMaster,
    refetchCameras,
  } = useBranch();
  const [branches, setBranches] = useState({});
  const [filters, setFilters] = useState({
    page: 1,
    limit: 10,
    search: "",
    sortBy: "name",
  });
  const [modalBranch, setModalBranch] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const canAdmin = hasPermission(
    user,
    APP_SECTIONS.SETTINGS,
    USER_PERMISSIONS.ADMIN
  );

  const loadBranches = (params = filters) => {
    const query = Object.fromEntries(
      Object.entries(params).filter(([, value]) => value !== "" && value !== null)
    );
    setIsLoading(true);
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.BRANCH}`, null, query)
      .then((res) => {
        if (!res.message) setBranches(res);
      })
      .catch(() => setBranches({ results: [] }))
      .finally(() => setIsLoading(false));
  };

  useEffect(() => {
    if (filters.search === "") {
      loadBranches(filters);
      return;
    }
    const handler = setTimeout(() => loadBranches(filters), 500);
    return () => clearTimeout(handler);
    // eslint-disable-next-line
  }, [filters.search]);

  const refreshAll = () => {
    loadBranches();
    refetchBranchMaster();
  };

  const cameraCountByBranch = useMemo(() => {
    const map = new Map();
    cameraBranches.forEach((b) => map.set(normalizeBranchName(b.name), b.count));
    return map;
  }, [cameraBranches]);

  const unregisteredBranches = useMemo(() => {
    const known = new Set(branchMaster.map((b) => normalizeBranchName(b.name)));
    return cameraBranches
      .filter((b) => !known.has(normalizeBranchName(b.name)))
      .map((b) => b.name);
  }, [cameraBranches, branchMaster]);

  const handleResponse = (res, successMessage) => {
    if (res?.message) {
      toast.error(res.message);
      return false;
    }
    toast.success(successMessage);
    refreshAll();
    return true;
  };

  const handleSubmit = (data) => {
    const isEdit = !!data.id;
    const { id, ...body } = data;
    invokeApi(
      isEdit ? HTTP_METHODS.PUT : HTTP_METHODS.POST,
      `${HOSTNAME}${REST_URLS.BRANCH}${isEdit ? `/${id}` : ""}`,
      body
    )
      .then((res) => {
        const ok = handleResponse(
          res,
          `Branch "${body.name}" ${isEdit ? "updated" : "created"}`
        );
        if (ok) {
          setShowModal(false);
          setModalBranch(null);
          if (isEdit) refetchCameras();
        }
      })
      .catch(() => toast.error("Failed to save branch. Please try again."));
  };

  const handleDelete = (branch) => {
    if (!window.confirm(`Delete branch "${branch.name}"?`)) return;
    invokeApi(HTTP_METHODS.DELETE, `${HOSTNAME}${REST_URLS.BRANCH}/${branch.id}`)
      .then((res) => handleResponse(res, `Branch "${branch.name}" deleted`))
      .catch(() => toast.error("Failed to delete branch. Please try again."));
  };

  const handleImport = () => {
    invokeApi(
      HTTP_METHODS.POST,
      `${HOSTNAME}${REST_URLS.SYNC_BRANCHES_FROM_CAMERAS}`
    )
      .then((res) =>
        handleResponse(
          res,
          `Imported ${res?.created?.length || 0} branch(es) from cameras`
        )
      )
      .catch(() => toast.error("Failed to import branches."));
  };

  const columns = [
    {
      key: "name",
      header: "Branch Name",
      render: (branch) => <span>{branch.name}</span>,
    },
    {
      key: "description",
      header: "Description",
      render: (branch) => <span>{branch.description || "-"}</span>,
    },
    {
      key: "cameras",
      header: "Cameras",
      render: (branch) => (
        <span>{cameraCountByBranch.get(normalizeBranchName(branch.name)) || 0}</span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (branch) => (
        <div className="flex gap-1">
          <Button
            size="sm"
            variant="ghost"
            disabled={!canAdmin}
            onClick={() => {
              setModalBranch(branch);
              setShowModal(true);
            }}
          >
            <Edit className="h-3 w-3" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-red-600"
            disabled={!canAdmin}
            onClick={() => handleDelete(branch)}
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
        {canAdmin && (
          <Button
            onClick={() => {
              setModalBranch(null);
              setShowModal(true);
            }}
            className="flex items-center gap-2"
          >
            <Plus className="h-4 w-4" />
            Add Branch
          </Button>
        )}
      </div>

      {canAdmin && unregisteredBranches.length > 0 && (
        <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4">
          <div className="flex items-start gap-2 text-sm text-amber-800">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>
              {unregisteredBranches.length} branch name(s) used by existing
              cameras are not in the branch master:{" "}
              <strong>{unregisteredBranches.join(", ")}</strong>
            </span>
          </div>
          <Button size="sm" variant="outline" onClick={handleImport}>
            Import from cameras
          </Button>
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
            <div>
              <CardTitle>Branch Management</CardTitle>
              <CardDescription>
                Branches available for assignment when adding or editing cameras
              </CardDescription>
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                placeholder="Search branches..."
                value={filters.search}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    search: e.target.value,
                    page: 1,
                  }))
                }
                className="pl-10 w-64"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <CommonTable
            columns={columns}
            data={branches?.results || []}
            pageCount={branches?.totalPages || 1}
            onChange={(page) => {
              const next = { ...filters, page };
              setFilters(next);
              loadBranches(next);
            }}
            isLoading={isLoading}
          />
        </CardContent>
      </Card>

      <BranchModal
        isOpen={showModal}
        branch={modalBranch}
        onClose={() => {
          setShowModal(false);
          setModalBranch(null);
        }}
        onSubmit={handleSubmit}
      />
    </div>
  );
}
