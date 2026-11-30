import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Edit, Trash2, AlertTriangle, CheckCircle, Clock } from "lucide-react";
import {
  convertToCamelCaseFromUnderScore,
  getStatusColor,
  getStatusIcon,
} from "../../utils/statusUtils";
import moment from "moment";
// Incident columns config
export const incidentColumns = ({ userRole, navigate }) => {
  return [
    {
      key: "_id",
      header: "Incident ID",
      render: (incident) => (
        <button
          className="text-blue-600 hover:underline text-sm font-medium cursor-pointer"
          onClick={() => navigate(`/incidents/${incident._id}`)}
        >
          {incident._id}
        </button>
      ),
    },
    {
      key: "title",
      header: "Title",
      render: (incident) => (
        <span className="text-sm">{incident?.title || "—"}</span>
      ),
    },
    {
      key: "category",
      header: "Category",
      render: (incident) => (
        <span className="text-sm">
          {convertToCamelCaseFromUnderScore(incident?.category?.name) || "—"}
          <span className="text-sm text-red-800">
            {incident?.category?.parent &&
              ` (${convertToCamelCaseFromUnderScore(
                incident?.category?.parent?.name
              )})`}
          </span>
        </span>
      ),
    },
    {
      key: "severity",
      header: "Priority",
      render: (incident) => {
        let color =
          incident?.severity?.toLowerCase() === "high"
            ? "bg-red-100 text-red-600"
            : incident.severity === "medium"
            ? "bg-yellow-100 text-yellow-600"
            : "bg-green-100 text-green-600";

        return (
          <Badge className={`${color} capitalize text-xs`}>
            {incident?.severity}
          </Badge>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      render: (incident) => {
        const StatusIcon = getStatusIcon(incident?.status, "incident") || Clock;
        return (
          <Badge
            className={`${getStatusColor(
              incident?.status
            )} flex items-center gap-1 w-fit`}
          >
            <StatusIcon className="h-3 w-3" />
            <span className="capitalize">{incident?.status}</span>
          </Badge>
        );
      },
    },
    // {
    //   key: "reportedBy",
    //   header: "Reported By",
    //   render: (incident) => (
    //     <span className="text-sm">
    //       {incident.creationDetails?.reportedBy?.name || "System"}
    //     </span>
    //   ),
    // },
    {
      key: "occurredAt",
      header: "Reported On",
      render: (incident) => (
        <span className="">
          {moment(incident?.occurredAt).format("DD/MM/YYYY, hh:mm A") || "—"}
        </span>
      ),
    },
    {
      key: "currentStage",
      header: "Stage",
    },
    {
      key: "location",
      header: "Location",
      render: (incident) => (
        <span className="">{incident?.location || "—"}</span>
      ),
    },
  ];
};

export const unauthUsersColumns = ({ userRole, navigate }) => {
  return [
    {
      key: "_id",
      header: "Incident ID",
      render: (incident) => (
        <button
          className="text-blue-600 hover:underline text-sm font-medium cursor-pointer"
          onClick={() => navigate(`/unauth-access/${incident._id}`)}
        >
          {incident._id}
        </button>
      ),
    },
    {
      key: "category",
      header: "Category",
      render: (data) => <span>{data?.category?.name}</span>,
    },

    {
      key: "severity",
      header: "Priority",
      render: (incident) => {
        let color =
          incident?.severity?.toLowerCase() === "high"
            ? "bg-red-100 text-red-600"
            : incident.severity === "medium"
            ? "bg-yellow-100 text-yellow-600"
            : "bg-green-100 text-green-600";

        return (
          <Badge className={`${color} capitalize text-xs`}>
            {incident?.severity}
          </Badge>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      render: (incident) => {
        const StatusIcon = getStatusIcon(incident?.status, "incident") || Clock;
        return (
          <Badge
            className={`${getStatusColor(
              incident?.status
            )} flex items-center gap-1 w-fit`}
          >
            <StatusIcon className="h-3 w-3" />
            <span className="capitalize">{incident?.status}</span>
          </Badge>
        );
      },
    },
    // {
    //   key: "reportedBy",
    //   header: "Reported By",
    //   render: (incident) => (
    //     <span className="text-sm">
    //       {incident.creationDetails?.reportedBy?.name || "System"}
    //     </span>
    //   ),
    // },
    {
      key: "logTime",
      header: "Reported On",
      render: (incident) => (
        <span className="">
          {moment(incident?.logTime).format("DD/MM/YYYY, hh:mm A") || "—"}
        </span>
      ),
    },

    {
      key: "location",
      header: "Location",
      render: (incident) => (
        <span className="">{incident?.location || "—"}</span>
      ),
    },
  ];
};
// incident-helper.js
export const BASIC_INFO_FORM_CONFIG = [
  {
    name: "currentStage",
    type: "text",
    label: "Next Action",
    placeholder: "Stage",
    disabled: true,
  },
  {
    name: "category",
    type: "text",
    label: "Category",
    placeholder: "Category",
    disabled: true,
  },
  {
    name: "location",
    type: "text",
    label: "Location",
    placeholder: "Location",
    disabled: true,
  },
  {
    name: "camera",
    type: "text",
    label: "Related Camera",
    placeholder: "Camera",
    disabled: true,
  },
  {
    name: "description",
    type: "text",
    label: "Description",
    placeholder: "Description",
    disabled: true,
    colSpan: 2,
  },
  {
    name: "immediateActionTaken",
    type: "text",
    label: "Immediate Action Taken",
    placeholder: "Immediate Action",
    disabled: true,
  },
];
