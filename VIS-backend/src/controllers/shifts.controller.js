const httpStatus = require("http-status");
const catchAsync = require("../utils/catchAsync");
const shiftService = require("../services/shift.service");
const userService = require("../services/user.service");
const excelService = require("../services/excel.service");
const ApiError = require("../utils/ApiError");
const pick = require("../utils/pick");
const logger = require("../config/logger");
const fs = require("fs");

const createShift = catchAsync(async (req, res) => {
  const { body, user } = req;
  const existingShift = await shiftService.getOneShift({
    name: body.name,
    orgId: user.orgId,
  });
  if (existingShift) {
    throw new ApiError(
      httpStatus.CONFLICT,
      "Shift with same name already exists"
    );
  }
  body.orgId = user.orgId;
  const doc = await shiftService.createShift(body);
  res.status(httpStatus.CREATED).send(doc);
});

const queryShifts = catchAsync(async (req, res) => {
  const { user } = req;
  const filter = pick(req.query, ["_id"]);
  filter.orgId = user.orgId;
  const options = pick(req.query, ["sortBy", "limit", "page"]);
  const result = await shiftService.queryShifts(filter, options);
  const userFilter = {
    orgId: user.orgId,
  };
  if (req.body.department) {
    userFilter.department = {
      $in: req.body.department,
    };
  }
  const usersCount = await userService.countShiftUsers(userFilter);
  const shiftMap = new Map(
    usersCount.map((shift) => [shift.shiftId, shift.count])
  );
  result.results = result.results.map((shiftDoc) => {
    const shift = shiftDoc.toObject ? shiftDoc.toObject() : shiftDoc;
    return {
      ...shift,
      usersCount: shiftMap.get(shift._id.toString()) || 0,
    };
  });
  res.send(result);
});

const getShiftById = catchAsync(async (req, res) => {
  const { params, user } = req;
  const shift = await shiftService.getShiftById({
    id: params.id,
    orgId: user.orgId,
  });
  res.send(shift);
});

const updateShift = catchAsync(async (req, res) => {
  const { user, params, body } = req;
  body.orgId = user.orgId;
  const doc = await shiftService.updateShiftById(params.id, body);
  res.send(doc);
});

const uploadShiftUsers = catchAsync(async (req, res) => {
  const fileName = req.file.path;
  logger.info(`Dir name in bulk upload ${fileName}`);
  const rows = excelService.readClaimsExcel(fileName);
  if (fs.existsSync(fileName)) {
    fs.unlinkSync(fileName);
  }
  await shiftService.uploadShiftUsers(rows, req.user.orgId);
  res.send({
    success: true,
  });
});

module.exports = {
  createShift,
  queryShifts,
  getShiftById,
  updateShift,
  uploadShiftUsers,
};
