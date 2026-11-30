import React, { useEffect, useState } from "react";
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

const EMPTY_FORM = { name: "", description: "" };

export function BranchModal({ isOpen, onClose, onSubmit, branch }) {
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const isEdit = !!branch;

  useEffect(() => {
    if (!isOpen) return;
    setFormData(
      branch
        ? { name: branch.name || "", description: branch.description || "" }
        : EMPTY_FORM
    );
    setErrors({});
  }, [isOpen, branch]);

  const fields = [
    {
      name: "name",
      label: "Branch Name",
      type: "text",
      required: true,
      colSpan: 2,
      placeholder: "e.g. Chennai",
    },
    {
      name: "description",
      label: "Description",
      type: "textarea",
      colSpan: 2,
      placeholder: "Optional",
    },
  ];

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setErrors({ name: "Branch name is required" });
      return;
    }
    onSubmit({
      ...(isEdit && { id: branch.id }),
      name: formData.name.trim(),
      description: formData.description.trim(),
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit Branch" : "Add Branch"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Renaming a branch also updates every camera assigned to it."
              : "Branches created here are the only options available when adding or editing a camera."}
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
            <Button type="submit">
              {isEdit ? "Update Branch" : "Create Branch"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
