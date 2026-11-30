const mongoose = require("mongoose");
const { v4 } = require("uuid");
const toJSON = require("./plugins/toJSON");
const paginate = require("./plugins/paginate");

const DailyAttendanceReportSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: v4,
    },
    orgId: {
      type: String,
      ref: "Organisation",
      required: true,
      index: true,
    },
    userId: {
      type: String,
      ref: "User",
      required: true,
    },
    userName: {
      type: String,
      required: true,
    },
    department: {
      type: String,
      ref: "Department",
      required: true,
    },
    shiftId: {
      type: String,
      ref: "Shifts",
      required: true,
    },
    shiftStartingTime: {
      type: Date,
      required: true,
    },
    expectedCheckIn: {
      type: Date,
      required: true,
    },
    expectedCheckOut: {
      type: Date,
      required: true,
    },
    checkInTime: {
      type: Date,
      // required: true,
    },
    checkOutTime: {
      type: Date,
      // required: true,
    },
    status: {
      type: String,
      enum: ["PRESENT", "ABSENT", "LATE"],
    },
    // location: {
    //   type: String,
    // },
    checkInsAndOuts: [
      {
        _id: false,
        type: {
          type: String,
          enum: ["CHECK_IN", "CHECK_OUT"],
        },
        time: {
          type: Date,
        },
        evidenceImage: {
          type: String,
        },
      },
    ],
    onPremiseTime: {
      // In minutes
      type: Number,
    },
    archive: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

DailyAttendanceReportSchema.plugin(toJSON);
DailyAttendanceReportSchema.plugin(paginate);

const DailyAttendanceReport = mongoose.model(
  "Daily-Attendance-Report",
  DailyAttendanceReportSchema
);
module.exports = DailyAttendanceReport;
