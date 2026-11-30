const mongoose = require("mongoose");
const { v4 } = require("uuid");
const { toJSON, paginate } = require("./plugins");

const inferenceTrackingSchema = mongoose.Schema(
  {
    _id: {
      type: String,
      default: v4,
    },
    timestamp: { type: Date, required: true },
    inferencePid: { type: Number, required: true },
    cameraId: { type: String, ref: "Camera", required: true },
    orgId: { type: String, ref: "Organisation", required: true },
    framesProcessed: { type: Number, required: true },
    status: { type: String, required: true },
    cpuPercent: { type: Number, required: true },
    memoryMb: { type: Number, required: true },
    memoryPercent: { type: Number, required: true },
    gpuUtilization: { type: Number },
    diskUsage: {
      totalGb: { type: Number, required: true },
      usedGb: { type: Number, required: true },
      freeGb: { type: Number, required: true },
      percentUsed: { type: Number, required: true },
    },
  },
  {
    timestamps: true,
  }
);

inferenceTrackingSchema.plugin(toJSON);
inferenceTrackingSchema.plugin(paginate);
inferenceTrackingSchema.index({ createdAt: -1 });

module.exports = mongoose.model("InferenceTracking", inferenceTrackingSchema);
