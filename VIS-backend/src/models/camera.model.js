const mongoose = require("mongoose");
const { v4 } = require("uuid");
const toJSON = require("./plugins/toJSON");
const paginate = require("./plugins/paginate");

const unauthorizedAccess = new mongoose.Schema({
  _id: false,
  blacklistedPeople: [
    {
      _id: false,
      employeeCode: { type: String },
      employeeName: { type: String },
    },
  ],
  cameras: [
    {
      _id: false,
      cameraId: { type: String },
      zone: {
        x1: { type: Number },
        y1: { type: Number },
        x2: { type: Number },
        y2: { type: Number },
      },
      allowedPeople: [
        {
          _id: false,
          employeeCode: { type: String },
          employeeName: { type: String },
        },
      ],
    },
  ],
});

const exitZoneConfigSchema = new mongoose.Schema(
  {
    exitZoneXStart: { type: Number, default: 0.0 },
    exitZoneXEnd: { type: Number, default: 0.5 },
    exitZoneYStart: { type: Number, default: 0.0 },
    exitZoneYEnd: { type: Number, default: 1.0 },
    framesInZoneRequired: { type: Number, default: 3 },
    framesAfterZoneRequired: { type: Number, default: 5 },
  },
  { _id: false }
);

const attendanceSchema = new mongoose.Schema({
  _id: false,
  name: {
    type: String,
    // required: true,
  },
  type: {
    type: String,
    enum: ["entry", "exit"],
  },
  onnx: {
    type: String,
    // required: true,
  },
  logDir: {
    type: String,
    // required: true,
  },
  trainDir: {
    type: String,
    // required: true,
  },
  threshold: {
    type: Number,
    // required: true,
  },
  dbPath: {
    type: String,
    // required: true,
  },
  exitDirection: {
    type: String,
    enum: ["right_to_left", "left_to_right"],
    // required: true,
  },
  movementThreshold: {
    type: Number,
    // required: true,
  },
  trackingFrames: {
    type: Number,
    // required: true,
  },
  minCrossingDistance: {
    type: Number,
    // required: true,
  },
  directionConsistencyThreshold: {
    type: Number,
    // required: true,
  },
  exitZoneConfig: exitZoneConfigSchema,
});

const fireSmokeSchema = new mongoose.Schema({
  _id: false,
  name: {
    type: String,
    // required: true,
  },
  onnx: {
    type: String,
    // required: true,
  },
  inputSize: {
    type: [Number],
    // required: true,
  },
  conf: {
    type: Number,
    // required: true,
  },
  iou: {
    type: Number,
    // required: true,
  },
  labels: {
    type: [String],
    enum: ["fire", "smoke", "default"],
    // required: true,
  },
  targetFps: {
    type: Number,
    // required: true,
  },
  coolDown: {
    type: Number,
    // required: true,
  },
  decodeMode: {
    type: String,
  },
});

const CameraSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: v4,
    },
    orgId: { type: String, required: true, index: true, ref: "Organisation" },
    name: { type: String, required: true },
    location: { type: String, required: true },
    branch: {
      type: String,
      trim: true,
      default: "",
    },
    floor: {
      type: String,
      trim: true,
      default: "",
    },
    block: {
      type: String,
      trim: true,
      default: "",
    },
    site: {
      type: String,
      // enum: ["CORPORATE_HQ", "FACTORY", "WAREHOUSE", "BRANCH_OFFICE"],
      required: true,
    },
    cameraType: {
      type: String,
      // enum: ["DOME_CAMERA", "PTZ_CAMERA", "INDOOR_CAMERA", "ANALOG_CAMERA"],
      required: true,
    },
    ipAddress: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      // enum: ["online", "offline", "maintenance"],
      default: "offline",
    },
    // type: {
    //   type: String,
    //   enum: ["ip", "analog", "ptz"],
    //   default: "ip",
    //   index: true,
    // },
    cameraPath: {
      type: String,
      // required: true,
    },
    attendance: attendanceSchema,
    fireSmoke: fireSmokeSchema,
    resolution: {
      type: String,
      // enum: ["720P_HD", "1080P_FULL_HD", "4K_ULTRA_HD", "8K"],
      required: true,
    },
    rtspPort: {
      type: Number,
      required: true,
    },
    uptimePercent: {
      type: Number,
      default: 0,
    },
    alerts: {
      type: Number,
      default: 0,
    },
    tags: {
      type: [String],
      default: [],
    },
    offlineSince: {
      type: Date,
    },
    meta: {
      type: Object,
      default: {},
    },
    headCount: {
      onnx: {
        type: String,
      },
      confThreshold: {
        type: Number,
      },
      logDir: {
        type: String,
      },
      aggLogDir: {
        type: String,
      },
      targetFps: {
        type: Number,
      },
    },
    credentials: {
      userName: {
        type: String,
      },
      password: {
        type: String,
      },
      models: [
        {
          type: String,
          ref: "AIModel",
        },
      ],
    },
    unauthorizedAccess: unauthorizedAccess,
    archive: {
      type: Boolean,
      default: false,
    },
    lastHeartbeat: {
      type: Date,
    },
    isResponsive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true, _id: false }
);
CameraSchema.plugin(toJSON);
CameraSchema.plugin(paginate);

const Camera = mongoose.model("Camera", CameraSchema);
module.exports = Camera;
