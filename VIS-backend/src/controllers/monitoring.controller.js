const logService = require("../services/monitoring.service");
const cameraService = require("../services/camera.service");
const catchAsync = require("../utils/catchAsync.js");

// const createOrUpdate = catchAsync(async (req, res) => {
//   const result = await logService.createOrUpdate(req.body);
//   res.send(result);
// });

// const list = catchAsync(async (req, res) => {
//   const logs = await logService.getAllLogs();
//   res.send(logs);
// });

const createHeartbeat = catchAsync(async (req, res) => {
  const { body } = req;
  const result = await logService.createHeartbeat(req.body);
  await cameraService.updateById(body.cameraId, {
    orgId: body.orgId,
    lastHeartbeat: new Date(),
    isResponsive: true,
  });
  res.send(result);
});

const createInference = catchAsync(async (req, res) => {
  const result = await logService.createInference(req.body);
  res.send(result);
});

const createStats = catchAsync(async (req, res) => {
  const result = await logService.createStats(req.body);
  res.send(result);
});

const getHealthStats = catchAsync(async (req, res) => {
  const result = await logService.getHealthStats();
  res.send(result);
});

module.exports = {
  // createOrUpdate,
  // list,
  createHeartbeat,
  createInference,
  createStats,
  getHealthStats,
};
