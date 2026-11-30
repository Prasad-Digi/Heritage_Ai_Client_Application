import React from "react";
import { Badge } from "../ui/badge";
import CommonTable from "../ui/custom-table";
import { cameraHeaders } from "../helpers/camera-helper";

export function CameraBlockDetail({
  floorGroups,
  selectedFloor,
  onSelectFloor,
  cameras,
  user,
  onClick,
}) {
  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm text-gray-600 mb-2">Floors</p>
        <div className="flex flex-wrap gap-2">
          {floorGroups.map((group) => {
            const isActive = selectedFloor === group.floor;
            return (
              <Badge
                key={group.floor}
                variant={isActive ? "default" : "outline"}
                className="cursor-pointer px-3 py-1.5 text-sm"
                onClick={() => onSelectFloor(isActive ? null : group.floor)}
              >
                {group.floor} · {group.cameras.length}
              </Badge>
            );
          })}
        </div>
      </div>

      <CommonTable
        columns={cameraHeaders({ user })}
        data={cameras}
        onClick={onClick}
      />
    </div>
  );
}

export default CameraBlockDetail;
