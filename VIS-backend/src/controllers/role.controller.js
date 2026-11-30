const httpStatus = require("http-status");
const catchAsync = require("../utils/catchAsync");
const service = require("../services/role.service");

const create = catchAsync(async (req, res) => {
  const { user } = req;
  const data = req.body;
  data.orgId = user.orgId;

  const doc = await service.createRole(data);
  res.status(httpStatus.CREATED).send(doc);
});

const list = catchAsync(async (req, res) => {
  await service.updateUserCount();
  const { user } = req;
  const { page, limit, sortBy, search } = req.query;
  const filter = {
    orgId: user.orgId,
  };
  if (search) filter.$or = [{ name: new RegExp(search, "i") }];
  const result = await service.listRoles(filter, { page, limit, sortBy });
  res.send(result);
});

const get = catchAsync(async (req, res) => {
  const doc = await service.getRole(req.params.id);
  if (!doc) return res.status(httpStatus.NOT_FOUND).send();
  res.send(doc);
});

const update = catchAsync(async (req, res) => {
  const doc = await service.updateRole(req.params.id, req.body);
  if (!doc) return res.status(httpStatus.NOT_FOUND).send();
  res.send(doc);
});

const remove = catchAsync(async (req, res) => {
  await service.removeRole(req.params.id);
  res.status(httpStatus.NO_CONTENT).send();
});

module.exports = { create, list, get, update, remove };
