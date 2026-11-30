const Joi = require("joi");

const attendanceValidation = Joi.object({
  name: Joi.string(),
  logDir: Joi.string(),
  trainDir: Joi.string(),
  threshold: Joi.number(),
  dbPath: Joi.string(),
  exitDirection: Joi.string().valid("right_to_left", "left_to_right"),
  movementThreshold: Joi.number(),
  trackingFrames: Joi.number(),
  minCrossingDistance: Joi.number(),
  directionConsistencyThreshold: Joi.number(),
});

const fireSmokeValidation = Joi.object({
  name: Joi.string(),
  onnx: Joi.string(),
  inputSize: Joi.array().items(Joi.number()),
  conf: Joi.number(),
  iou: Joi.number(),
  labels: Joi.array().items(Joi.string().valid("fire", "smoke", "default")),
  targetFps: Joi.number(),
  coolDown: Joi.number(),
});

const createCamera = {
  body: Joi.object().keys({
    name: Joi.string().required(),
    status: Joi.string().required(),
    location: Joi.string().required(),
    branch: Joi.string().trim().required(),
    floor: Joi.string().trim().required(),
    block: Joi.string().trim().required(),
    site: Joi.string()
      // .valid("CORPORATE_HQ", "FACTORY", "WAREHOUSE", "BRANCH_OFFICE")
      .required(),
    cameraType: Joi.string()
      // .valid("DOME_CAMERA", "PTZ_CAMERA", "INDOOR_CAMERA", "ANALOG_CAMERA")
      .required(),
    resolution: Joi.string()
      // .valid("720P_HD", "1080P_FULL_HD", "4K_ULTRA_HD", "8K")
      .required(),
    ipAddress: Joi.string().required(),
    rtspPort: Joi.number().integer().min(1).required(),
    tags: Joi.array().items(Joi.string()).default([]),
    credentials: Joi.object().keys({
      userName: Joi.string().required(),
      password: Joi.string().required(),
    }),
    cameraPath: Joi.string(),
    attendance: attendanceValidation,
    fireSmoke: fireSmokeValidation,
  }),
};

const getCameras = {
  query: Joi.object().keys({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(10),
    sortBy: Joi.string(),
    name: Joi.string(),
    location: Joi.string(),
    status: Joi.string(),
    // .valid("online", "offline", "maintenance"),
    type: Joi.string().valid("ip", "analog", "ptz"),
    tags: Joi.string(),
    search: Joi.string().allow(""),
  }),
};

const getCamera = {
  params: Joi.object().keys({
    id: Joi.string().required(),
  }),
};

const updateCamera = {
  params: Joi.object().keys({
    id: Joi.string().required(),
  }),
  body: Joi.object()
    .keys({
      name: Joi.string(),
      location: Joi.string(),
      branch: Joi.string().trim(),
      floor: Joi.string().trim(),
      block: Joi.string().trim(),
      site: Joi.string(),
      // .valid(
      //   "CORPORATE_HQ",
      //   "FACTORY",
      //   "WAREHOUSE",
      //   "BRANCH_OFFICE"
      // ),
      cameraType: Joi.string(),
      // .valid(
      //   "DOME_CAMERA",
      //   "PTZ_CAMERA",
      //   "INDOOR_CAMERA",
      //   "ANALOG_CAMERA"
      // ),
      ipAddress: Joi.string(),
      status: Joi.string(),
      // .valid("online", "offline", "maintenance"),
      resolution: Joi.string(),
      // .valid(
      //   "720P_HD",
      //   "1080P_FULL_HD",
      //   "4K_ULTRA_HD",
      //   "8K"
      // ),
      rtspPort: Joi.number().integer().min(1),
      uptimePercent: Joi.number().min(0).max(100),
      alerts: Joi.number().integer().min(0),
      tags: Joi.array().items(Joi.string()),
      offlineSince: Joi.date(),
      meta: Joi.object(),
      credentials: Joi.object().keys({
        userName: Joi.string(),
        password: Joi.string(),
      }),
      cameraPath: Joi.string(),
      attendance: Joi.object({
        logDir: Joi.string(),
        trainDir: Joi.string(),
        threshold: Joi.number(),
        dbPath: Joi.string(),
        exitDirection: Joi.string().valid("right_to_left", "left_to_right"),
        movementThreshold: Joi.number(),
        trackingFrames: Joi.number(),
        minCrossingDistance: Joi.number(),
        directionConsistencyThreshold: Joi.number(),
      }),
      fireSmoke: Joi.object({
        onnx: Joi.string(),
        inputSize: Joi.array().items(Joi.number()),
        conf: Joi.number(),
        iou: Joi.number(),
        labels: Joi.array().items(
          Joi.string().valid("fire", "smoke", "default"),
        ),
        targetFps: Joi.number(),
        coolDown: Joi.number(),
      }),
    })
    .min(1),
};

const deleteCamera = {
  params: Joi.object().keys({
    id: Joi.string().required(),
  }),
};

module.exports = {
  createCamera,
  getCameras,
  getCamera,
  updateCamera,
  deleteCamera,
};
