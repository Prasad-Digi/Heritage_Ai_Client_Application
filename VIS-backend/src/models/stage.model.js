const mongoose = require("mongoose");
const { v4 } = require("uuid");
const toJSON = require("./plugins/toJSON");
const paginate = require("./plugins/paginate");

const stageSchema = new mongoose.Schema(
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
    incidentId: {
      type: String,
      ref: "Incident",
      required: true,
    },
    stageConfig: {
      type: String,
      ref: "StageConfig",
      required: true,
    },
    displayName: {
      type: String,
      required: true,
    },
    stageNumber: {
      type: Number,
      required: true,
    },
    approverRole: {
      type: String,
      required: true,
    },
    archive: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true, _id: false }
);
stageSchema.plugin(toJSON);
stageSchema.plugin(paginate);
module.exports = mongoose.model("Stage", stageSchema);
