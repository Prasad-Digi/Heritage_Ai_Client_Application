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

export function EditIncidentModal({ isOpen, onClose, incident, onSubmit }) {
  const [formData, setFormData] = useState(null);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (incident) {
      setFormData({
        ...incident,
      });
    }
  }, [incident]);

  if (!formData) return null;

  // ✅ Define fields for CustomForm
  const fields = [
    {
      name: "title",
      label: "Title",
      type: "text",
      required: true,
      placeholder: "Enter incident title",
    },
    {
      name: "location",
      label: "Location",
      type: "text",
      required: true,
      placeholder: "Enter location",
    },
    {
      name: "description",
      label: "Description",
      type: "textarea",
      required: true,
      placeholder: "Enter incident description",
      colSpan: 2,
    },
    {
      name: "immediateActionTaken",
      label: "Immediate Action Taken",
      type: "textarea",
      placeholder: "Describe immediate actions taken",
      colSpan: 2,
    },
  ];

  const validateForm = () => {
    const newErrors = {};
    fields.forEach((field) => {
      if (field.required && !formData[field.name]) {
        newErrors[field.name] = `${field.label} is required`;
      }
    });
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e) => {
    if (!validateForm()) return;

    const updatedIncident = {
      title: formData.title,
      location: formData.location,
      description: formData.description,
      immediateActionTaken: formData.immediateActionTaken,
    };
    console.log(updatedIncident);
    onSubmit({ data: updatedIncident });
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit Incident</DialogTitle>
          <DialogDescription>Update incident details</DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          <CustomForm
            fields={fields}
            formData={formData}
            setFormData={setFormData}
            errors={errors}
            rowCols={1}
          />

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={handleSubmit}>Update Incident</Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
