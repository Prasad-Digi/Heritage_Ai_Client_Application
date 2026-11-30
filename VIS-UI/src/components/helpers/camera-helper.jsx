import {
  Camera,
  Plus,
  Search,
  Edit,
  Trash2,
  Settings,
  MapPin,
  CheckCircle,
  WifiOff,
  AlertCircle,
} from "lucide-react";
import {
  APP_SECTIONS,
  getStatusColor,
  getStatusIcon,
  hasPermission,
  USER_PERMISSIONS,
} from "../../utils/statusUtils";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";

export const cameraHeaders = ({ user }) => [
  {
    key: "name",
    header: "Camera",
    render: (camera) => (
      <div className="flex items-center gap-3">
        <Camera className="h-4 w-4 text-gray-400" />
        <p className="text-sm">{camera.name}</p>
      </div>
    ),
  },
  {
    key: "location",
    header: "Location",
    render: (camera) => (
      <div className="flex items-center gap-1">
        <MapPin className="h-3 w-3 text-gray-400" />
        <div>
          <p className="text-sm">{camera.location}</p>
          <p className="text-xs text-gray-500">
            Floor: {camera.floor || "-"} · Block: {camera.block || "-"}
          </p>
          <p className="text-xs text-gray-400">{camera.site}</p>
        </div>
      </div>
    ),
  },
  {
    key: "status",
    header: "Status",
    render: (camera) => {
      const StatusIcon = getStatusIcon(camera.status, "camera");
      return (
        <>
          <Badge
            className={`${getStatusColor(
              camera.status
            )} flex items-center gap-1 w-fit`}
          >
            <StatusIcon className="h-3 w-3" />
            <span className="capitalize">{camera.status}</span>
          </Badge>
          <p className="text-xs text-gray-500 mt-1">{camera.lastSeen}</p>
        </>
      );
    },
  },
  {
    key: "cameraType",
    header: "Type",
    render: (c) => <span className="text-sm capitalize">{c.cameraType}</span>,
  },
  {
    key: "resolution",
    header: "Resolution",
    render: (c) => <span className="text-sm">{c.resolution}</span>,
  },

  {
    key: "tags",
    header: "Tags",
    render: (c) => (
      <div className="flex flex-wrap gap-1">
        {c.tags.slice(0, 2).map((tag) => (
          <Badge key={tag} variant="outline" className="text-xs">
            {tag}
          </Badge>
        ))}
        {c.tags.length > 2 && (
          <Badge variant="outline" className="text-xs">
            +{c.tags.length - 2}
          </Badge>
        )}
      </div>
    ),
  },
  {
    key: "actions",
    header: "Actions",
    render: (camera, onClick) => (
      <div className="flex gap-1">
        <>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              onClick(camera, "EDIT");
            }}
            disabled={
              !hasPermission(
                user,
                APP_SECTIONS.CAMERAS,
                USER_PERMISSIONS.ADMIN
              ) &&
              !hasPermission(user, APP_SECTIONS.CAMERAS, USER_PERMISSIONS.WRITE)
            }
          >
            <Edit className="h-3 w-3" />
          </Button>
          {/* <Button
            size="sm"
            variant="ghost"
            onClick={() => onClick(camera, "DELETE")}
            disabled={
              !hasPermission(
                user,
                APP_SECTIONS.CAMERAS,
                USER_PERMISSIONS.ADMIN
              ) &&
              !hasPermission(user, APP_SECTIONS.CAMERAS, USER_PERMISSIONS.WRITE)
            }
          >
            <Trash2 className="h-3 w-3 text-red-500" />
          </Button> */}
        </>
      </div>
    ),
  },
];
