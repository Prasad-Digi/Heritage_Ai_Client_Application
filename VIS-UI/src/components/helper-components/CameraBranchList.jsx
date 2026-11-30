import React from "react";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Building2, Camera, ChevronRight } from "lucide-react";

export function CameraBranchList({ branchGroups, onSelectBranch }) {
  if (branchGroups.length === 0) {
    return (
      <div className="text-center py-10 text-sm text-gray-500">
        No cameras match the current search/filter.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {branchGroups.map((group) => (
        <Card
          key={group.branch}
          className="cursor-pointer hover:shadow-md transition-shadow"
          onClick={() => onSelectBranch(group.branch)}
        >
          <CardContent className="p-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-gray-100">
                  <Building2 className="h-4 w-4 text-gray-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-900">{group.branch}</p>
                  <p className="text-xs text-gray-500 flex items-center gap-1">
                    <Camera className="h-3 w-3" />
                    {group.cameras.length} camera
                    {group.cameras.length !== 1 ? "s" : ""}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-gray-400 mt-2" />
            </div>
            <div className="flex flex-wrap gap-1 mt-3">
              {group.online > 0 && (
                <Badge className="bg-green-100 text-green-700 border-transparent">
                  {group.online} online
                </Badge>
              )}
              {group.offline > 0 && (
                <Badge className="bg-red-100 text-red-700 border-transparent">
                  {group.offline} offline
                </Badge>
              )}
              {group.maintenance > 0 && (
                <Badge className="bg-yellow-100 text-yellow-700 border-transparent">
                  {group.maintenance} maintenance
                </Badge>
              )}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export default CameraBranchList;
