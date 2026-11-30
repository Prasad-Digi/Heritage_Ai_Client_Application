const mongoose = require("mongoose");
const { v4 } = require("uuid");
const { toJSON, paginate } = require("./plugins");

const attachmentSchema = mongoose.Schema(
  {
    _id: {
      type: String,
      default: v4,
    },
    orgId: {
      type: String,
      ref: "Organisation",
      required: true,
    },
    incidentId: {
      type: String,
      ref: "Incident",
      required: true,
    },
    attachmentUrl: {
      type: String,
      required: true,
    },
    createdBy: {
      type: String,
      ref: "User",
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

attachmentSchema.plugin(toJSON);
attachmentSchema.plugin(paginate);
attachmentSchema.index({ createdAt: 1 });

const Attachment = mongoose.model("Attachment", attachmentSchema);
module.exports = Attachment;
