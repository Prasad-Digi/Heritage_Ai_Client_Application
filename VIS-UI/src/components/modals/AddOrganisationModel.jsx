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

export function AddOrganizationModal({
  isOpen,
  onClose,
  onSubmit,
  organization,
}) {
  const [formData, setFormData] = useState({
    name: "",
    description: "",
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (organization) {
      setFormData({
        name: organization.name || "",
        description: organization.description || "",
      });
    } else {
      setFormData({
        name: "",
        description: "",
      });
    }
    setErrors({});
  }, [organization, isOpen]);

  // Form fields for organization
  const fields = [
    {
      name: "name",
      label: "Organization Name",
      type: "text",
      required: true,
      placeholder: "Enter organization name",
      colSpan: 1,
    },
    {
      name: "description",
      label: "Description",
      type: "textarea",
      required: false,
      placeholder: "Enter a short description",
      colSpan: 1,
    },
  ];

  const validate = () => {
    const newErrors = {};
    if (!formData.name.trim()) {
      newErrors.name = "Organization name is required";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = () => {
    if (!validate()) return;
    const orgData = { ...formData };
    if (organization?.id) {
      orgData.id = organization.id;
    }
    onSubmit(orgData);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {organization ? "Edit Organization" : "Add New Organization"}
          </DialogTitle>
          <DialogDescription>
            {organization
              ? "Update the organization's details."
              : "Provide details to create a new organization."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          <CustomForm
            fields={fields}
            formData={formData}
            setFormData={setFormData}
            errors={errors}
          />

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={handleSubmit}>
              {organization ? "Update Organization" : "Create Organization"}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
