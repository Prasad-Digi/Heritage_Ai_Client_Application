import React, { useEffect, useState } from "react";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { CustomForm } from "../../core/custom-form";
import { APP_SECTIONS, USER_PERMISSIONS } from "../../utils/statusUtils";

const permissionLevels = [
  { value: USER_PERMISSIONS.READ, label: "Read" },
  { value: USER_PERMISSIONS.WRITE, label: "Write" },
  { value: USER_PERMISSIONS.ADMIN, label: "Admin" },
];

export function AddRoleModal({ isOpen, onClose, onSubmit, role }) {
  const defaultPermissions = Object.keys(APP_SECTIONS).reduce((acc, key) => {
    acc[APP_SECTIONS[key]] = USER_PERMISSIONS.NULL;
    return acc;
  }, {});

  const [formData, setFormData] = useState({
    name: "",
    permissions: { ...defaultPermissions },
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (role) {
      setFormData({
        name: role.name || "",
        permissions: { ...defaultPermissions, ...role.permissions },
      });
    } else {
      setFormData({
        name: "",
        permissions: { ...defaultPermissions },
      });
    }
    setErrors({});
  }, [role, isOpen]);

  // Only use CustomForm for role name
  const fields = [
    {
      name: "name",
      label: "Role Name",
      type: "text",
      required: true,
      placeholder: "Enter role name (e.g., Admin, HR)",
      colSpan: 1,
    },
  ];

  // Handle role name change
  const handleFormChange = (name, value) => {
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  // Handle section checkbox toggle
  const handleSectionToggle = (section) => {
    setFormData((prev) => ({
      ...prev,
      permissions: {
        ...prev.permissions,
        [section]:
          prev.permissions[section] === USER_PERMISSIONS.NULL
            ? USER_PERMISSIONS.READ
            : USER_PERMISSIONS.NULL,
      },
    }));
  };

  // Handle permission radio change
  const handlePermissionChange = (section, value) => {
    setFormData((prev) => ({
      ...prev,
      permissions: { ...prev.permissions, [section]: value },
    }));
  };
  const validate = () => {
    const newErrors = {};
    if (!formData.name.trim()) {
      newErrors.name = "Role name is required";
    }
    const hasPermission = Object.values(formData.permissions).some(
      (perm) => perm !== USER_PERMISSIONS.NULL
    );
    if (!hasPermission) {
      newErrors.permissions = "Select at least one section and permission";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = () => {
    if (!validate()) return;
    const roleData = {
      name: formData.name,
      permissions: formData.permissions,
    };
    if (role?.id) {
      roleData.id = role.id;
    }
    onSubmit(roleData);
    onClose();
  };
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{role ? "Edit Role" : "Add New Role"}</DialogTitle>
          <DialogDescription>
            {role
              ? "Update the role and its permissions."
              : "Define a new role with specific permissions for each section."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-6">
          <CustomForm
            fields={fields}
            formData={{ name: formData.name }}
            setFormData={setFormData}
            errors={errors}
            rowCols={1}
          />
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              {Object.keys(APP_SECTIONS).map((key) => {
                const section = APP_SECTIONS[key];
                const checked =
                  formData.permissions[section] !== USER_PERMISSIONS.NULL;
                return (
                  <div key={section} className="">
                    <label className="flex items-center gap-2 font-medium">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleSectionToggle(section)}
                      />
                      {section[0].toUpperCase() + section.slice(1)}
                    </label>
                    {checked && (
                      <div className="mt-2 flex gap-4">
                        {permissionLevels.map((perm) => (
                          <label
                            key={perm.value}
                            className="flex items-center gap-1"
                          >
                            <input
                              type="radio"
                              name={`perm-${section}`}
                              value={perm.value}
                              checked={
                                formData.permissions[section] === perm.value
                              }
                              onChange={() =>
                                handlePermissionChange(section, perm.value)
                              }
                            />
                            {perm.label}
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {errors.permissions && (
              <p className="text-red-500 text-sm">{errors.permissions}</p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={handleSubmit}>
              {role ? "Update Role" : "Create Role"}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
