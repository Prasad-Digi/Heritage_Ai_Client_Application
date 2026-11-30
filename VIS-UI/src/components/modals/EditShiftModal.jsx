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
import { CustomForm } from "../../core/custom-form";
import { shiftFields } from "../helpers/shift-helper";

export function EditShiftModal({
  isOpen,
  onClose,
  onSubmit,

  shift,
}) {
  const initialFormState = {
    shiftName: "",
    department: "",
    startTime: "",
    endTime: "",
    users: [],
  };

  const [formData, setFormData] = useState(initialFormState);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen && shift) {
      setFormData({
        shiftName: shift.name || "",
        startTime: shift.startTime || "",
        endTime: shift.endTime || "",
        delayTimeInMinutes: shift?.delayTimeInMinutes || "",
      });
      setErrors({});
    }
  }, [isOpen, shift]);

  // Validation
  const validate = () => {
    const newErrors = {};

    if (!formData.shiftName?.trim()) {
      newErrors.shiftName = "Shift name is required";
    }

    if (!formData.startTime) {
      newErrors.startTime = "Start time is required";
    }

    if (!formData.endTime) {
      newErrors.endTime = "End time is required";
    }

    // Validate time logic
    // if (formData.startTime && formData.endTime) {
    //   const startTime = new Date(`1970-01-01T${formData.startTime}:00`);
    //   const endTime = new Date(`1970-01-01T${formData.endTime}:00`);

    //   if (startTime >= endTime) {
    //     newErrors.endTime = "End time must be after start time";
    //   }
    // }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = () => {
    if (!validate()) return;

    setIsSubmitting(true);

    try {
      const shiftData = {
        id: shift?._id,
        name: formData.shiftName,

        startTime: formData.startTime,
        endTime: formData.endTime,
      };
      if (formData?.delayTimeInMinutes) {
        shiftData["delayTimeInMinutes"] = formData?.delayTimeInMinutes;
      }
      onSubmit(shiftData, shift?._id);
      onClose();
    } catch (error) {
      console.error("Error submitting shift:", error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    if (!isSubmitting) {
      onClose();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit Shift</DialogTitle>
          <DialogDescription>
            Update shift schedule for a department
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          <CustomForm
            fields={shiftFields()}
            formData={formData}
            setFormData={setFormData}
            errors={errors}
            rowCols={2}
          />

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={handleClose}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button onClick={handleSubmit}>
              {isSubmitting ? "Updating..." : "Update Shift"}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
