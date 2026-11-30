const httpStatus = require("http-status");
const catchAsync = require("../utils/catchAsync");
const service = require("../services/organisation.service");

const createOrganisation = catchAsync(async (req, res) => {
  const doc = await service.createOrganisation(req.body);
  res.status(httpStatus.CREATED).send(doc);
});
const list = catchAsync(async (req, res) => {
  const { user } = req;
  const { page, limit, sortBy, search } = req.query;
  const filter = {};
  const result = await service.listOrg(filter, { page, limit, sortBy });
  res.send(result);
});
module.exports = {
  createOrganisation,
  list,
};
