import { useEffect, useState } from "react";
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
import { Label } from "../ui/label";
import { Input } from "../ui/input";
import { Badge } from "../ui/badge";
import { X } from "lucide-react";
import { normalizeBranchName, useBranch } from "../../context/branch-context";
export function AddCameraModal({ isOpen, onClose, onSubmit }) {
  const { branchMaster, selectedBranch } = useBranch();
  const branchOptions = branchMaster.map((b) => ({
    value: b.name,
    label: b.name,
  }));
  const defaultBranch =
    branchMaster.find(
      (b) => normalizeBranchName(b.name) === normalizeBranchName(selectedBranch)
    )?.name || "";
  const fields = [
    {
      name: "branch",
      label: "Branch",
      type: "select",
      required: true,
      options: branchOptions,
      placeholder: branchOptions.length ? "Select branch" : "No branches available",
      disabled: !branchOptions.length,
      helpText: !branchOptions.length
        ? "Create a branch under Administration > Branch first"
        : undefined,
    },
    {
      name: "site",
      label: "Site",
      type: "select",
      required: true,
      options: [
        { value: "corporate-hq", label: "Corporate HQ" },
        { value: "factory", label: "Factory" },
        { value: "warehouse", label: "Warehouse" },
        { value: "branch-office", label: "Branch Office" },
      ],
    },
    {
      name: "name",
      label: "Camera Name",
      type: "text",
      required: true,
      placeholder: "Main Entrance Camera",
    },
    {
      name: "location",
      label: "Location",
      type: "text",
      required: true,
      placeholder: "ER Main Entrance",
    },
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
    //     { value: "corporate-hq", label: "Corporate HQ" },
    //     { value: "factory", label: "Factory" },
    //     { value: "warehouse", label: "Warehouse" },
    //     { value: "branch-office", label: "Branch Office" },
    //   ],
    // },
    {
      name: "cameraType",
      label: "Camera Type",
      type: "select",
      required: true,
      options: [
        { value: "dome", label: "Dome Camera" },
        { value: "bullet", label: "Bullet Camera" },
        { value: "ptz", label: "PTZ Camera" },
        { value: "indoor", label: "Indoor Camera" },
        { value: "outdoor", label: "Outdoor Camera" },
      ],
    },
    {
      name: "resolution",
      label: "Resolution",
      type: "select",
      required: true,
      options: [
        { value: "720p", label: "720p HD" },
        { value: "1080p", label: "1080p Full HD" },
        { value: "4K", label: "4K Ultra HD" },
        { value: "8K", label: "8K" },
      ],
    },
    {
      name: "ipAddress",
      label: "IP Address",
      type: "text",
      required: true,
      placeholder: "192.168.1.100",
    },
    { name: "rtspPort", label: "RTSP Port", type: "text", placeholder: "554" },
    {
      name: "status",
      label: "Status",
      type: "select",
      required: true,
      colSpan: 2,
      options: [
        { value: "online", label: "Online" },
        { value: "offline", label: "Offline" },
        { value: "maintenance", label: "Maintenance" },
      ],
    },
    { name: "userName", label: "Username", type: "text", placeholder: "admin" },
    {
      name: "password",
      label: "Password",
      type: "password",
      placeholder: "••••••••",
    },
  ];

  const [formData, setFormData] = useState({
    branch: defaultBranch,
    floor: "",
    block: "",
    rtspPort: "554",
    newTag: "",
    tags: [],
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (isOpen) {
      setFormData((prev) => ({ ...prev, branch: defaultBranch }));
    }
  }, [isOpen, defaultBranch]);

  const handleSubmit = () => {
    const newErrors = {};
    fields.forEach((field) => {
      if (field.required && !formData[field.name]) {
        newErrors[field.name] = `${field.label} is required`;
      }
    });
    setErrors(newErrors);

    if (Object.keys(newErrors).length === 0) {
      onSubmit({
        ...formData,
        credentials: {
          userName: formData.userName,
          password: formData.password,
        },
      });
      onClose();
    }
  };
  const removeTag = (tagToRemove) => {
    setFormData((prev) => ({
      ...prev,
      tags: prev.tags.filter((tag) => tag !== tagToRemove),
    }));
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
  const handleKeyPress = (e) => {
    if (
      e.key === "Enter" &&
      e.target === document.querySelector('input[placeholder="Add tag..."]')
    ) {
      e.preventDefault();
      addTag();
    }
  };
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add New Camera</DialogTitle>
          <DialogDescription>
            Configure a new security camera for your surveillance network
          </DialogDescription>
        </DialogHeader>

        <CustomForm
          fields={fields}
          formData={formData}
          setFormData={setFormData}
          errors={errors}
        />
        <div className="space-y-2">
          {" "}
          <Label>Tags</Label>{" "}
          <div className="flex gap-2 mb-2">
            {" "}
            <Input
              value={formData.newTag}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, newTag: e.target.value }))
              }
              placeholder="Add tag..."
              onKeyPress={handleKeyPress}
            />{" "}
            <Button type="button" onClick={addTag} variant="outline">
              {" "}
              Add{" "}
            </Button>{" "}
          </div>{" "}
          <div className="flex flex-wrap gap-2">
            {" "}
            {formData.tags.map((tag) => (
              <Badge
                key={tag}
                variant="secondary"
                className="flex items-center gap-1"
              >
                {" "}
                {tag}{" "}
                <button
                  type="button"
                  onClick={() => removeTag(tag)}
                  className="ml-1 hover:text-red-600"
                >
                  {" "}
                  <X className="h-3 w-3" />{" "}
                </button>{" "}
              </Badge>
            ))}{" "}
          </div>{" "}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" onClick={handleSubmit}>
            Add Camera
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
