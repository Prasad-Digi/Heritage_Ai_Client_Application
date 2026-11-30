const mongoose = require("mongoose");
const { v4 } = require("uuid");
const { toJSON, paginate } = require("./plugins");

const commentSchema = mongoose.Schema(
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
    comment: {
      type: String,
      required: true,
    },
    incidentId: {
      type: String,
      ref: "Incident",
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

commentSchema.plugin(toJSON);
commentSchema.plugin(paginate);
commentSchema.index({ createdAt: 1 });

const Comment = mongoose.model("Comment", commentSchema);
module.exports = Comment;
