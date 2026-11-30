const httpStatus = require("http-status");
const catchAsync = require("../utils/catchAsync");
const categoryService = require("../services/category.service");
const pick = require("../utils/pick");

const createCategory = catchAsync(async (req, res) => {
  const { body, user } = req;
  body.orgId = user.orgId;
  const category = await categoryService.createCategory(body);
  res.status(httpStatus.CREATED).send(category);
});

const getCategories = catchAsync(async (req, res) => {
  const { query, user } = req;
  const filter = pick(query, ["name"]);
  filter.orgId = user.orgId;
  filter.archive = false;
  if (req.query.search) {
    filter.$or = [
      { name: { $regex: req.query.search, $options: "i" } },
      { description: { $regex: req.query.search, $options: "i" } },
    ];
  }
  const options = pick(query, ["sortBy", "limit", "page"]);
  options.populate =
    "stageOne stageTwo stageThree stageFour escalationMatrix.escalateTo";
  const result = await categoryService.queryCategories(filter, options);
  res.send(result);
});

const getCategoryById = catchAsync(async (req, res) => {
  const { params, user } = req;
  const category = await categoryService.getCategoryById(user.orgId, params.id);
  res.send(category);
});

const updateCategory = catchAsync(async (req, res) => {
  const { params, body, user } = req;
  const updated = await categoryService.updateCategoryById(
    { _id: params.id, orgId: user.orgId },
    body
  );
  res.send(updated);
});

const deleteCategory = catchAsync(async (req, res) => {
  const { params, user } = req;
  await categoryService.deleteCategoryById({
    _id: params.id,
    orgId: user.orgId,
    archive: false,
  });
  res.status(httpStatus.NO_CONTENT).send();
});

const getCatInfo = catchAsync(async (req, res) => {
  const apiKey = req.headers["apikey"];
  if (!apiKey || apiKey !== "5fed0ac2-5d58-4b18-9168-b4961a43cfc0") {
    throw new ApiError(httpStatus.UNAUTHORIZED, "Unauthorized");
  }
  const orgId = "c31bd826-c37f-4304-966d-63d314dbcdcc";
  const doc = await categoryService.getAllCategories(orgId);
  if (!doc) return res.status(httpStatus.NOT_FOUND).send();
  res.send(doc);
});

module.exports = {
  createCategory,
  getCategories,
  getCategoryById,
  updateCategory,
  deleteCategory,
  getCatInfo,
};
