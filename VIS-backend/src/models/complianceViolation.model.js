const mongoose = require("mongoose");
const { v4 } = require("uuid");
const toJSON = require("./plugins/toJSON");
const paginate = require("./plugins/paginate");

const ComplianceViolationSchema = new mongoose.Schema(
  {
    _id: { type: String, default: v4 },
    orgId: { type: String, required: true },
    ruleId: {
      type: String,
      ref: "ComplianceRule",
      required: true,
    },
    violation: { type: String, required: true },
    type: {
      type: String,
      // enum: ["PPE", "SAFETY", "ACCESS", "BEHAVIORAL", "OTHERS"],
      default: "OTHERS",
    },
    severity: {
      type: String,
      // enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"],
      default: "LOW",
    },
    employee: {
      type: String,
      ref: "User",
    },
    location: {
      type: String,
    },
    camera: {
      type: String,
      ref: "Camera",
    },
    status: {
      type: String,
      // enum: ["DETECTED", "REVIEWING", "RESOLVED", "FALSE_POSITIVE"],
      default: "DETECTED",
    },
    timestamp: { type: Date, default: Date.now },
    meta: { type: Object, default: {} },
  },
  { timestamps: true, _id: false }
);

ComplianceViolationSchema.plugin(toJSON);
ComplianceViolationSchema.plugin(paginate);

const ComplianceViolation = mongoose.model(
  "ComplianceViolation",
  ComplianceViolationSchema
);

module.exports = ComplianceViolation;
