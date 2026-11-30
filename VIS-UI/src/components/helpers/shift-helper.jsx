import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Edit, Trash2, Users } from "lucide-react";
import {
  APP_SECTIONS,
  USER_PERMISSIONS,
  hasPermission,
} from "../../utils/statusUtils";
import moment from "moment/moment";

// Form fields for shift creation/editing
export const shiftFields = () => [
  {
    name: "shiftName",
    label: "Shift Name",
    type: "text",
    placeholder: "Enter shift name",
    required: true,
    colSpan: 1,
  },

  {
    name: "startTime",
    label: "Start Time",
    type: "time",
    placeholder: "Select start time",
    required: true,
    colSpan: 1,
  },
  {
    name: "endTime",
    label: "End Time",
    type: "time",
    placeholder: "Select end time",
    required: true,
    colSpan: 1,
  },
  {
    name: "delayTimeInMinutes",
    label: "Delay Time (In minutes)",
    type: "number",
    placeholder: "Enter Shift delay time",
    colSpan: 1,
  },
];

// Table columns for shift display
export const shiftColumns = (user) => {
  const canEdit =
    hasPermission(user, APP_SECTIONS.SETTINGS, USER_PERMISSIONS.WRITE) ||
    hasPermission(user, APP_SECTIONS.SETTINGS, USER_PERMISSIONS.ADMIN);

  const canDelete = hasPermission(
    user,
    APP_SECTIONS.SETTINGS,
    USER_PERMISSIONS.ADMIN
  );

  return [
    {
      key: "name",
      header: "Shift Name",
      render: (shift) => (
        <div>
          <div className="font-medium">{shift.name}</div>
          <div className="text-sm text-gray-500">{shift.description}</div>
        </div>
      ),
    },

    {
      key: "timing",
      header: "Timing",
      render: (shift) => (
        <div className="text-sm">
          <div>
            {moment(shift.startTime, "HH:mm").format("hh:mm A")} to{" "}
            {moment(shift.endTime, "HH:mm").format("hh:mm A")}
          </div>
        </div>
      ),
    },

    {
      key: "usersCount",
      header: "Users Count",
      render: (shift) => (
        <div className="flex items-center gap-1 ">
          <Users className="h-4 w-4" />
          <span>{shift?.usersCount || 0}</span>
        </div>
      ),
    },

    {
      key: "createdAt",
      header: "Created",
      render: (shift) => (
        <div className="text-sm text-gray-500">
          {moment(shift.createdAt).format("DD/MM/YYYY")}
        </div>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (shift, onClick) => (
        <div className="flex items-center gap-2">
          {canEdit && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onClick(shift, "EDIT")}
              className="h-8 w-8 p-0"
            >
              <Edit className="h-4 w-4" />
            </Button>
          )}
          {/* {canDelete && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onClick(shift, "DELETE")}
              className="h-8 w-8 p-0 text-red-600 hover:text-red-700"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          )} */}
        </div>
      ),
    },
  ];
};

// Utility functions for shift management
export const formatShiftTime = (startTime, endTime) => {
  const formatTime = (time) => {
    if (!time) return "";
    const [hours, minutes] = time.split(":");
    const hour12 = parseInt(hours) % 12 || 12;
    const ampm = parseInt(hours) >= 12 ? "PM" : "AM";
    return `${hour12}:${minutes} ${ampm}`;
  };

  return `${formatTime(startTime)} - ${formatTime(endTime)}`;
};

export const calculateShiftDuration = (
  startTime,
  endTime,
  breakDuration = 0
) => {
  if (!startTime || !endTime) return 0;

  const start = new Date(`1970-01-01T${startTime}:00`);
  const end = new Date(`1970-01-01T${endTime}:00`);

  let diffMs = end - start;

  // Handle overnight shifts
  if (diffMs < 0) {
    diffMs += 24 * 60 * 60 * 1000; // Add 24 hours
  }

  const totalMinutes = diffMs / (1000 * 60);
  return Math.max(0, totalMinutes - breakDuration);
};

export const getShiftTypeColor = (type) => {
  const colors = {
    REGULAR: "bg-blue-50 text-blue-700 border-blue-200",
    OVERTIME: "bg-orange-50 text-orange-700 border-orange-200",
    NIGHT: "bg-purple-50 text-purple-700 border-purple-200",
    WEEKEND: "bg-green-50 text-green-700 border-green-200",
  };
  return colors[type] || "bg-gray-50 text-gray-700 border-gray-200";
};

export const validateShiftOverlap = (shifts, newShift, excludeId = null) => {
  const newStart = new Date(`1970-01-01T${newShift.startTime}:00`);
  const newEnd = new Date(`1970-01-01T${newShift.endTime}:00`);

  // Handle overnight shifts
  if (newEnd <= newStart) {
    newEnd.setDate(newEnd.getDate() + 1);
  }

  return shifts.filter((shift) => {
    if (excludeId && shift.id === excludeId) return false;
    if (shift.departmentId !== newShift.departmentId) return false;

    const existingStart = new Date(`1970-01-01T${shift.startTime}:00`);
    const existingEnd = new Date(`1970-01-01T${shift.endTime}:00`);

    // Handle overnight shifts for existing
    if (existingEnd <= existingStart) {
      existingEnd.setDate(existingEnd.getDate() + 1);
    }

    // Check for overlap
    return newStart < existingEnd && newEnd > existingStart;
  });
};
