const httpStatus = require("http-status");
const catchAsync = require("../utils/catchAsync");
const service = require("../services/attendance-log.service");
const pick = require("../utils/pick");
const branchService = require("../services/branch.service");
const { applyCameraScope } = branchService;

const create = catchAsync(async (req, res) => {
  const doc = await service.create(req.body);
  res.status(httpStatus.CREATED).send(doc);
});

const query = catchAsync(async (req, res) => {
  const filter = pick(req.query, ["userId", "cameraId"]);
  const options = pick(req.query, ["page", "limit", "sortBy"]);
  filter.orgId = req.user.orgId;
  applyCameraScope(
    filter,
    "cameraId",
    await branchService.resolveBranchCameraIds(req.user.orgId, req.query.branch)
  );
  if (req.query.startDate || req.query.endDate) {
    filter.logTime = {};
    if (req.query.startDate) filter.logTime.$gte = new Date(req.query.startDate);
    if (req.query.endDate) filter.logTime.$lte = new Date(req.query.endDate);
  }
  options.populate = "userId cameraId";
  const doc = await service.query(filter, options);
  res.send(doc);
});

module.exports = {
  create,
  query,
};
