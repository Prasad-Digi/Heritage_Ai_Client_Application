const httpStatus = require("http-status");
const catchAsync = require("../utils/catchAsync");
const branchService = require("../services/branch.service");
const pick = require("../utils/pick");

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const createBranch = catchAsync(async (req, res) => {
  const { body, user } = req;
  body.orgId = user.orgId;
  const branch = await branchService.createBranch(body);
  res.status(httpStatus.CREATED).send(branch);
});

const queryBranches = catchAsync(async (req, res) => {
  const { query, user } = req;
  const filter = { orgId: user.orgId, archive: false };
  if (query.search) {
    const search = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [{ name: search }, { description: search }];
  }
  const options = pick(query, ["sortBy", "limit", "page"]);
  const result = await branchService.queryBranches(filter, options);
  res.send(result);
});

const getAllBranches = catchAsync(async (req, res) => {
  const result = await branchService.getAllBranches(req.user.orgId);
  res.send(result);
});

const getBranchById = catchAsync(async (req, res) => {
  const { params, user } = req;
  const branch = await branchService.getBranchById({
    _id: params.id,
    orgId: user.orgId,
    archive: false,
  });
  res.send(branch);
});

const updateBranch = catchAsync(async (req, res) => {
  const { params, body, user } = req;
  const updated = await branchService.updateBranchById(
    { _id: params.id, orgId: user.orgId, archive: false },
    body
  );
  res.send(updated);
});

const deleteBranch = catchAsync(async (req, res) => {
  const { params, user } = req;
  await branchService.deleteBranchById({
    _id: params.id,
    orgId: user.orgId,
    archive: false,
  });
  res.status(httpStatus.NO_CONTENT).send();
});

const syncFromCameras = catchAsync(async (req, res) => {
  const result = await branchService.syncBranchesFromCameras(req.user.orgId);
  res.send(result);
});

module.exports = {
  createBranch,
  queryBranches,
  getAllBranches,
  getBranchById,
  updateBranch,
  deleteBranch,
  syncFromCameras,
};
