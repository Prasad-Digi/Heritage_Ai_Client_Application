const mongoose = require("mongoose");
const { toJSON, paginate } = require("./plugins");

const unAuthorizedAccessSchema = mongoose.Schema(
  {
    _id: {
      type: String,
      required: true,
    },
    eventId: {
      type: String,
      unique: true,
      required: true,
    },
    orgId: {
      type: String,
      ref: "Organisation",
      required: true,
    },
    camera: {
      type: String,
      ref: "Camera",
      required: true,
    },
    category: {
      type: String,
      ref: "Category",
      required: true,
    },
    parent: {
      type: String,
      ref: "Category",
      default: null,
    },
    location: {
      type: String,
      required: true,
    },
    logTime: {
      type: Date,
      required: true,
    },
    evidenceVideos: {
      type: [String],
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

unAuthorizedAccessSchema.plugin(toJSON);
unAuthorizedAccessSchema.plugin(paginate);

unAuthorizedAccessSchema.index({ createdAt: 1 });
unAuthorizedAccessSchema.index({ orgId: 1, createdAt: -1 });
unAuthorizedAccessSchema.index({ orgId: 1, camera: 1, createdAt: -1 });

const UnAuthorizedAccess = mongoose.model(
  "unauthorized-access",
  unAuthorizedAccessSchema
);

module.exports = UnAuthorizedAccess;
