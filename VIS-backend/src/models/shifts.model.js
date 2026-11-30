const mongoose = require("mongoose");
const { v4 } = require("uuid");
const toJSON = require("./plugins/toJSON");
const paginate = require("./plugins/paginate");

const ShiftsSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: v4,
    },
    orgId: {
      type: String,
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
    },
    startTime: {
      type: String,
      required: true,
      match: /^([0-1]\d|2[0-3]):([0-5]\d)$/,
    },
    endTime: {
      type: String,
      required: true,
      match: /^([0-1]\d|2[0-3]):([0-5]\d)$/,
    },
    delayTimeInMinutes: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

ShiftsSchema.plugin(toJSON);
ShiftsSchema.plugin(paginate);
ShiftsSchema.index(
  {
    orgId: 1,
    name: 1,
  },
  {
    unique: true,
  }
);

module.exports = mongoose.model("Shifts", ShiftsSchema);
