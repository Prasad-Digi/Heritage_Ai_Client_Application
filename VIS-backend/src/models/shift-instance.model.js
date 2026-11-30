const mongoose = require("mongoose");
const { v4 } = require("uuid");
const toJSON = require("./plugins/toJSON");
const paginate = require("./plugins/paginate");

const ShiftInstanceSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: v4,
    },
    shiftId: { type: String, required: true, index: true },
    orgId: { type: String, required: true, index: true },
    date: { type: Date, required: true, index: true },
    startDateTime: { type: Date, required: true },
    endDateTime: { type: Date, required: true },
    reportGenerated: { type: Boolean, default: false },
    archive: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);
ShiftInstanceSchema.plugin(toJSON);
ShiftInstanceSchema.plugin(paginate);
ShiftInstanceSchema.index({ orgId: 1, type: 1 });

const ShiftInstance = mongoose.model("shift-instance", ShiftInstanceSchema);
module.exports = ShiftInstance;
