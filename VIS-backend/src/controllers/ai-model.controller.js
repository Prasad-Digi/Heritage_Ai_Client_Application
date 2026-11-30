// controllers/aiModel.controller.js
const httpStatus = require("http-status");
const catchAsync = require("../utils/catchAsync");
const aiModelService = require("../services/aiModel.service");

const create = catchAsync(async (req, res) => {
  const { user } = req;
  const data = { ...req.body, orgId: user.orgId };
  const model = await aiModelService.createModel(data);
  res.status(httpStatus.CREATED).send(model);
});

const list = catchAsync(async (req, res) => {
  const { user } = req;
  const {
    page,
    limit,
    sortBy,
    name,
    target_fps,
    labels, // comma-separated list: "fire,smoke"
    minConf,
    maxConf,
    minIou,
    maxIou,
    search,
  } = req.query;

  const filter = { orgId: user.orgId };

  if (name) filter.name = new RegExp(name, "i");
  if (typeof target_fps !== "undefined") filter.target_fps = Number(target_fps);

  // labels can be searched two ways:
  // 1) exact membership using $in (any of provided labels)
  if (labels) {
    const arr = labels
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (arr.length) filter.labels = { $in: arr };
  }

  // numeric ranges
  if (minConf || maxConf) {
    filter.conf = {};
    if (minConf) filter.conf.$gte = Number(minConf);
    if (maxConf) filter.conf.$lte = Number(maxConf);
  }
  if (minIou || maxIou) {
    filter.iou = {};
    if (minIou) filter.iou.$gte = Number(minIou);
    if (maxIou) filter.iou.$lte = Number(maxIou);
  }

  // free-text search across name and labels
  if (search) {
    const rx = new RegExp(search, "i");
    filter.$or = [{ name: rx }, { labels: rx }];
  }

  const options = { page, limit, sortBy };
  const result = await aiModelService.queryModels(filter, options);
  res.send(result);
});

const get = catchAsync(async (req, res) => {
  const doc = await aiModelService.getById(req.params.id);
  if (!doc) return res.status(httpStatus.NOT_FOUND).send();
  res.send(doc);
});

const update = catchAsync(async (req, res) => {
  const { user, body } = req;
  body.orgId = user.orgId; // org-scoped updates
  const doc = await aiModelService.updateById(req.params.id, body);
  if (!doc) return res.status(httpStatus.NOT_FOUND).send();
  res.send(doc);
});

const remove = catchAsync(async (req, res) => {
  const { user } = req;
  await aiModelService.removeById(req.params.id, user.orgId);
  res.status(httpStatus.NO_CONTENT).send();
});

module.exports = { create, list, get, update, remove };
