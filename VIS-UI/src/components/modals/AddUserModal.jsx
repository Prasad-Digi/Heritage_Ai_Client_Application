import React, { useState, useEffect, useContext } from "react";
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
import { UserContext } from "../../context";
import { normalizeBranchName, useBranch } from "../../context/branch-context";
export function AddUserModal({ isOpen, onClose, onSubmit }) {
  const { branchMaster, selectedBranch } = useBranch();
  const branchOptions = branchMaster.map((b) => ({
    value: b.name,
    label: b.name,
  }));
  const defaultBranch =
    branchMaster.find(
      (b) => normalizeBranchName(b.name) === normalizeBranchName(selectedBranch)
    )?.name || "";
  const initialFormState = {
    name: "",
    email: "",
    role: "",
    department: "",
    permissions: [],
    sendWelcomeEmail: true,
    requirePasswordChange: true,
    temporaryPassword: "",
    phoneNumber: "",
    notes: "",
    orgId: "",
    code: "",
    branch: "",
  };

  const [formData, setFormData] = useState(initialFormState);
  const [roles, setRoles] = useState([]);
  const [loadingRoles, setLoadingRoles] = useState(false);
  const [errors, setErrors] = useState({});
  const [orgs, setOrgs] = useState([]);
  const [departments, setDepartments] = useState([]);
  const { user } = useContext(UserContext);
  useEffect(() => {
    if (isOpen) {
      fetchRoles();
      fetchOrgs();
      fetchDepts();
      setFormData((prev) => ({ ...prev, branch: prev.branch || defaultBranch }));
    } else {
      resetForm(); // reset when closing
    }
  }, [isOpen]);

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
  const fetchOrgs = () => {
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.ORGANIZATION}`, null, {
      limit: 100,
    })
      .then((res) => {
        if (res.results) {
          const orgOptions = res.results.map((org) => ({
            value: org.id,
            label: org.name,
          }));
          setOrgs(orgOptions);
        }
      })
      .catch((err) => {
        console.error("Error fetching organizations:", err);
      });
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
  const handleFormChange = () => {
    const selectedRole = roles.find((r) => r.id === formData?.role);
    const enabledPermissions = Object.entries(selectedRole?.permissions || {})
      .filter(([_, val]) => val && val !== "NULL")
      .map(([key]) => key);

    setFormData((prev) => ({
      ...prev,
      permissions: enabledPermissions,
    }));
  };

  // Checkbox handlers
  const handleCheckboxChange = (name, checked) => {
    setFormData((prev) => ({
      ...prev,
      [name]: !!checked,
    }));
  };

  const generateTempPassword = () => {
    const chars = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    let password = "";
    for (let i = 0; i < 12; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setFormData((prev) => ({ ...prev, temporaryPassword: password }));
  };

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

    const userData = {
      name: formData.name,
      email: formData.email,
      roleId: formData.role,
      department: formData.department,
      phoneNumber: formData.phoneNumber,
      notes: formData.notes,
      password: formData.temporaryPassword,
      sendWelcomeEmail: formData.sendWelcomeEmail,
      requirePasswordChange: formData.requirePasswordChange,
      orgId: user.orgId,
      code: formData.code,
      branch: formData.branch,
    };

    onSubmit(userData);
    resetForm();
    onClose();
  };

  const resetForm = () => {
    setFormData(initialFormState);
    setErrors({});
  };
  useEffect(() => {
    if (formData?.role) {
      handleFormChange();
    }
  }, [formData?.role]);

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add New User</DialogTitle>
          <DialogDescription>
            Create a new user account with appropriate role and permissions
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          <CustomForm
            fields={userFields(
              roles,
              loadingRoles,
              orgs,
              departments,
              branchOptions
            )}
            formData={formData}
            setFormData={setFormData}
            errors={errors}
          />

          {/* Show Permissions */}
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

          {/* Account Settings */}
          <div className="space-y-3">
            <label className="font-medium">Account Settings</label>
            <div className="flex items-center space-x-2">
              <input
                type="checkbox"
                id="sendWelcomeEmail"
                checked={formData.sendWelcomeEmail}
                onChange={(e) =>
                  handleCheckboxChange("sendWelcomeEmail", e.target.checked)
                }
              />
              <label htmlFor="sendWelcomeEmail" className="text-sm">
                Send welcome email with login instructions
              </label>
            </div>
            <div className="flex items-center space-x-2">
              <input
                type="checkbox"
                id="requirePasswordChange"
                checked={formData.requirePasswordChange}
                onChange={(e) =>
                  handleCheckboxChange(
                    "requirePasswordChange",
                    e.target.checked
                  )
                }
              />
              <label htmlFor="requirePasswordChange" className="text-sm">
                Require password change on first login
              </label>
            </div>
          </div>

          {/* Temporary Password Generator */}
          <div className="flex gap-2 items-center">
            <Button
              type="button"
              onClick={generateTempPassword}
              variant="outline"
            >
              Generate Temporary Password
            </Button>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">Create User</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
