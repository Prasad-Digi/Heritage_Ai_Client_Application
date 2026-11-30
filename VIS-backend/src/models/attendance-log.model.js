const mongoose = require("mongoose");
const { v4 } = require("uuid");
const toJSON = require("./plugins/toJSON");
const paginate = require("./plugins/paginate");

const AttendanceLogSchema = new mongoose.Schema(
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
      index: true,
    },
    cameraId: {
      type: String,
      ref: "Camera",
      required: true,
    },
    location: {
      type: String,
      required: true,
    },
    logTimeStamp: {
      type: Number,
    },
    logTime: {
      type: Date,
      required: true,
    },
    logType: {
      type: String,
      enum: ["ENTRY", "EXIT", "UNAUTHORIZED_ENTRY"],
      required: true,
    },
    evidenceImage: {
      type: String,
    },
    archive: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    _id: false,
  }
);
AttendanceLogSchema.plugin(toJSON);
AttendanceLogSchema.plugin(paginate);

const AttendanceLog = mongoose.model("AttendanceLog", AttendanceLogSchema);
module.exports = AttendanceLog;
