const mongoose = require("mongoose");
const { v4 } = require("uuid");
const toJSON = require("./plugins/toJSON");
const paginate = require("./plugins/paginate");

const StageSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
    },
    stageNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    approverRole: {
      type: String,
      ref: "Role",
      required: true,
    },
    approverId: {
      type: String,
      ref: "User",
      required: true,
    },
    description: {
      type: String,
      trim: true,
    },
  },
  { _id: false }
);

const StageConfigSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: v4,
    },
    orgId: {
      type: String,
      required: true,
      index: true,
    },
    stages: {
      type: [StageSchema],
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

StageConfigSchema.plugin(toJSON);
StageConfigSchema.plugin(paginate);

const StageConfig = mongoose.model("StageConfig", StageConfigSchema);
module.exports = StageConfig;
