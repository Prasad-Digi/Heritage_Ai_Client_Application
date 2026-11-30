const mongoose = require("mongoose");
const { v4 } = require("uuid");
const { toJSON, paginate } = require("./plugins");

const headCountSchema = mongoose.Schema(
  {
    _id: {
      type: String,
      default: v4,
    },
    orgId: {
      type: String,
      ref: "Organisation",
      required: true,
    },
    camera: {
      type: String,
      ref: "Camera",
      required: true,
    },
    location: {
      type: String,
      required: true,
    },
    startTime: {
      type: Date,
      required: true,
    },
    endTime: {
      type: Date,
      required: true,
    },
    count: {
      type: Number,
      required: true,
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

headCountSchema.plugin(toJSON);
headCountSchema.plugin(paginate);
headCountSchema.index({ orgId: 1, camera: 1, startTime: 1 });
headCountSchema.index({ orgId: 1, startTime: 1 });

const Headcount = mongoose.model("headcount", headCountSchema);

module.exports = Headcount;
