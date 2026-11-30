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

export function IncidentSeverityModal({ isOpen, onClose, onSubmit, incident }) {
  const [formData, setFormData] = useState({
    severity: "",
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (incident) {
      setFormData({
        severity: incident.severity || "",
      });
    }
    setErrors({});
  }, [incident, isOpen]);

  // Form fields for organization
  const fields = [
    {
      name: "severity",
      label: "Priority",
      type: "select",
      required: true,
      options: [
        { value: "Low", label: "Low" },
        { value: "Medium", label: "Medium" },
        { value: "High", label: "High" },
        { value: "Critical", label: "Critical" },
      ],
      placeholder: "Select severity",
      colSpan: 2,
    },
  ];

  const validate = () => {
    const newErrors = {};
    if (!formData.severity.trim()) {
      newErrors.severity = "required";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = () => {
    if (!validate()) return;
    const orgData = { ...formData };
    if (incident?.incidentId) {
      orgData.incidentId = incident.incidentId;
    }
    onSubmit(orgData);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Update Incident Priority</DialogTitle>
          <DialogDescription>
            Update the severity of the incident.
          </DialogDescription>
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
            <Button onClick={handleSubmit}>Update Priority</Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
