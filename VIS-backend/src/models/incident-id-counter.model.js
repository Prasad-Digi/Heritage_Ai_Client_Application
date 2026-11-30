const mongoose = require("mongoose");
const { v4 } = require("uuid");
const { toJSON, paginate } = require("./plugins");

const incidentIDCounterSchema = mongoose.Schema(
  {
    _id: { type: String, default: v4 },
    orgId: { type: String, ref: "Organisation", required: true },
    year: Number,
    seq: Number,
  },
  {
    timestamps: true,
  }
);

incidentIDCounterSchema.plugin(toJSON);
incidentIDCounterSchema.plugin(paginate);

incidentIDCounterSchema.index({ createdAt: 1 });

const IncidentIDCounter = mongoose.model(
  "IncidentIDCounter",
  incidentIDCounterSchema
);

module.exports = IncidentIDCounter;
