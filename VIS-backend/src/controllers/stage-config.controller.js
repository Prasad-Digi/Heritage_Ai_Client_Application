const httpStatus = require("http-status");
const catchAsync = require("../utils/catchAsync");
const stageConfigService = require("../services/stage-config.service");
const pick = require("../utils/pick");

const createStageConfig = catchAsync(async (req, res) => {
  const { body, user } = req;
  body.orgId = user.orgId;
  const doc = await stageConfigService.createStageConfig(body);
  res.status(httpStatus.CREATED).send(doc);
});

const getStageConfig = catchAsync(async (req, res) => {
  const filter = pick(req.query, []);
  filter.orgId = req.user.orgId;
  const options = pick(req.query, ["sortBy", "limit", "page"]);
  const doc = await stageConfigService.getStageConfig(filter, options);
  if (!doc) return res.status(httpStatus.NOT_FOUND).send();
  res.send(doc);
});

const getStageConfigById = catchAsync(async (req, res) => {
  const doc = await stageConfigService.getStageConfigById(req.params.id);
  if (!doc) return res.status(httpStatus.NOT_FOUND).send();
  res.send(doc);
});

const updateStageConfig = catchAsync(async (req, res) => {
  const { body, user } = req;
  body.orgId = user.orgId;
  const filter = {
    _id: req.params.id,
    orgId: user.orgId,
  };
  const doc = await stageConfigService.updateStageConfig(filter, body);
  if (!doc) return res.status(httpStatus.NOT_FOUND).send();
  res.send(doc);
});

module.exports = {
  createStageConfig,
  getStageConfig,
  getStageConfigById,
  updateStageConfig,
};
