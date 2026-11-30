const httpStatus = require("http-status");
const catchAsync = require("../utils/catchAsync");
const cameraService = require("../services/camera.service");
const organisationService = require("../services/organisation.service");
const branchService = require("../services/branch.service");

const ApiError = require("../utils/ApiError");

const create = catchAsync(async (req, res) => {
  const { user } = req;
  const data = req.body;
  if (data.status === "offline" && !data.offlineSince)
    data.offlineSince = new Date();
  data.orgId = user.orgId;
  data.branch = await branchService.resolveBranchName(user.orgId, data.branch);
  const camera = await cameraService.createCamera(data);
  res.status(httpStatus.CREATED).send(camera);
});

const list = catchAsync(async (req, res) => {
  const { user } = req;
  const {
    orgId,
    page,
    limit,
    sortBy,
    name,
    location,
    status,
    type,
    tags,
    search,
  } = req.query;
  const filter = { orgId: Number(orgId) };
  if (name) filter.name = new RegExp(name, "i");
  if (location) filter.location = new RegExp(location, "i");
  if (status) filter.status = status;
  if (type) filter.type = type;
  if (tags) filter.tags = { $in: tags.split(",") };
  if (search)
    filter.$or = [
      { name: new RegExp(search, "i") },
      { location: new RegExp(search, "i") },
    ];
  filter.orgId = user.orgId;
  const options = { page, limit, sortBy };
  const result = await cameraService.queryCameras(filter, options);
  res.send(result);
});

const get = catchAsync(async (req, res) => {
  const doc = await cameraService.getById(req.params.id);
  if (!doc) return res.status(httpStatus.NOT_FOUND).send();
  res.send(doc);
});

const update = catchAsync(async (req, res) => {
  if (req.body.status === "offline" && !req.body.offlineSince)
    req.body.offlineSince = new Date();
  const { user, body } = req;
  body.orgId = user.orgId;
  if (body.branch !== undefined) {
    body.branch = await branchService.resolveBranchName(user.orgId, body.branch);
  }
  const doc = await cameraService.updateById(req.params.id, body);
  if (!doc) return res.status(httpStatus.NOT_FOUND).send();
  res.send(doc);
});

const remove = catchAsync(async (req, res) => {
  const { user } = req;
  await cameraService.removeById(req.params.id, user.orgId);
  res.status(httpStatus.NO_CONTENT).send();
});

const stats = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const result = await cameraService.aggregateStats(orgId);
  res.send(result);
});

const getCamInfo = catchAsync(async (req, res) => {
  const apiKey = req.headers["apikey"];
  // if (!apiKey || apiKey !== "5fed0ac2-5d58-4b18-9168-b4961a43cfc0") {
  //   throw new ApiError(httpStatus.UNAUTHORIZED, "Unauthorized");
  // }
  // const orgId = "c31bd826-c37f-4304-966d-63d314dbcdcc";
  if (!apiKey) {
    throw new ApiError(httpStatus.UNAUTHORIZED, "Unauthorized");
  }
  const org = await organisationService.getOrgByFilter({ apiKey });
  if (!org) return res.status(httpStatus.NOT_FOUND).send();
  const orgId = org._id;
  const doc = await cameraService.getAllCameras({ orgId });
  if (!doc) return res.status(httpStatus.NOT_FOUND).send();
  const finalDoc = doc.map((cam) => {
    return {
      ...cam,
      headcount: {},
    };
  });
  res.send(finalDoc);
});

const getAllCams = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const result = await cameraService.getAllCameras({ orgId });
  res.send(result);
});

module.exports = {
  create,
  list,
  get,
  update,
  remove,
  stats,
  getCamInfo,
  getAllCams,
};
