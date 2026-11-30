const httpStatus = require("http-status");
const catchAsync = require("../utils/catchAsync");
const cameraSetService = require("../services/camera-set.service");
const pick = require("../utils/pick");

const createCameraSet = catchAsync(async (req, res) => {
  const { body, user } = req;
  body.orgId = user.orgId;
  const cameraSet = await cameraSetService.createCameraSet(body);
  res.status(httpStatus.CREATED).send(cameraSet);
});

const getCameraSets = catchAsync(async (req, res) => {
  const { query, user } = req;
  const filter = pick(query, []);
  filter.orgId = user.orgId;
  filter.archive = false;
  if (req.query.search) {
    filter.name = { $regex: req.query.search, $options: "i" };
  }
  const options = pick(query, ["sortBy", "limit", "page"]);
  const result = await cameraSetService.getCameraSets(filter, options);
  res.send(result);
});

const getCameraSetById = catchAsync(async (req, res) => {
  const { params, user } = req;
  const cameraSet = await cameraSetService.getCameraSetById(
    user.orgId,
    params.id
  );
  res.send(cameraSet);
});

const updateCameraSet = catchAsync(async (req, res) => {
  const { params, body, user } = req;
  const updated = await cameraSetService.updateCameraSetById(
    { _id: params.id, orgId: user.orgId },
    body
  );
  res.send(updated);
});

const deleteCameraSet = catchAsync(async (req, res) => {
  const { params, user } = req;
  await cameraSetService.deleteCameraSetById({
    _id: params.id,
    orgId: user.orgId,
    archive: false,
  });
  res.status(httpStatus.NO_CONTENT).send();
});

module.exports = {
  createCameraSet,
  getCameraSets,
  getCameraSetById,
  updateCameraSet,
  deleteCameraSet,
};
