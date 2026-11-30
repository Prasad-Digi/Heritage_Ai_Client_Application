import moment from "moment";
import {
  convertToCamelCaseFromUnderScore,
  getStatusColor,
  getStatusIcon,
} from "../../utils/statusUtils";
import { Badge } from "../ui/badge";
import { Eye } from "lucide-react";

export const unauthColumns = ({ userRole }) => {
  return [
    {
      key: "_id",
      header: "ID",
      render: (incident) => incident._id,
    },
    {
      key: "category",
      header: "Category",
      render: (incident) => (
        <span className="text-sm">
          {convertToCamelCaseFromUnderScore(incident?.category?.name) || "—"}
        </span>
      ),
    },
    {
      key: "camera",
      header: "Camera",
      render: (incident) => (
        <span className="text-sm">{incident?.camera?.name || "—"}</span>
      ),
    },
    {
      key: "location",
      header: "Location",
      render: (incident) => (
        <span className="text-sm">{incident?.location || "—"}</span>
      ),
    },
    {
      key: "occurredAt",
      header: "Reported On",
      render: (incident) => (
        <span className="">
          {moment(incident?.logTime).format("DD/MM/YYYY, hh:mm A") || "—"}
        </span>
      ),
    },

    {
      key: "evidenceVideos",
      header: "Evidences",
      render: (data, onClick) => {
        return (
          <div
            className="flex ml-2 items-center text-blue-800 hover:underline cursor-pointer"
            onClick={() => onClick(data, "EVIDENCES")}
          >
            <p className="mr-2">View</p>
            <Eye className="h-4 w-4" />
          </div>
        );
      },
    },
  ];
};
