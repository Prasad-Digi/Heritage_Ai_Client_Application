const mongoose = require("mongoose");
const { v4 } = require("uuid");
const toJSON = require("./plugins/toJSON");
const paginate = require("./plugins/paginate");

const ComplianceRuleSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: v4,
    },
    orgId: { type: String, required: true },
    // code: { type: String, required: true },
    rule: { type: String, required: true },
    description: { type: String, required: true },
    type: {
      type: String,
      // enum: ["PPE", "SAFETY", "ACCESS", "BEHAVIORAL", "OTHERS"],
      default: "OTHERS",
    },
    locations: {
      type: [String],
    },
    violations: {
      type: Number,
      default: 0,
    },
    accuracy: {
      type: Number,
      default: 0,
    },
    active: { type: Boolean, default: true },
  },
  { timestamps: true, _id: false }
);
ComplianceRuleSchema.plugin(toJSON);
ComplianceRuleSchema.plugin(paginate);

const ComplianceRule = mongoose.model("ComplianceRule", ComplianceRuleSchema);
module.exports = ComplianceRule;
