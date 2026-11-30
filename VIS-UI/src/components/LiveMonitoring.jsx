import React, { useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./ui/card";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import {
  Monitor,
  Maximize,
  Volume2,
  AlertTriangle,
  Eye,
  Camera,
  MapPin,
  Clock,
} from "lucide-react";

export function LiveMonitoring({ userRole }) {
  const [viewMode, setViewMode] = useState("2x2");
  const [selectedSite, setSelectedSite] = useState("all");
  const [alertFilter, setAlertFilter] = useState("all");
  const [fullscreenCamera, setFullscreenCamera] = useState(null);

  const cameraFeeds = [
    {
      id: "CAM-001",
      name: "Main Entrance - East",
      location: "Building A - Level 1",
      status: "live",
      alerts: [
        { type: "Motion Detection", severity: "low", timestamp: "2 min ago" },
      ],
      thumbnail:
        "https://images.unsplash.com/photo-1497366216548-37526070297c?w=400&h=300&fit=crop",
    },
    {
      id: "CAM-003",
      name: "Parking Lot - North",
      location: "External - North Side",
      status: "live",
      alerts: [
        {
          type: "Unauthorized Vehicle",
          severity: "high",
          timestamp: "5 min ago",
        },
        { type: "Motion Detection", severity: "low", timestamp: "8 min ago" },
      ],
      thumbnail:
        "https://images.unsplash.com/photo-1506521781263-d8422e82f27a?w=400&h=300&fit=crop",
    },
    {
      id: "CAM-004",
      name: "Reception Desk",
      location: "Building A - Level 1",
      status: "recording",
      alerts: [],
      thumbnail:
        "https://images.unsplash.com/photo-1497366754035-f200968a6e72?w=400&h=300&fit=crop",
    },
    {
      id: "CAM-005",
      name: "Manufacturing Floor",
      location: "Building C - Level 2",
      status: "live",
      alerts: [
        { type: "PPE Violation", severity: "medium", timestamp: "1 min ago" },
      ],
      thumbnail:
        "https://images.unsplash.com/photo-1581094794329-c8112a89af12?w=400&h=300&fit=crop",
    },
    {
      id: "CAM-007",
      name: "Server Room Access",
      location: "Building B - Basement",
      status: "live",
      alerts: [],
      thumbnail:
        "https://images.unsplash.com/photo-1558618047-3c8c76ca7f73?w=400&h=300&fit=crop",
    },
    {
      id: "CAM-008",
      name: "Loading Dock",
      location: "Building C - Ground",
      status: "live",
      alerts: [
        {
          type: "Suspicious Activity",
          severity: "high",
          timestamp: "3 min ago",
        },
      ],
      thumbnail:
        "https://images.unsplash.com/photo-1586864387967-d02ef85d93e8?w=400&h=300&fit=crop",
    },
  ];

  const getGridClass = () => {
    switch (viewMode) {
      case "1x1":
        return "grid-cols-1";
      case "2x2":
        return "grid-cols-2";
      case "3x3":
        return "grid-cols-3";
      case "4x4":
        return "grid-cols-4";
      default:
        return "grid-cols-2";
    }
  };

  const getAlertBadgeColor = (severity) => {
    switch (severity) {
      case "high":
        return "bg-red-100 text-red-800 border-red-200";
      case "medium":
        return "bg-yellow-100 text-yellow-800 border-yellow-200";
      case "low":
        return "bg-blue-100 text-blue-800 border-blue-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case "live":
        return (
          <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></div>
        );
      case "recording":
        return <div className="w-2 h-2 bg-green-500 rounded-full"></div>;
      case "offline":
        return <div className="w-2 h-2 bg-gray-400 rounded-full"></div>;
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl text-gray-900 mb-2">Live Monitoring</h1>
          <p className="text-gray-600">
            Real-time surveillance and AI-powered threat detection
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="destructive" className="animate-pulse">
            <div className="w-2 h-2 bg-white rounded-full mr-2"></div>
            LIVE
          </Badge>
        </div>
      </div>

      {/* Controls */}
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Monitor className="h-5 w-5" />
                Camera Grid
              </CardTitle>
              <CardDescription>
                Monitor multiple camera feeds simultaneously
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Select value={viewMode} onValueChange={setViewMode}>
                <SelectTrigger className="w-20">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1x1">1×1</SelectItem>
                  <SelectItem value="2x2">2×2</SelectItem>
                  <SelectItem value="3x3">3×3</SelectItem>
                  <SelectItem value="4x4">4×4</SelectItem>
                </SelectContent>
              </Select>
              <Select value={selectedSite} onValueChange={setSelectedSite}>
                <SelectTrigger className="w-40">
                  <SelectValue placeholder="Site" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Sites</SelectItem>
                  <SelectItem value="corporate-hq">Corporate HQ</SelectItem>
                  <SelectItem value="factory">Factory</SelectItem>
                  <SelectItem value="warehouse">Warehouse</SelectItem>
                </SelectContent>
              </Select>
              <Select value={alertFilter} onValueChange={setAlertFilter}>
                <SelectTrigger className="w-32">
                  <SelectValue placeholder="Alerts" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Cameras</SelectItem>
                  <SelectItem value="with-alerts">With Alerts</SelectItem>
                  <SelectItem value="high-priority">High Priority</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className={`grid ${getGridClass()} gap-4`}>
            {cameraFeeds
              .slice(
                0,
                parseInt(viewMode.charAt(0)) * parseInt(viewMode.charAt(2))
              )
              .map((feed) => (
                <Card key={feed.id} className="relative overflow-hidden">
                  <div className="relative aspect-video bg-gray-900">
                    <img
                      src={feed.thumbnail}
                      alt={feed.name}
                      className="w-full h-full object-cover"
                    />

                    {/* Status Overlay */}
                    <div className="absolute top-2 left-2 flex items-center gap-2">
                      {getStatusIcon(feed.status)}
                      <span className="text-white text-xs bg-black bg-opacity-50 px-2 py-1 rounded">
                        {feed.status.toUpperCase()}
                      </span>
                    </div>

                    {/* Controls Overlay */}
                    <div className="absolute top-2 right-2 flex gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 w-6 p-0 bg-black bg-opacity-50 hover:bg-opacity-70"
                      >
                        <Volume2 className="h-3 w-3 text-white" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 w-6 p-0 bg-black bg-opacity-50 hover:bg-opacity-70"
                        onClick={() => setFullscreenCamera(feed.id)}
                      >
                        <Maximize className="h-3 w-3 text-white" />
                      </Button>
                    </div>

                    {/* Alert Overlay */}
                    {feed.alerts.length > 0 && (
                      <div className="absolute bottom-2 left-2 right-2">
                        <div className="bg-black bg-opacity-75 text-white p-2 rounded text-xs">
                          <div className="flex items-center gap-1 mb-1">
                            <AlertTriangle className="h-3 w-3 text-red-400" />
                            <span>AI Alert Detected</span>
                          </div>
                          {feed.alerts.slice(0, 1).map((alert, index) => (
                            <div
                              key={index}
                              className="flex items-center justify-between"
                            >
                              <span>{alert.type}</span>
                              <Badge
                                className={`text-xs ${getAlertBadgeColor(
                                  alert.severity
                                )}`}
                              >
                                {alert.severity}
                              </Badge>
                            </div>
                          ))}
                          {feed.alerts.length > 1 && (
                            <p className="text-gray-300">
                              +{feed.alerts.length - 1} more alerts
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Camera Info */}
                  <CardContent className="p-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-sm">{feed.name}</h4>
                        <p className="text-xs text-gray-500 flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          {feed.location}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setFullscreenCamera(feed.id)}
                      >
                        <Eye className="h-3 w-3" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
          </div>
        </CardContent>
      </Card>

      {/* Alert Summary */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5" />
            Active Alerts
          </CardTitle>
          <CardDescription>Real-time alerts from AI analysis</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {cameraFeeds.flatMap((feed) =>
              feed.alerts.map((alert, index) => (
                <div
                  key={`${feed.id}-${index}`}
                  className="flex items-center justify-between p-3 border border-gray-200 rounded-lg"
                >
                  <div className="flex items-center gap-3">
                    <Camera className="h-4 w-4 text-gray-400" />
                    <div>
                      <p className="text-sm">{alert.type}</p>
                      <p className="text-xs text-gray-500">
                        {feed.name} • {feed.location}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge className={getAlertBadgeColor(alert.severity)}>
                      {alert.severity}
                    </Badge>
                    <span className="text-xs text-gray-500 flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {alert.timestamp}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      {/* Fullscreen Overlay */}
      {fullscreenCamera && (
        <div className="fixed inset-0 bg-black bg-opacity-90 z-50 flex items-center justify-center">
          <div className="relative w-full h-full flex items-center justify-center m-10">
            <img
              src={
                cameraFeeds.find((c) => c.id === fullscreenCamera)?.thumbnail
              }
              alt="Fullscreen Camera"
              className="w-full h-full object-contain"
            />
            <Button
              size="lg"
              variant="ghost"
              className="absolute top-4 right-4 bg-white bg-opacity-20 hover:bg-opacity-40 text-white"
              onClick={() => setFullscreenCamera(null)}
            >
              ✕
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
