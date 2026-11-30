const httpStatus = require("http-status");
const ApiError = require("../utils/ApiError");
const { Shifts, User, ShiftInstance } = require("../models");
const logger = require("../config/logger");
const moment = require("moment");

// Convert HH:mm to total minutes
const timeToMinutes = (time) => {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
};

// Normalize shift to intervals considering overnight shifts
const getShiftIntervals = (startMin, endMin) => {
  if (endMin > startMin) {
    return [{ start: startMin, end: endMin }];
  } else {
    return [
      { start: startMin, end: 1440 },
      { start: 0, end: endMin },
    ];
  }
};

// Check if two intervals overlap
const intervalsOverlap = (int1, int2) => {
  return int1.start < int2.end && int1.end > int2.start;
};

// Main overlap checking function
const hasOverlap = async ({
  orgId,
  department,
  startTime,
  endTime,
  excludeShiftId = null,
}) => {
  const newStart = timeToMinutes(startTime);
  const newEnd = timeToMinutes(endTime);

  const query = {
    orgId,
    department,
  };

  if (excludeShiftId) {
    query._id = { $ne: excludeShiftId };
  }

  const shifts = await Shifts.find(query);

  for (const shift of shifts) {
    const existingStart = timeToMinutes(shift.startTime);
    const existingEnd = timeToMinutes(shift.endTime);

    const newIntervals = getShiftIntervals(newStart, newEnd);
    const existingIntervals = getShiftIntervals(existingStart, existingEnd);

    for (const n of newIntervals) {
      for (const e of existingIntervals) {
        if (intervalsOverlap(n, e)) {
          return true;
        }
      }
    }
  }

  return false;
};

const createShift = async (body) => {
  const isOverlap = await hasOverlap(body);
  if (isOverlap) {
    throw new ApiError(
      httpStatus.CONFLICT,
      "Shift time overlaps with existing shift in the same department"
    );
  }
  const doc = await Shifts.create(body);
  return doc;
};

const getOneShift = async (filter) => {
  const doc = await Shifts.findOne(filter);
  return doc;
};

const queryShifts = async (filter, options) => {
  const doc = await Shifts.paginate(filter, options);
  return doc;
};

const getShiftById = async (filter) => {
  const doc = await Shifts.findOne({
    _id: filter.id,
    orgId: filter.orgId,
  });
  return doc;
};

const updateShiftById = async (id, body) => {
  const isOverlap = await hasOverlap({
    orgId: body.orgId,
    department: body.department,
    startTime: body.startTime,
    endTime: body.endTime,
    excludeShiftId: id,
  });

  if (isOverlap) {
    throw new ApiError(
      httpStatus.CONFLICT,
      "Shift time overlaps with existing shift in the same department"
    );
  }

  const doc = await Shifts.findOneAndUpdate(
    {
      _id: id,
      orgId: body.orgId,
    },
    body,
    {
      new: true,
    }
  );

  if (!doc) {
    throw new ApiError(httpStatus.NOT_FOUND, "Shift not found");
  }

  return doc;
};

const uploadShiftUsers = async (rows, orgId) => {
  const shifts = await Shifts.find({ orgId });
  const shiftsMap = new Map(shifts.map((s) => [s.name, s]));
  rows.forEach(async (row) => {
    const { Shift, Id } = row;
    const shiftId = shiftsMap.get(Shift)?._id || null;
    await User.findOneAndUpdate(
      { _id: Id, orgId, archive: false },
      { shiftId },
      { new: true }
    );

    await User.findOneAndUpdate(
      { _id: Id, orgId, archive: false },
      { shiftId: shiftsMap.get(Shift)?._id } || null,
      { new: true }
    );
  });
};

const getAllShifts = async (filter) => {
  const doc = await Shifts.find(filter);
  return doc;
};

const generateShiftInstance = async () => {
  try {
    const shifts = await Shifts.find({});
    const today = moment().startOf("day");

    for (const shift of shifts) {
      // Check if instance already exists for today
      const existing = await ShiftInstance.findOne({
        shiftId: shift._id,
        date: today.toDate(),
      });
      if (existing) continue; // already exists, skip

      const [startHour, startMinute] = shift.startTime.split(":").map(Number);
      const [endHour, endMinute] = shift.endTime.split(":").map(Number);

      let start = today.clone().set({ hour: startHour, minute: startMinute });
      let end = today.clone().set({ hour: endHour, minute: endMinute });

      // Handle overnight shifts
      if (end.isBefore(start)) {
        end.add(1, "day");
      }

      await ShiftInstance.create({
        orgId: shift.orgId,
        shiftId: shift._id,
        date: today.toDate(),
        startDateTime: start.toDate(),
        endDateTime: end.toDate(),
        reportGenerated: false,
      });

      logger.info(
        `✅ Shift instance created: ${shift.name} (${shift.startTime}-${shift.endTime})`
      );
    }

    logger.info("🎯 All shift instances generated successfully.");
  } catch (err) {
    logger.error("❌ Error generating shift instances:", err);
  }
};

module.exports = {
  createShift,
  getOneShift,
  queryShifts,
  getShiftById,
  updateShiftById,
  uploadShiftUsers,
  getAllShifts,
  generateShiftInstance,
};
