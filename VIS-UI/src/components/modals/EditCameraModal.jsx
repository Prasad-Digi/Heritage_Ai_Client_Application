import React, { useEffect, useState } from "react";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { CustomForm } from "../../core/custom-form";
import { normalizeBranchName, useBranch } from "../../context/branch-context";

export function EditCameraModal({ isOpen, onClose, camera, onSubmit }) {
  const { branchMaster } = useBranch();
  const branchOptions = branchMaster.map((b) => ({
    value: b.name,
    label: b.name,
  }));
  const [formData, setFormData] = useState(null);
  const [errors, setErrors] = useState({});

  const findMasterBranch = (name) =>
    branchMaster.find(
      (b) => normalizeBranchName(b.name) === normalizeBranchName(name)
    )?.name || "";

  useEffect(() => {
    if (camera) {
      setFormData({
        ...camera,
        branch: findMasterBranch(camera.branch),
        floor: camera.floor || "",
        block: camera.block || "",
        tags: camera.tags || [],
        newTag: "",
      });
      setErrors({});
    }
  }, [camera]);

  if (!formData) return null;

  const legacyBranch =
    camera?.branch && !findMasterBranch(camera.branch) && !formData.branch
      ? camera.branch
      : "";

  const handleSubmit = (e) => {
    const newErrors = {};
    fields.forEach((field) => {
      if (field.required && !formData[field.name]) {
        newErrors[field.name] = `${field.label} is required`;
      }
    });
    setErrors(newErrors);

    if (Object.keys(newErrors).length > 0) return;

    const nextBranch = formData.branch;
    const originalBranch = (camera?.branch || "").trim();
    if (
      nextBranch.toLowerCase() !== originalBranch.toLowerCase() &&
      originalBranch
    ) {
      const confirmed = window.confirm(
        `This camera will move to "${nextBranch}". Its incidents and attendance data will appear under the new branch.`
      );
      if (!confirmed) return;
    }

    const updatedCamera = {
      ...formData,
      branch: nextBranch,
      tags: formData.tags,
    };

    onSubmit(updatedCamera);
  };

  const addTag = () => {
    if (
      formData.newTag.trim() &&
      !formData.tags.includes(formData.newTag.trim())
    ) {
      setFormData((prev) => ({
        ...prev,
        tags: [...prev.tags, prev.newTag.trim()],
        newTag: "",
      }));
    }
  };

  const removeTag = (tagToRemove) => {
    setFormData((prev) => ({
      ...prev,
      tags: prev.tags.filter((tag) => tag !== tagToRemove),
    }));
  };

  const handleKeyPress = (e) => {
    if (
      e.key === "Enter" &&
      e.target === document.querySelector('input[placeholder="Add tag..."]')
    ) {
      e.preventDefault();
      addTag();
    }
  };

  // ✅ Form fields definition for CustomForm
  const fields = [
    {
      name: "branch",
      label: "Branch",
      type: "select",
      required: true,
      options: branchOptions,
      placeholder: branchOptions.length ? "Select branch" : "No branches available",
      disabled: !branchOptions.length,
      helpText: legacyBranch
        ? `Current branch "${legacyBranch}" is not registered. Select one from the list.`
        : !branchOptions.length
        ? "Create a branch under Administration > Branch first"
        : undefined,
    },
    {
      name: "site",
      label: "Site",
      type: "select",
      required: true,
      options: [
        { label: "Corporate HQ", value: "corporate-hq" },
        { label: "Factory", value: "factory" },
        { label: "Warehouse", value: "warehouse" },
        { label: "Branch Office", value: "branch-office" },
      ],
    },
    { name: "name", label: "Camera Name", type: "text", required: true },
    { name: "location", label: "Location", type: "text", required: true },
    {
      name: "floor",
      label: "Floor",
      type: "text",
      required: true,
      placeholder: "Ground Floor",
    },
    {
      name: "block",
      label: "Block",
      type: "text",
      required: true,
      placeholder: "A Block",
    },
    // {
    //   name: "site",
    //   label: "Site",
    //   type: "select",
    //   required: true,
    //   options: [
    //     { label: "Corporate HQ", value: "corporate-hq" },
    //     { label: "Factory", value: "factory" },
    //     { label: "Warehouse", value: "warehouse" },
    //     { label: "Branch Office", value: "branch-office" },
    //   ],
    // },
    {
      name: "cameraType",
      label: "Camera Type",
      type: "select",
      required: true,
      options: [
        { label: "Dome Camera", value: "dome" },
        { label: "Bullet Camera", value: "bullet" },
        { label: "PTZ Camera", value: "ptz" },
        { label: "Indoor Camera", value: "indoor" },
        { label: "Outdoor Camera", value: "outdoor" },
      ],
    },
    {
      name: "resolution",
      label: "Resolution",
      type: "select",
      required: true,
      options: [
        { label: "720p HD", value: "720p" },
        { label: "1080p Full HD", value: "1080p" },
        { label: "4K Ultra HD", value: "4K" },
        { label: "8K", value: "8K" },
      ],
    },
    { name: "ipAddress", label: "IP Address", type: "text", required: true },
    { name: "rtspPort", label: "RTSP Port", type: "text" },
    {
      name: "status",
      label: "Status",
      type: "select",
      required: true,
      colSpan: 2,
      options: [
        { label: "Online", value: "online" },
        { label: "Offline", value: "offline" },
        { label: "Maintenance", value: "maintenance" },
      ],
    },
    { name: "credentials.userName", label: "Username", type: "text" },
    { name: "credentials.password", label: "Password", type: "password" },
  ];

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit Camera</DialogTitle>
          <DialogDescription>Update camera details</DialogDescription>
        </DialogHeader>
        <CustomForm
          fields={fields}
          formData={formData}
          setFormData={setFormData}
          errors={errors}
        />

        {/* Tags Section */}
        <div className="space-y-2">
          <label className="text-sm font-medium">Tags</label>
          <div className="flex gap-2 mb-2">
            <input
              value={formData.newTag}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, newTag: e.target.value }))
              }
              placeholder="Add tag..."
              onKeyPress={handleKeyPress}
              className="border rounded px-3 py-2 w-full"
            />
            <Button type="button" onClick={addTag} variant="outline">
              Add
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {formData.tags?.map((tag) => (
              <Badge
                key={tag}
                variant="secondary"
                className="flex items-center gap-1"
              >
                {tag}
                <button
                  type="button"
                  onClick={() => removeTag(tag)}
                  className="ml-1 hover:text-red-600"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            ))}
          </div>
        </div>

        {/* Footer */}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" onClick={handleSubmit}>
            Update Camera
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
