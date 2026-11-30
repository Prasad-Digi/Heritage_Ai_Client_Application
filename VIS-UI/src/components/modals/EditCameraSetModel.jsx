import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Badge } from "../ui/badge";
import { Search, X } from "lucide-react";

export function EditCameraSetModal({
  isOpen,
  onClose,
  onSubmit,
  cameraSet,
  cameras,
}) {
  const [formData, setFormData] = useState({
    id: "",
    name: "",
    entry: [],
    exit: [],
  });
  const [errors, setErrors] = useState({});
  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState("entry");

  useEffect(() => {
    if (cameraSet && isOpen) {
      setFormData({
        id: cameraSet.id,
        name: cameraSet.name || "",
        entry: Array.isArray(cameraSet.entry)
          ? cameraSet.entry.map((c) => (typeof c === "object" ? c.id : c))
          : [],
        exit: Array.isArray(cameraSet.exit)
          ? cameraSet.exit.map((c) => (typeof c === "object" ? c.id : c))
          : [],
      });
    }
  }, [cameraSet, isOpen]);

  // Memoize camera map for O(1) lookups
  const cameraMap = useMemo(() => {
    const map = new Map();
    cameras.forEach((camera) => map.set(camera.id, camera));
    return map;
  }, [cameras]);

  // Memoize filtered cameras
  const filteredCameras = useMemo(() => {
    if (!searchTerm.trim()) return cameras;
    const search = searchTerm.toLowerCase();
    return cameras.filter(
      (camera) =>
        camera.name?.toLowerCase().includes(search) ||
        camera.location?.toLowerCase().includes(search)
    );
  }, [cameras, searchTerm]);

  // Convert arrays to Sets for O(1) lookup
  const entrySet = useMemo(() => new Set(formData.entry), [formData.entry]);
  const exitSet = useMemo(() => new Set(formData.exit), [formData.exit]);

  const validate = useCallback(() => {
    const newErrors = {};
    if (!formData.name.trim()) newErrors.name = "Camera set name is required";
    if (formData.entry.length === 0)
      newErrors.entry = "At least one entry camera is required";
    if (formData.exit.length === 0)
      newErrors.exit = "At least one exit camera is required";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }, [formData]);

  const handleSubmit = useCallback(() => {
    if (!validate()) return;
    onSubmit(formData);
    handleCloseModal();
  }, [formData, validate, onSubmit]);

  const handleCameraToggle = useCallback((cameraId, type) => {
    setFormData((prev) => {
      const cameras = prev[type];
      if (cameras.includes(cameraId)) {
        return {
          ...prev,
          [type]: cameras.filter((id) => id !== cameraId),
        };
      } else {
        return {
          ...prev,
          [type]: [...cameras, cameraId],
        };
      }
    });
  }, []);

  const getCameraName = useCallback(
    (cameraId) => {
      return cameraMap.get(cameraId)?.name || cameraId;
    },
    [cameraMap]
  );

  const handleCloseModal = useCallback(() => {
    setFormData({ id: "", name: "", entry: [], exit: [] });
    setErrors({});
    setSearchTerm("");
    setActiveTab("entry");
    onClose();
  }, [onClose]);

  // Show only first 100 cameras for performance
  const displayCameras = useMemo(() => {
    return filteredCameras.slice(0, 100);
  }, [filteredCameras]);

  const hasMoreCameras = filteredCameras.length > 100;

  return (
    <Dialog open={isOpen} onOpenChange={handleCloseModal}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit Camera Set</DialogTitle>
          <DialogDescription>
            Update camera set and modify entry and exit cameras.
            {cameras.length > 0 && ` (${cameras.length} cameras available)`}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-6">
          <div className="space-y-2">
            <Label htmlFor="name">
              Camera Set Name <span className="text-red-500">*</span>
            </Label>
            <Input
              id="name"
              value={formData.name}
              onChange={(e) =>
                setFormData({ ...formData, name: e.target.value })
              }
              placeholder="Enter camera set name"
            />
            {errors.name && (
              <p className="text-sm text-red-500">{errors.name}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Entry Cameras ({formData.entry.length})</Label>
              <div className="border rounded-md p-2 min-h-[60px] max-h-[100px] overflow-y-auto bg-gray-50">
                {formData.entry.length === 0 ? (
                  <p className="text-sm text-gray-400">
                    No entry cameras selected
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {formData.entry.map((cameraId) => (
                      <Badge
                        key={cameraId}
                        variant="secondary"
                        className="text-xs flex items-center gap-1"
                      >
                        <span className="max-w-[120px] truncate">
                          {getCameraName(cameraId)}
                        </span>
                        <X
                          className="h-3 w-3 cursor-pointer hover:text-red-600"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCameraToggle(cameraId, "entry");
                          }}
                        />
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
              {errors.entry && (
                <p className="text-sm text-red-500">{errors.entry}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label>Exit Cameras ({formData.exit.length})</Label>
              <div className="border rounded-md p-2 min-h-[60px] max-h-[100px] overflow-y-auto bg-gray-50">
                {formData.exit.length === 0 ? (
                  <p className="text-sm text-gray-400">
                    No exit cameras selected
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {formData.exit.map((cameraId) => (
                      <Badge
                        key={cameraId}
                        variant="secondary"
                        className="text-xs flex items-center gap-1"
                      >
                        <span className="max-w-[120px] truncate">
                          {getCameraName(cameraId)}
                        </span>
                        <X
                          className="h-3 w-3 cursor-pointer hover:text-red-600"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCameraToggle(cameraId, "exit");
                          }}
                        />
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
              {errors.exit && (
                <p className="text-sm text-red-500">{errors.exit}</p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex border-b">
              <button
                type="button"
                className={`px-4 py-2 font-medium transition-colors ${
                  activeTab === "entry"
                    ? "border-b-2 border-blue-500 text-blue-600"
                    : "text-gray-500 hover:text-gray-700"
                }`}
                onClick={() => setActiveTab("entry")}
              >
                Select Entry Cameras
              </button>
              <button
                type="button"
                className={`px-4 py-2 font-medium transition-colors ${
                  activeTab === "exit"
                    ? "border-b-2 border-blue-500 text-blue-600"
                    : "text-gray-500 hover:text-gray-700"
                }`}
                onClick={() => setActiveTab("exit")}
              >
                Select Exit Cameras
              </button>
            </div>

            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                placeholder="Search cameras by name or location..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
              {searchTerm && (
                <div className="absolute right-3 top-1/2 transform -translate-y-1/2 text-xs text-gray-500">
                  {filteredCameras.length} found
                </div>
              )}
            </div>

            <div className="border rounded-md max-h-[280px] overflow-y-auto">
              {displayCameras.length === 0 ? (
                <p className="text-center text-gray-400 py-8">
                  {searchTerm
                    ? "No cameras match your search"
                    : "No cameras available"}
                </p>
              ) : (
                <>
                  <div className="divide-y">
                    {displayCameras.map((camera) => {
                      const isSelected =
                        activeTab === "entry"
                          ? entrySet.has(camera.id)
                          : exitSet.has(camera.id);
                      return (
                        <div
                          key={camera.id}
                          className={`p-3 cursor-pointer hover:bg-gray-50 flex items-center justify-between transition-colors ${
                            isSelected ? "bg-blue-50" : ""
                          }`}
                          onClick={() =>
                            handleCameraToggle(camera.id, activeTab)
                          }
                        >
                          <div className="flex items-center gap-3 flex-1 min-w-0">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => {}}
                              className="h-4 w-4 flex-shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="font-medium text-sm truncate">
                                {camera.name}
                              </p>
                              {camera.location && (
                                <p className="text-xs text-gray-500 truncate">
                                  {camera.location}
                                </p>
                              )}
                            </div>
                          </div>
                          {isSelected && (
                            <Badge
                              variant="default"
                              className="text-xs ml-2 flex-shrink-0"
                            >
                              {activeTab === "entry" ? "Entry" : "Exit"}
                            </Badge>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {hasMoreCameras && (
                    <div className="p-3 text-center text-sm text-gray-500 bg-gray-50 border-t">
                      Showing first 100 cameras. Use search to find more.
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={handleCloseModal}>
            Cancel
          </Button>
          <Button type="button" onClick={handleSubmit}>
            Update Camera Set
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
