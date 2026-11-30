// const MonitoringLog = require("../models/monitoring-logs.model");
const { Heartbeat, InferenceTracking, Stats } = require("../models");
// const createOrUpdate = async (data) => {
//   const existing = await MonitoringLog.findOne({
//     "heartbeat.serviceName": data.heartbeat.serviceName,
//   });
//   data.heartbeat.timestamp = new Date(data.heartbeat.timestamp * 1000);
//   data.health.timestamp = new Date(data.health.timestamp * 1000);
//   data.alert.timestamp = new Date(data.alert.timestamp * 1000);

//   if (!existing) {
//     const created = await MonitoringLog.create(data);
//     return created;
//   }

//   const result = await MonitoringLog.findOneAndUpdate(
//     {
//       "heartbeat.serviceName": data.heartbeat.serviceName,
//     },
//     data,
//     {
//       new: true,
//     }
//   );

//   return result;
// };

// const getAllLogs = async () => {
//   const logs = await MonitoringLog.find({});
//   return logs;
// };

const createHeartbeat = async (body) => {
  body.timestamp = new Date(body.timestamp * 1000);
  const doc = await Heartbeat.create(body);
  return doc;
};

const createInference = async (body) => {
  body.timestamp = new Date(body.timestamp * 1000);
  const doc = await InferenceTracking.create(body);
  return doc;
};

const createStats = async (body) => {
  body.windowStart = new Date(body.windowStart * 1000);
  body.windowEnd = new Date(body.windowEnd * 1000);
  const doc = await Stats.create(body);
  return doc;
};

const getHealthStats = async () => {
  const stats = await Stats.find({}).sort({ createdAt: -1 }).limit(1);
  const heartBeat = await Heartbeat.find({}).populate("cameraId").sort({ createdAt: -1 }).limit(1);
  const inference = await InferenceTracking.find({}).populate("cameraId")
    .sort({ createdAt: -1 })
    .limit(1);
  return { stats: stats[0], heartBeat: heartBeat[0], inference: inference[0] };
};

module.exports = {
  // createOrUpdate,
  // getAllLogs,
  createHeartbeat,
  createInference,
  createStats,
  getHealthStats,
};
