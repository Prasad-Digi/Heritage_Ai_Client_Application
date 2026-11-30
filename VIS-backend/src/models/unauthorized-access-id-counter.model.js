const mongoose = require("mongoose");
const { v4 } = require("uuid");
const { toJSON, paginate } = require("./plugins");

const unAuthorizedAccessIDCounterSchema = mongoose.Schema(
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
    year: Number,
    seq: Number,
  },
  {
    timestamps: true,
  }
);

unAuthorizedAccessIDCounterSchema.plugin(toJSON);
unAuthorizedAccessIDCounterSchema.plugin(paginate);

unAuthorizedAccessIDCounterSchema.index({ createdAt: 1 });

const UnAuthorizedAccessIDCounter = mongoose.model(
  "unauthorized-access-id-counter",
  unAuthorizedAccessIDCounterSchema
);

module.exports = UnAuthorizedAccessIDCounter;
