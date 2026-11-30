const httpStatus = require("http-status");
const catchAsync = require("../utils/catchAsync");
const departmentService = require("../services/department.service");
const userService = require("../services/user.service");
const shiftService = require("../services/shift.service");
const { bufferToStream } = require("../utils/buffer-to-stream");
const pick = require("../utils/pick");
const XLSX = require("xlsx");

const createDepartment = catchAsync(async (req, res) => {
  const { body, user } = req;
  body.orgId = user.orgId;
  const department = await departmentService.createDepartment(body);
  res.status(httpStatus.CREATED).send(department);
});

const queryDepartment = catchAsync(async (req, res) => {
  const { query, user } = req;
  const filter = pick(req.query, []);
  filter.orgId = user.orgId;
  filter.archive = false;
  if (req.query.search) {
    filter.$or = [
      { name: { $regex: req.query.search, $options: "i" } },
      { description: { $regex: req.query.search, $options: "i" } },
    ];
  }
  const options = pick(query, ["sortBy", "limit", "page"]);
  options.populate = "hod";
  const result = await departmentService.queryDepartments(filter, options);
  res.send(result);
});

const getDepartmentById = catchAsync(async (req, res) => {
  const { params, user } = req;
  const department = await departmentService.getDepartmentById({
    _id: params.id,
    orgId: user.orgId,
    archive: false,
  });
  res.send(department);
});

const updateDepartment = catchAsync(async (req, res) => {
  const { params, body, user } = req;
  const updated = await departmentService.updateDepartmentById(
    {
      _id: params.id,
      orgId: user.orgId,
      archive: false,
    },
    body
  );
  res.send(updated);
});

const downloadAllUsers = catchAsync(async (req, res) => {
  const { user, query, body } = req;
  const filter = {
    orgId: user.orgId,
    archive: false,
  };
  if (body.department) {
    filter.department = {
      $in: body.department,
    };
  }
  const result = await userService.getAllUsers(filter);
  const rowsData = userService.modifyForExcel(result);
  const ws = XLSX.utils.json_to_sheet(rowsData.allDataRows, {
    header: rowsData.headers,
  });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "All Users");
  const wbOpts = { bookType: "xlsx", type: "buffer" };
  const resp = XLSX.write(wb, wbOpts);
  const stream = bufferToStream(resp);
  return stream.pipe(res);
});

module.exports = {
  createDepartment,
  queryDepartment,
  getDepartmentById,
  updateDepartment,
  downloadAllUsers,
};
