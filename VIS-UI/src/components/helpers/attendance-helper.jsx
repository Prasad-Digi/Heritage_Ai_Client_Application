import {
  MapPin,
  Eye,
  CameraIcon,
  ImageDown,
  ImageIcon,
  EyeIcon,
} from "lucide-react";
import { getStatusColor, getStatusIcon } from "../../utils/statusUtils";
import { Badge } from "../ui/badge";
import moment from "moment";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
export const attendanceColumns = () => [
  {
    key: "userName",
    header: "User Name",
    render: (record) => (
      <div>
        <p className="text-sm">{record.userName}</p>
      </div>
    ),
  },
  {
    key: "department",
    header: "Department",
    render: (record) => record?.department?.name || "-",
  },
  {
    key: "shift",
    header: "Shift",
    render: (record) => record?.shiftId?.name || "-",
  },

  {
    key: "checkInTime",
    header: "Check In",
    render: (record) =>
      record.checkInTime ? (
        <p>{moment(record.checkInTime).format("hh:mm A")}</p>
      ) : (
        "-"
      ),
  },
  {
    key: "checkOutTime",
    header: "Check Out",
    render: (record) =>
      record.checkOutTime ? (
        <p>{moment(record.checkOutTime).format("hh:mm A")}</p>
      ) : (
        "-"
      ),
  },

  {
    key: "checkInsAndOuts",
    header: "In/Out History",
    render: (record, onClick) => (
      <div
        className="flex ml-2 items-center text-blue-800 hover:underline cursor-pointer"
        onClick={() => onClick(record, "HISTORY")}
      >
        <p className="mr-2">View</p>
        <Eye className="h-4 w-4" />
      </div>
    ),
  },
  {
    key: "status",
    header: "Status",
    render: (record) => {
      const StatusIcon = getStatusIcon(
        record.status?.toLowerCase(),
        "attendance"
      );
      return (
        <Badge
          className={`${getStatusColor(
            record.status?.toLowerCase()
          )} flex items-center gap-1 w-fit`}
        >
          <StatusIcon className="h-3 w-3" />
          <span className="capitalize">{record.status?.toLowerCase()}</span>
        </Badge>
      );
    },
  },
  {
    key: "location",
    header: "Location",
    render: (record) => (
      <div className="flex items-center gap-1">
        <MapPin className="h-3 w-3 text-gray-400" />
        <span className="text-sm">{record.location || "Main Entrance"}</span>
      </div>
    ),
  },
];

export const logsColumns = () => [
  {
    key: "userId.name",
    header: "User Name",
    render: (record) => (
      <div>
        <p className="text-sm">{record?.userId?.name || "-"}</p>
      </div>
    ),
  },

  {
    key: "logType",
    header: "Type",
    render: (record) => (
      <span className="text-sm font-medium">{record?.logType || "-"}</span>
    ),
  },
  {
    key: "logDate",
    header: "Date",
    render: (record) => (
      <div>
        <p>{moment(record?.logTime).format("DD-MM-YYYY")}</p>
      </div>
    ),
  },
  {
    key: "logTime",
    header: "Time",
    render: (record) => (
      <div>
        <p>{moment(record?.logTime).format("hh:mm A")}</p>
      </div>
    ),
  },
  {
    key: "location",
    header: "Location",
    render: (record) => (
      <div className="flex items-center gap-1">
        <MapPin className="h-3 w-3 text-gray-400" />
        <span className="text-sm">{record?.location || "-"}</span>
      </div>
    ),
  },
  {
    key: "cameraId",
    header: "Related Camera",
    render: (record) => (
      <div className="flex items-center gap-1">
        <CameraIcon className="h-3 w-3 text-gray-400" />
        <span className="text-sm">{record?.cameraId?.name || "-"}</span>
      </div>
    ),
  },
  {
    key: "ipAddress",
    header: "IP Address",
    render: (record) => (
      <div className="flex items-center gap-1">
        <span className="text-sm">{record?.cameraId?.ipAddress || "-"}</span>
      </div>
    ),
  },
  {
    key: "evidenceImage",
    header: "Captured Image",
    render: (record) => (
      <div className="flex items-center gap-1 justify-center">
        {record?.evidenceImage && record?.evidenceImage?.startsWith("http") ? (
          <Tooltip>
            <TooltipTrigger>
              <EyeIcon
                className="h-6 w-6 text-blue-800 cursor-pointer"
                onClick={() => {
                  window.open(record?.evidenceImage, "_blank");
                }}
              />
            </TooltipTrigger>
            <TooltipContent
              onClick={() => {
                window.open(record?.evidenceImage, "_blank");
              }}
              className="p-1"
            >
              <img
                src={record?.evidenceImage}
                alt="Snapshot"
                className="w-48 h-48 object-cover"
              />
            </TooltipContent>
          </Tooltip>
        ) : (
          "N/A"
        )}
      </div>
    ),
  },
];
