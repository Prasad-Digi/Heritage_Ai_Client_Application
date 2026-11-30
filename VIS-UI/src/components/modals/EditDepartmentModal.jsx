import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { Button } from "../ui/button";
import { CustomForm } from "../../core/custom-form";

export function EditDepartmentModal({
  isOpen,
  onClose,
  department,
  onSubmit,
  users,
}) {
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    hod: "",
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (department) {
      setFormData({
        name: department.name || "",
        description: department.description || "",
        hod: department.hod?.id || "",
      });
    }
  }, [department]);

  const fields = [
    {
      name: "name",
      label: "Department Name",
      type: "text",
      required: true,
      placeholder: "Enter department name",
    },
    {
      name: "description",
      label: "Description",
      type: "text",
      required: true,
      placeholder: "Enter description",
    },
    {
      name: "hod",
      label: "Head of Department (HOD)",
      type: "select",
      required: true,
      options: users.map((u) => ({
        value: u.id,
        label: u.name,
      })),
      placeholder: "Select HOD",
    },
  ];

  const validate = () => {
    const newErrors = {};
    if (!formData.name.trim()) newErrors.name = "Department name is required";
    if (!formData.description.trim())
      newErrors.description = "Description is required";
    if (!formData.hod) newErrors.hod = "HOD is required";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validate()) return;
    onSubmit({ ...formData, id: department.id });
    onClose();
    setErrors({});
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit Department</DialogTitle>
          <DialogDescription>
            Update department details and HOD assignment.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-6">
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
            <Button type="submit">Update Department</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
