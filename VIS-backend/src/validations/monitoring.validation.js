const Joi = require("joi");

const heartbeatSchema = Joi.object({
  serviceName: Joi.string().required(),
  pid: Joi.number().required(),
  status: Joi.string().required(),
  uptimeSeconds: Joi.number().required(),
  timestamp: Joi.number().required(),
});

const healthSchema = Joi.object({
  metricType: Joi.string().required(),
  severity: Joi.string().required(),
  timestamp: Joi.number().required(),
  details: Joi.object().allow(null),
});

const alertSchema = Joi.object({
  datetime: Joi.string().required(),
  service: Joi.string().required(),
  alertType: Joi.string().required(),
  severity: Joi.string().required(),
  timestamp: Joi.number().required(),
  details: Joi.object().allow(null),
});

const createOrUpdate = {
  body: Joi.object({
    heartbeat: heartbeatSchema,
    health: healthSchema,
    alert: alertSchema,
  }),
};

const createHeartbeat = {
  body: Joi.object({
    orgId: Joi.string().required(),
    serviceName: Joi.string().required(),
    inferencePids: Joi.array().items(Joi.number()).min(1).required(),
    status: Joi.string().required(),
    cameraId: Joi.string().required(),
    framesSent: Joi.number().integer().required(),
    timestamp: Joi.date().required(),
  }),
};

const createInference = {
  body: Joi.object({
    timestamp: Joi.date().required(),
    inferencePid: Joi.number().required(),
    cameraId: Joi.string().required(),
    orgId: Joi.string().required(),
    framesProcessed: Joi.number().required(),
    status: Joi.string().required(),
    cpuPercent: Joi.number().required(),
    memoryMb: Joi.number().required(),
    memoryPercent: Joi.number().required(),
    gpuUtilization: Joi.number(),
    diskUsage: Joi.object({
      totalGb: Joi.number().required(),
      usedGb: Joi.number().required(),
      freeGb: Joi.number().required(),
      percentUsed: Joi.number().required(),
    }).required(),
  }),
};

const createStats = {
  body: Joi.object({
    serviceName: Joi.string().required(),
    orgId: Joi.string().required(),
    windowStart: Joi.date().required(),
    windowEnd: Joi.date().required(),

    cpuAvgPercent: Joi.number().required(),
    cpuPeakPercent: Joi.number().required(),
    ramAvgMb: Joi.number().required(),
    ramPeakMb: Joi.number().required(),

    latencyAvgMs: Joi.number().required(),
    latencyP99Ms: Joi.number().required(),

    gpuAvgPercent: Joi.number().required(),
    gpuPeakPercent: Joi.number().required(),
    gpuMemoryAvgMb: Joi.number().required(),
    gpuMemoryPeakMb: Joi.number().required(),
    gpuMemoryPeakPercent: Joi.number().required(),

    inferenceTimeAvgMs: Joi.number().required(),
    inferenceTimeP99Ms: Joi.number().required(),
    preprocessTimeAvgMs: Joi.number().required(),
    postprocessTimeAvgMs: Joi.number().required(),

    modelActivationCount: Joi.number().required(),
    modelNoActivationCount: Joi.number().required(),
    totalFramesProcessed: Joi.number().required(),
    snapshotCount: Joi.number().required(),
  }),
};

module.exports = {
  createOrUpdate,
  createHeartbeat,
  createInference,
  createStats,
};
