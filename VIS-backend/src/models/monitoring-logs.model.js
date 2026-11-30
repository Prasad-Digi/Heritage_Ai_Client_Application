// const mongoose = require("mongoose");
// const { v4 } = require("uuid");
// const { toJSON, paginate } = require("./plugins");

// const monitoringLogSchema = mongoose.Schema(
//   {
//     _id: {
//       type: String,
//       default: v4,
//     },
//     orgId: {
//       type: String,
//       ref: "Organisation",
//     },
//     heartbeat: heartbeatSchema,
//     inferenceTracking: inferenceTrackingSchema,
//     stats: statsSchema,
//   },
//   {
//     timestamps: true,
//   }
// );

// monitoringLogSchema.plugin(toJSON);
// monitoringLogSchema.plugin(paginate);

// const MonitoringLog = mongoose.model("Monitoring", monitoringLogSchema);
// module.exports = MonitoringLog;
