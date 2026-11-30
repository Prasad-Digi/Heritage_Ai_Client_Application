const mongoose = require("mongoose");
const { v4 } = require("uuid");
const { toJSON, paginate } = require("./plugins");

const statsSchema = mongoose.Schema(
  {
    _id: {
      type: String,
      default: v4,
    },
    serviceName: {
      type: String,
      required: true,
    },
    orgId: { type: String, ref: "Organisation", required: true },
    windowStart: { type: Date, required: true },
    windowEnd: { type: Date, required: true },
    //
    cpuAvgPercent: { type: Number, required: true },
    cpuPeakPercent: { type: Number, required: true },
    ramAvgMb: { type: Number, required: true },
    ramPeakMb: { type: Number, required: true },
    //

    latencyAvgMs: { type: Number, required: true },

    //
    latencyP99Ms: { type: Number, required: true },
    gpuAvgPercent: { type: Number, required: true },
    gpuPeakPercent: { type: Number, required: true },
    gpuMemoryAvgMb: { type: Number, required: true },
    gpuMemoryPeakMb: { type: Number, required: true },
    //
    gpuMemoryPeakPercent: { type: Number, required: true }, // Show in UI.

    inferenceTimeAvgMs: { type: Number, required: true },
    inferenceTimeP99Ms: { type: Number, required: true },
    preprocessTimeAvgMs: { type: Number, required: true },
    postprocessTimeAvgMs: { type: Number, required: true },
    modelActivationCount: { type: Number, required: true },
    modelNoActivationCount: { type: Number, required: true },
    totalFramesProcessed: { type: Number, required: true },
    snapshotCount: { type: Number, required: true },
  },
  {
    timestamps: true,
  }
);

statsSchema.plugin(toJSON);
statsSchema.plugin(paginate);
statsSchema.index({ createdAt: -1 });

const Stats = mongoose.model("Stats", statsSchema);
module.exports = Stats;
