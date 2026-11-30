import React, { useState, useEffect } from "react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import { Textarea } from "../ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { Badge } from "../ui/badge";
import { X } from "lucide-react";
import { invokeApi, HTTP_METHODS } from "../../utils/http-service";
import { HOSTNAME, REST_URLS } from "../../utils/endpoints";

export function ReportIncidentModal({ isOpen, onClose, onSubmit, userRole }) {
  const [formData, setFormData] = useState({
    title: "",
    type: "",
    severity: "",
    location: "",
    description: "",
    assignee: "",
    tags: [],
    newTag: "",
    cameraId: "",
    witnesses: "",
    immediateAction: "",
  });

  const [users, setUsers] = useState([]);
  const [cameras, setCameras] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [loadingCameras, setLoadingCameras] = useState(false);

  useEffect(() => {
    if (isOpen) {
      fetchUsers();
      fetchCameras();
    }
  }, [isOpen]);

  const fetchUsers = async () => {
    try {
      setLoadingUsers(true);
      const res = await invokeApi(
        HTTP_METHODS.GET,
        `${HOSTNAME}${REST_URLS.USER}`,
        null,
        { limit: 100 }
      );
      if (Array.isArray(res.results)) {
        setUsers(res.results);
      }
    } catch (err) {
      console.error("Error fetching users:", err);
    } finally {
      setLoadingUsers(false);
    }
  };

  const fetchCameras = async () => {
    try {
      setLoadingCameras(true);
      const res = await invokeApi(
        HTTP_METHODS.GET,
        `${HOSTNAME}${REST_URLS.CAMERA}`,
        null,
        { limit: 100 }
      );
      if (Array.isArray(res.results)) {
        setCameras(res.results);
      }
    } catch (err) {
      console.error("Error fetching cameras:", err);
    } finally {
      setLoadingCameras(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const incidentData = {
      title: formData.title,
      type: formData.type,
      severity: formData.severity,
      location: formData.location,
      assignee: formData.assignee,
      description: formData.description,
      tags: formData.tags,
      relatedCamera: formData.cameraId,
      witness: formData.witnesses,
      immediateActionTaken: formData.immediateAction,
    };
    onSubmit(incidentData);
    onClose();
    resetForm();
  };

  const resetForm = () => {
    setFormData({
      title: "",
      type: "",
      severity: "",
      location: "",
      description: "",
      assignee: "",
      tags: [],
      newTag: "",
      cameraId: "",
      witnesses: "",
      immediateAction: "",
    });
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

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Report New Incident</DialogTitle>
          <DialogDescription>
            Create a detailed incident report for investigation and tracking
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Title */}
          <div className="space-y-2">
            <Label htmlFor="title">Incident Title *</Label>
            <Input
              id="title"
              value={formData.title}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, title: e.target.value }))
              }
              placeholder="Brief description of the incident"
              required
            />
          </div>

          {/* Type + Severity */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="type">Incident Type *</Label>
              <Select
                value={formData.type}
                onValueChange={(value) =>
                  setFormData((prev) => ({ ...prev, type: value }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="security">Security Breach</SelectItem>
                  <SelectItem value="safety">Safety Violation</SelectItem>
                  <SelectItem value="compliance">Compliance Issue</SelectItem>
                  <SelectItem value="technical">Technical Problem</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="severity">Severity *</Label>
              <Select
                value={formData.severity}
                onValueChange={(value) =>
                  setFormData((prev) => ({ ...prev, severity: value }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select severity" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="critical">Critical</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Location + Assignee */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="location">Location *</Label>
              <Input
                id="location"
                value={formData.location}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, location: e.target.value }))
                }
                placeholder="Building A - Level 1"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="assignee">Assign To</Label>
              <Select
                value={formData.assignee}
                onValueChange={(value) =>
                  setFormData((prev) => ({ ...prev, assignee: value }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select assignee" />
                </SelectTrigger>
                <SelectContent>
                  {loadingUsers ? (
                    <SelectItem value="loading" disabled>
                      Loading users...
                    </SelectItem>
                  ) : (
                    users.map((user) => (
                      <SelectItem key={user.id} value={user.id}>
                        {user.name} ({user.roleId?.name || "No Role"})
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Description */}
          <div className="space-y-2">
            <Label htmlFor="description">Detailed Description *</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  description: e.target.value,
                }))
              }
              placeholder="Provide a detailed description..."
              rows={4}
              required
            />
          </div>

          {/* Camera + Witnesses */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="cameraId">Related Camera</Label>
              <Select
                value={formData.cameraId}
                onValueChange={(value) =>
                  setFormData((prev) => ({ ...prev, cameraId: value }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select camera" />
                </SelectTrigger>
                <SelectContent>
                  {loadingCameras ? (
                    <SelectItem value="loading" disabled>
                      Loading cameras...
                    </SelectItem>
                  ) : (
                    cameras.map((cam) => (
                      <SelectItem key={cam.id} value={cam.id}>
                        {cam.name || cam.cameraId} - {cam.location || "Unknown"}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="witnesses">Witnesses</Label>
              <Input
                id="witnesses"
                value={formData.witnesses}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    witnesses: e.target.value,
                  }))
                }
                placeholder="Names of any witnesses"
              />
            </div>
          </div>

          {/* Immediate Action */}
          <div className="space-y-2">
            <Label htmlFor="immediateAction">Immediate Action Taken</Label>
            <Textarea
              id="immediateAction"
              value={formData.immediateAction}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  immediateAction: e.target.value,
                }))
              }
              placeholder="Describe any immediate actions taken..."
              rows={3}
            />
          </div>

          {/* Tags */}
          <div className="space-y-2">
            <Label>Tags</Label>
            <div className="flex gap-2 mb-2">
              <Input
                value={formData.newTag}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, newTag: e.target.value }))
                }
                placeholder="Add tag..."
                onKeyPress={handleKeyPress}
              />
              <Button type="button" onClick={addTag} variant="outline">
                Add
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {formData.tags.map((tag) => (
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
            <Button type="submit">Report Incident</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
