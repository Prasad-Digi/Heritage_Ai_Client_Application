import React from "react";
import { useNavigate } from "react-router-dom";
import { Eye } from "lucide-react";
import LocationDrilldown from "./LocationDrilldown";
import { INCIDENT_CAMERA_FIELD } from "../helpers/incident-aggregation";

const ACCENT = "#6366F1";

const IncidentLocationDrilldown = ({
  incidents,
  initialBlockKey,
  initialFloorKey,
  cameraLookup,
  onExit,
}) => {
  const navigate = useNavigate();

  return (
    <LocationDrilldown
      incidents={incidents}
      initialBlockKey={initialBlockKey}
      initialFloorKey={initialFloorKey}
      onExit={onExit}
      accent={ACCENT}
      cameraField={INCIDENT_CAMERA_FIELD}
      cameraLookup={cameraLookup}
      dateField="createdAt"
      action={{
        label: "View",
        icon: Eye,
        onAction: (incident) => navigate(`/incidents/${incident._id}`),
      }}
    />
  );
};

export default IncidentLocationDrilldown;
