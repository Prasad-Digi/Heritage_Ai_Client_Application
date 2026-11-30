const mongoose = require("mongoose");
const { v4 } = require("uuid");
const { toJSON, paginate } = require("./plugins");

const heartbeatSchema = mongoose.Schema(
  {
    _id: {
      type: String,
      default: v4,
    },
    serviceName: { type: String, required: true },
    inferencePids: { type: [Number], required: true },
    status: {
      type: String,
      required: true,
    },
    cameraId: {
      type: String,
      ref: "Camera",
    },
    orgId: {
      type: String,
      ref: "Organisation",
    },
    framesSent: { type: Number, required: true },
    timestamp: { type: Date, required: true },
  },
  {
    timestamps: true,
  }
);

heartbeatSchema.plugin(toJSON);
heartbeatSchema.plugin(paginate);
heartbeatSchema.index({ createdAt: -1 });

const Heartbeat = mongoose.model("Heartbeat", heartbeatSchema);
module.exports = Heartbeat;
