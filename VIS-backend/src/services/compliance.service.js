const dayjs = require("dayjs");
const ComplianceRule = require("../models/complianceRule.model");
const ComplianceViolation = require("../models/complianceViolation.model");

const createRule = async (data) => {
  return await ComplianceRule.create(data);
};

const listRules = (filter, options) => ComplianceRule.paginate(filter, options);
const updateRule = async (id, body) => {
  const doc = await ComplianceRule.findOne({ _id: id, orgId: body.orgId });
  if (!doc) return null;
  Object.assign(doc, body);
  return doc.save();
};
const removeRule = (id) => ComplianceRule.findByIdAndDelete(id);

const createViolation = (data) => ComplianceViolation.create(data);
const listViolations = (filter, options) =>
  ComplianceViolation.paginate(filter, options);
const updateViolation = async (id, body) => {
  const doc = await ComplianceViolation.findOne({ _id: id, orgId: body.orgId });
  if (!doc) return null;
  Object.assign(doc, body);
  return doc.save();
};
const removeViolation = (id) => ComplianceViolation.findByIdAndDelete(id);

const complianceScore = async (orgId) => {
  const now = dayjs();
  const last30Start = now.subtract(30, "day").toDate();
  const prev30Start = now.subtract(60, "day").toDate();
  const prev30End = last30Start;
  const ppe = { orgId, type: "PPE" };
  const [curr, prev] = await Promise.all([
    ComplianceViolation.countDocuments({
      ...ppe,
      timestamp: { $gte: last30Start },
    }),
    ComplianceViolation.countDocuments({
      ...ppe,
      timestamp: { $gte: prev30Start, $lt: prev30End },
    }),
  ]);
  const changePct = prev > 0 ? ((prev - curr) / prev) * 100 : 0;
  const score = Math.max(0, Math.min(100, 100 - curr));
  return { score, changePct, curr, prev };
};

module.exports = {
  createRule,
  listRules,
  updateRule,
  removeRule,
  createViolation,
  listViolations,
  updateViolation,
  removeViolation,
  complianceScore,
};
