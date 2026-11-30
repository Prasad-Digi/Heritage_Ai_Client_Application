const httpStatus = require("http-status");
const ApiError = require("../utils/ApiError");
const Department = require("../models/department.model");

// Create a new department
const createDepartment = async (body) => {
  const doc = await Department.create(body);
  return doc;
};

// Query departments with filters and options
const queryDepartments = async (filter, options) => {
  const departments = await Department.paginate(filter, options);
  return departments;
};

// Get department by ID
const getDepartmentById = async (filter) => {
  const doc = await Department.findOne({ ...filter });
  if (!doc) {
    throw new ApiError(httpStatus.NOT_FOUND, "Department not found");
  }
  return doc;
};

// Update department by ID
const updateDepartmentById = async (filter, updateBody) => {
  const doc = await Department.findOneAndUpdate(
    {
      ...filter,
    },
    updateBody,
    {
      new: true,
    }
  );
  if (!doc) {
    throw new ApiError(httpStatus.NOT_FOUND, "Department not found");
  }
  return doc;
};

const getAllDepartmentsByFilter = async (filter) => {
  const doc = await Department.find({ ...filter });
  if (!doc) {
    throw new ApiError(httpStatus.NOT_FOUND, "Department not found");
  }
  return doc;
};

module.exports = {
  createDepartment,
  queryDepartments,
  getDepartmentById,
  updateDepartmentById,
  getAllDepartmentsByFilter,
};
