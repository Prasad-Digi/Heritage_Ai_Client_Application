const httpStatus = require("http-status");
const ApiError = require("../utils/ApiError");
const CameraSet = require("../models/camera-set.model");

const createCameraSet = async (body) => {
  const cameraSet = await CameraSet.create(body);
  return cameraSet;
};

const getCameraSets = async (filter, options) => {
  const categories = await CameraSet.paginate(filter, options);
  return categories;
};

const getCameraSetById = async (orgId, id) => {
  const cameraSet = await CameraSet.findOne({ orgId, _id: id, archive: false });
  if (!cameraSet) {
    throw new ApiError(httpStatus.NOT_FOUND, "Camera Set not found");
  }
  return cameraSet;
};

const updateCameraSetById = async (filter, updateBody) => {
  const cameraSet = await CameraSet.findOneAndUpdate(
    { ...filter },
    updateBody,
    {
      new: true,
    }
  );
  if (!cameraSet) {
    throw new ApiError(httpStatus.NOT_FOUND, "Camera Set not found");
  }
  return cameraSet;
};

const deleteCameraSetById = async (filter) => {
  const cameraSet = await CameraSet.findOneAndUpdate(
    { ...filter },
    { archive: true },
    {
      new: true,
    }
  );
  if (!cameraSet) {
    throw new ApiError(httpStatus.NOT_FOUND, "Camera Set not found");
  }
  return cameraSet;
};

module.exports = {
  createCameraSet,
  getCameraSets,
  getCameraSetById,
  updateCameraSetById,
  deleteCameraSetById,
};
