const catchAsync = require("../utils/catchAsync");
const pick = require("../utils/pick");
const service = require("../services/audit.service");

const list = catchAsync(async (req, res) => {
  const filter = { orgId: Number(req.query.orgId) };
  const options = pick(req.query, ["page", "limit", "sortBy"]);
  const logs = await service.listAuditLogs(filter, options);
  res.send(logs);
});

module.exports = { list };
