const mongoose = require("mongoose");
const { v4 } = require("uuid");
const toJSON = require("./plugins/toJSON");
const paginate = require("./plugins/paginate");

const CameraSetSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: v4,
    },
    orgId: {
      type: String,
      ref: "Organisation",
      required: true,
      index: true,
    },
    name: {
      type: String,
      unique: true,
      required: true,
    },
    entry: {
      type: [String],
      ref: "Camera",
      required: true,
    },
    exit: {
      type: [String],
      ref: "Camera",
      required: true,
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
CameraSetSchema.plugin(toJSON);
CameraSetSchema.plugin(paginate);
CameraSetSchema.index({ orgId: 1, type: 1 });

const CameraSet = mongoose.model("Camera-Set", CameraSetSchema);
module.exports = CameraSet;
