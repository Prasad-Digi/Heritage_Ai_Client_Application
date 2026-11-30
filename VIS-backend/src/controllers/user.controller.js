const httpStatus = require("http-status");
const catchAsync = require("../utils/catchAsync");
const pick = require("../utils/pick");
const userService = require("../services/user.service");
const branchService = require("../services/branch.service");

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const list = catchAsync(async (req, res) => {
  const { user } = req;
  const filter = pick(req.query, ["name", "email"]);
  const options = pick(req.query, ["sortBy", "limit", "page"]);
  filter.archive = false;
  filter.orgId = user.orgId;
  if (typeof req.query.branch === "string" && req.query.branch.trim()) {
    filter.branch = new RegExp(
      `^\\s*${escapeRegex(req.query.branch.trim())}\\s*$`,
      "i"
    );
  }
  if (req.query.search) {
    filter.$or = [
      { name: { $regex: req.query.search, $options: "i" } },
      { email: { $regex: req.query.search, $options: "i" } },
      { code: { $regex: req.query.search, $options: "i" } },
    ];
  }
  options.populate = "roleId";
  const result = await userService.queryUsers(filter, options);
  res.send(result);
});

const get = catchAsync(async (req, res) => {
  const { user } = req;
  const u = await userService.getUserByFilter({
    _id: req.params.id,
    orgId: user.orgId,
  });
  if (!u) return res.status(httpStatus.NOT_FOUND).send();
  res.send(u);
});

const update = catchAsync(async (req, res) => {
  const { user, body } = req;
  body.orgId = user.orgId;
  if (body.branch !== undefined) {
    body.branch = body.branch
      ? await branchService.resolveBranchName(user.orgId, body.branch)
      : "";
  }
  const u = await userService.updateUserById(req.params.id, body);
  res.send(u);
});

const remove = catchAsync(async (req, res) => {
  const { user } = req;
  const orgId = user.orgId;
  await userService.deleteUserById(req.params.id, orgId);
  res.status(httpStatus.NO_CONTENT).send();
});

const search = catchAsync(async (req, res) => {
  const { query, user } = req;
  const filter = {};
  if (query.searchTerm) {
    filter.name = {
      $regex: query.searchTerm,
      $options: "i",
    };
  }
  filter.orgId = user.orgId;
  filter.archive = false;
  const options = pick(query, ["sortBy", "limit", "page"]);
  const result = await userService.queryUsers(filter, options);
  res.send(result);
});

module.exports = {
  list,
  get,
  update,
  remove,
  search,
};
