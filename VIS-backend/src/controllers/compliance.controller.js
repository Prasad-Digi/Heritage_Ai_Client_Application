const httpStatus = require("http-status");
const catchAsync = require("../utils/catchAsync");
const service = require("../services/compliance.service");

const createRule = catchAsync(async (req, res) => {
  const { body, user } = req;
  body.orgId = user.orgId;
  const doc = await service.createRule(body);
  res.status(httpStatus.CREATED).send(doc);
});

const listRules = catchAsync(async (req, res) => {
  const { user } = req;
  const { orgId, page, limit, sortBy, search, type, active } = req.query;
  const filter = { orgId: Number(orgId) };
  if (search)
    filter.$or = [
      { code: new RegExp(search, "i") },
      { name: new RegExp(search, "i") },
    ];
  if (type) filter.type = type;
  if (typeof active !== "undefined") filter.active = active === "true";
  filter.orgId = user.orgId;
  const result = await service.listRules(filter, { page, limit, sortBy });
  res.send(result);
});

const updateRule = catchAsync(async (req, res) => {
  const { user, body } = req;
  body.orgId = user.orgId;
  const doc = await service.updateRule(req.params.id, body);
  if (!doc) return res.status(httpStatus.NOT_FOUND).send();
  res.send(doc);
});

const removeRule = catchAsync(async (req, res) => {
  await service.removeRule(Number(req.params.id));
  res.status(httpStatus.NO_CONTENT).send();
});

const createViolation = catchAsync(async (req, res) => {
  const { body, user } = req;
  body.orgId = user.orgId;
  const doc = await service.createViolation(body);
  res.status(httpStatus.CREATED).send(doc);
});

const listViolations = catchAsync(async (req, res) => {
  const { user } = req;
  const {
    orgId,
    page,
    limit,
    sortBy,
    startDate,
    endDate,
    type,
    severity,
    status,
    employee,
    location,
    search,
  } = req.query;
  const filter = { orgId: orgId };
  if (type) filter.type = type;
  if (severity) filter.severity = severity;
  if (status) filter.status = status;
  if (employee) filter.employee = new RegExp(employee, "i");
  if (location) filter.location = new RegExp(location, "i");
  if (startDate || endDate) filter.timestamp = {};
  if (startDate) filter.timestamp.$gte = new Date(startDate);
  if (endDate) filter.timestamp.$lte = new Date(endDate);
  if (search) filter.$or = [{ violation: new RegExp(search, "i") }];
  filter.orgId = user.orgId;
  const result = await service.listViolations(filter, {
    page,
    limit,
    sortBy,
    populate: "employee",
  });
  res.send(result);
});

const updateViolation = catchAsync(async (req, res) => {
  const { user, body } = req;
  body.orgId = user.orgId;
  const doc = await service.updateViolation(req.params.id, body);
  if (!doc) return res.status(httpStatus.NOT_FOUND).send();
  res.send(doc);
});

const removeViolation = catchAsync(async (req, res) => {
  await service.removeViolation(Number(req.params.id));
  res.status(httpStatus.NO_CONTENT).send();
});

module.exports = {
  createRule,
  listRules,
  updateRule,
  removeRule,
  createViolation,
  listViolations,
  updateViolation,
  removeViolation,
};
