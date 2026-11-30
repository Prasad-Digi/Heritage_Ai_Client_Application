import React from "react";
import moment from "moment";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { Badge } from "../ui/badge";
import {
  Clock,
  MapPin,
  LogIn,
  LogOut,
  Timer,
  User,
  Calendar,
  ImageDown,
} from "lucide-react";

export function AttendanceHistoryModal({ isOpen, onClose, attendanceRecord }) {
  if (!attendanceRecord) return null;

  const {
    checkInsAndOuts = [],
    onPremiseTime,
    userName,
    department,
    checkInTime,
    location,
    createdAt,
    shiftStartingTime,
  } = attendanceRecord;

  const getEntryIcon = (type) => {
    return type === "CHECK_IN" ? LogIn : LogOut;
  };

  const getEntryColor = (type) => {
    return type === "CHECK_IN"
      ? "text-green-600 bg-green-50"
      : "text-orange-600 bg-orange-50";
  };

  const getTotalEntries = () => {
    const checkIns = checkInsAndOuts.filter(
      (entry) => entry.type === "CHECK_IN"
    ).length;
    const checkOuts = checkInsAndOuts.filter(
      (entry) => entry.type === "CHECK_OUT"
    ).length;
    return { checkIns, checkOuts };
  };

  const { checkIns, checkOuts } = getTotalEntries();

  const recordDate = shiftStartingTime
    ? moment(shiftStartingTime).format("DD/MM/YYYY")
    : moment(createdAt).format("DD/MM/YYYY");
  function toHoursAndMinutes(totalMinutes) {
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    const timeString = `${hours}h ${minutes}m`;
    return timeString;
  }
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent
        className="max-h-[80%] overflow-auto"
        style={{ maxHeight: "80%" }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-blue-600" />
            Attendance History
          </DialogTitle>
          <DialogDescription>
            Detailed check-in and check-out timeline for the selected employee
          </DialogDescription>
        </DialogHeader>

        {/* Employee Info Header */}
        <div className="bg-gray-50 rounded-lg p-4 mb-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-gray-500" />
              <div>
                <p className="text-sm text-gray-500">Employee</p>
                <p className="font-semibold">{userName}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-gray-500" />
              <div>
                <p className="text-sm text-gray-500">Date</p>
                <p className="font-semibold">{recordDate}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-gray-500" />
              <div>
                <p className="text-sm text-gray-500">Department</p>
                <p className="font-semibold">{department?.name || "-"}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Timer className="h-4 w-4 text-gray-500" />
              <div>
                <p className="text-sm text-gray-500">On Premise Time</p>
                <p className="font-semibold text-blue-600">
                  {toHoursAndMinutes(onPremiseTime) || "-"}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-3 gap-4 mb-6">
          <div className="bg-green-50 rounded-lg p-4 text-center">
            <div className="flex items-center justify-center mb-2">
              <LogIn className="h-6 w-6 text-green-600" />
            </div>
            <p className="text-2xl font-bold text-green-600">{checkIns}</p>
            <p className="text-sm text-green-700">Check-ins</p>
          </div>
          <div className="bg-orange-50 rounded-lg p-4 text-center">
            <div className="flex items-center justify-center mb-2">
              <LogOut className="h-6 w-6 text-orange-600" />
            </div>
            <p className="text-2xl font-bold text-orange-600">{checkOuts}</p>
            <p className="text-sm text-orange-700">Check-outs</p>
          </div>
          <div className="bg-blue-50 rounded-lg p-4 text-center">
            <div className="flex items-center justify-center mb-2">
              <Timer className="h-6 w-6 text-blue-600" />
            </div>
            <p className="text-2xl font-bold text-blue-600">
              {checkInsAndOuts.length}
            </p>
            <p className="text-sm text-blue-700">Total Entries</p>
          </div>
        </div>

        {/* Timeline */}
        <div className="space-y-4">
          <h3 className="text-lg font-semibold text-gray-900 border-b pb-2">
            Entry/Exit Timeline
          </h3>

          {checkInsAndOuts.length > 0 ? (
            <div className="space-y-3">
              {checkInsAndOuts.map((entry, index) => {
                const EntryIcon = getEntryIcon(entry.type);
                return (
                  <div
                    key={entry._id || index}
                    className="flex items-center gap-4 p-3 rounded-lg border border-gray-200 hover:bg-gray-50 transition-colors"
                  >
                    <div
                      className={`p-2 rounded-full ${getEntryColor(
                        entry.type
                      )}`}
                    >
                      <EntryIcon className="h-4 w-4" />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium text-gray-900">
                            {entry.type === "CHECK_IN"
                              ? "Check In"
                              : "Check Out"}
                          </p>
                          <p className="text-sm text-gray-500">
                            {location || "Main Entrance"}
                          </p>
                        </div>
                        <div className="text-right">
                          <Badge variant="outline" className="font-mono">
                            {moment(entry.time).format("hh:mm A")}
                          </Badge>
                          {index === 0 && (
                            <p className="text-xs text-gray-400 mt-1">
                              First entry
                            </p>
                          )}
                          {index === checkInsAndOuts.length - 1 &&
                            checkInsAndOuts.length > 1 && (
                              <p className="text-xs text-gray-400 mt-1">
                                Last
                                {entry?.type === "CHECK_IN"
                                  ? " entry"
                                  : " exit"}
                              </p>
                            )}
                        </div>
                      </div>
                    </div>
                    {entry.evidenceImage && (
                      <ImageDown
                        className="text-blue-600 hover:cursor-pointer"
                        onClick={() => {
                          window.open(entry.evidenceImage, "_blank");
                        }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-8">
              <Clock className="h-12 w-12 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-500">
                No entry/exit records found for this date
              </p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
