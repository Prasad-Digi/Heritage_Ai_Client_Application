const httpStatus = require("http-status");
const ApiError = require("../utils/ApiError");
const Category = require("../models/category.model");

const createCategory = async (body) => {
  const category = await Category.create(body);
  return category;
};

const queryCategories = async (filter, options) => {
  const categories = await Category.paginate(filter, options);
  return categories;
};

const getCategoryById = async (orgId, id) => {
  const category = await Category.findOne({ orgId, _id: id, archive: false });
  if (!category) {
    throw new ApiError(httpStatus.NOT_FOUND, "Category not found");
  }
  return category;
};

const updateCategoryById = async (filter, updateBody) => {
  const category = await Category.findOneAndUpdate({ ...filter }, updateBody, {
    new: true,
  });
  if (!category) {
    throw new ApiError(httpStatus.NOT_FOUND, "Category not found");
  }
  return category;
};

const deleteCategoryById = async (filter) => {
  const category = await Category.findOneAndUpdate(
    { ...filter },
    { archive: true },
    {
      new: true,
    }
  );
  if (!category) {
    throw new ApiError(httpStatus.NOT_FOUND, "Category not found");
  }
  return category;
};

const getAllCategories = async (orgId) => {
  const category = await Category.find({ orgId, archive: false });
  return category;
};

module.exports = {
  createCategory,
  queryCategories,
  getCategoryById,
  updateCategoryById,
  deleteCategoryById,
  getAllCategories,
};
