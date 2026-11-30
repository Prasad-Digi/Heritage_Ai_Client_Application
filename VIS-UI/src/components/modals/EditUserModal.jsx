import React, { useState, useEffect } from "react";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { Badge } from "../ui/badge";
import { invokeApi, HTTP_METHODS } from "../../utils/http-service";
import { HOSTNAME, REST_URLS } from "../../utils/endpoints";
import { formatPermission } from "../../utils/statusUtils";
import { CustomForm } from "../../core/custom-form";
import { userFields } from "../helpers/users-helper";
import { normalizeBranchName, useBranch } from "../../context/branch-context";

export function EditUserModal({ isOpen, onClose, user, onSubmit }) {
  const { branchMaster } = useBranch();
  const branchOptions = branchMaster.map((b) => ({
    value: b.name,
    label: b.name,
  }));
  const findMasterBranch = (name) =>
    branchMaster.find(
      (b) => normalizeBranchName(b.name) === normalizeBranchName(name)
    )?.name || "";
  const initialFormState = {
    name: "",
    email: "",
    role: "",
    department: "",
    permissions: [],
    phoneNumber: "",
    notes: "",
    code: "",
    branch: "",
    password: "", // optional update
  };

  const [formData, setFormData] = useState(initialFormState);
  const [roles, setRoles] = useState([]);
  const [loadingRoles, setLoadingRoles] = useState(false);
  const [departments, setDepartments] = useState([]);
  const [errors, setErrors] = useState({});

  // Load roles & departments
  useEffect(() => {
    if (isOpen) {
      fetchRoles();
      fetchDepts();
    }
  }, [isOpen]);

  // Prefill when editing
  useEffect(() => {
    if (user && isOpen) {
      setFormData({
        name: user.name || "",
        email: user.email || "",
        role: user.roleId?.id || "",
        department: user.department || "",
        permissions: user.permissions || [],
        phoneNumber: user.phoneNumber || "",
        notes: user.notes || "",
        code: user.code || "",
        branch: findMasterBranch(user.branch),
        password: "",
      });
    }
  }, [user, isOpen, departments]);

  const legacyBranch =
    user?.branch && !findMasterBranch(user.branch) && !formData.branch
      ? user.branch
      : "";

  const fetchRoles = async () => {
    try {
      setLoadingRoles(true);
      const res = await invokeApi(
        HTTP_METHODS.GET,
        `${HOSTNAME}${REST_URLS.ROLE}`,
        null,
        { limit: 100 }
      );
      if (Array.isArray(res.results)) {
        setRoles(res.results);
      } else {
        setRoles([]);
      }
    } catch (err) {
      console.error("Error fetching roles:", err);
      setRoles([]);
    } finally {
      setLoadingRoles(false);
    }
  };

  const fetchDepts = () => {
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.DEPARTMENT}`, null, {
      limit: 100,
    })
      .then((res) => {
        if (res.results) {
          const deptOptions = res.results.map((org) => ({
            value: org.id,
            label: org.name,
          }));
          setDepartments(deptOptions);
        }
      })
      .catch((err) => {
        console.error("Error fetching Departments:", err);
      });
  };

  // Handle role change → update permissions
  useEffect(() => {
    if (formData.role) {
      const selectedRole = roles.find((r) => r.id === formData.role);
      if (selectedRole) {
        const enabledPermissions = Object.entries(
          selectedRole.permissions || {}
        )
          .filter(([_, val]) => val && val !== "NULL")
          .map(([key]) => key);
        setFormData((prev) => ({
          ...prev,
          permissions: enabledPermissions,
        }));
      }
    }
  }, [formData.role, roles]);

  // Validation
  const validate = () => {
    const newErrors = {};
    if (!formData.name.trim()) newErrors.name = "Name is required";
    if (!formData.email.trim()) newErrors.email = "Email is required";
    if (!formData.role) newErrors.role = "Role is required";
    if (!formData.department) newErrors.department = "Department is required";
    if (!formData.code) newErrors.code = "Employee code is required";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validate()) return;

    const updatedUser = {
      name: formData.name,
      email: formData.email,
      roleId: formData.role,
      department: formData.department,
      phoneNumber: formData.phoneNumber,
      notes: formData.notes,
      code: formData.code,
    };

    if (formData.branch || !legacyBranch) {
      updatedUser.branch = formData.branch;
    }

    if (formData.password) {
      updatedUser.password = formData.password;
    }

    onSubmit(updatedUser, user.id);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit User</DialogTitle>
          <DialogDescription>
            Update user account details, role and permissions
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          <CustomForm
            fields={userFields(
              roles,
              loadingRoles,
              [],
              departments,
              branchOptions,
              legacyBranch
            )}
            formData={formData}
            setFormData={setFormData}
            errors={errors}
          />

          {/* Permissions */}
          {formData.permissions?.length > 0 && (
            <div className="space-y-3">
              <label className="font-medium">Permissions</label>
              <div className="flex flex-wrap gap-2">
                {formData.permissions.map((perm) => (
                  <Badge key={perm} variant="outline" className="text-xs">
                    {formatPermission(perm)}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">Update User</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
