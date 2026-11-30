const catchAsync = require("../utils/catchAsync");
const Camera = require("../models/camera.model");
const Incident = require("../models/incident.model");
const ComplianceRule = require("../models/complianceRule.model");
const ComplianceViolation = require("../models/complianceViolation.model");
const User = require("../models/user.model");

const search = catchAsync(async (req, res) => {
  const orgId = Number(req.query.orgId);
  const q = req.query.q || "";
  const regex = new RegExp(q, "i");

  const [cameras, incidents, rules, violations, users] = await Promise.all([
    Camera.find({ orgId, $or: [{ name: regex }, { location: regex }] }).limit(10),
    Incident.find({ orgId, $or: [{ title: regex }, { description: regex }, { type: regex }] }).limit(10),
    ComplianceRule.find({ orgId, $or: [{ code: regex }, { name: regex }] }).limit(10),
    ComplianceViolation.find({ orgId, $or: [{ violation: regex }, { location: regex }, { employee: regex }] }).limit(10),
    User.find({ orgId, $or: [{ name: regex }, { email: regex }] }).limit(10)
  ]);

  const map = (type, items, to) => items.map((d) => ({
    type,
    id: d._id,
    title: d.name || d.title || d.code || d.violation || d.email,
    subtitle: d.location || d.type || d.severity || "",
    navigateTo: `${to}/${d._id}`
  }));

  const results = [
    ...map("camera", cameras, "/cameras"),
    ...map("incident", incidents, "/incidents"),
    ...map("rule", rules, "/compliance/rules"),
    ...map("violation", violations, "/compliance/violations"),
    ...map("user", users, "/users")
  ];

  res.send({ query: q, count: results.length, results });
});

module.exports = { search };
