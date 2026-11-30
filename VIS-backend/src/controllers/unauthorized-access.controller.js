const httpStatus = require("http-status");
const pick = require("../utils/pick");
const XLSX = require("xlsx");
const ExcelJS = require("exceljs");
const catchAsync = require("../utils/catchAsync");
const unauthorizedAccessService = require("../services/unauthorized-access.service");
const branchService = require("../services/branch.service");
const { applyCameraScope } = branchService;
const { bufferToStream } = require("../utils/buffer-to-stream");

const queryUnauthorizedAccess = catchAsync(async (req, res) => {
  const filter = pick(req.query, ["userAssigned", "camera", "category"]);
  applyCameraScope(
    filter,
    "camera",
    await branchService.resolveBranchCameraIds(req.user.orgId, req.query.branch)
  );
  if (req.query.q) {
    filter._id = {
      $regex: req.query.q,
      $options: "i",
    };
  }
  filter.orgId = req.user.orgId;
  if (req.query.startDate || req.query.endDate) {
    filter.createdAt = {};
    if (req.query.startDate) {
      filter.createdAt.$gte = new Date(req.query.startDate);
    }
    if (req.query.endDate) {
      const end = new Date(req.query.endDate);
      end.setHours(23, 59, 59, 999);
      filter.createdAt.$lte = end;
    }
  }

  const options = pick(req.query, ["sortBy", "limit", "page"]);
  options.populate = "camera category";
  if (!req.query.download) {
    const result = await unauthorizedAccessService.queryUnauthorizedAccess(
      filter,
      options
    );
    return res.send(result);
  }
  const result = await unauthorizedAccessService.getAllUnauthorizedAccess(
    filter
  );
  const rowsData = unauthorizedAccessService.modifyForExcel(result);
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Unauthorized Access");

  // ---- Add header row ----
  worksheet.addRow(rowsData.headers);
  const headerRow = worksheet.getRow(1);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } }; // white text
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "808080" }, // blue background
    };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" },
    };
  });

  // ---- Add all data rows ----
  rowsData.allDataRows.forEach((r) => {
    worksheet.addRow(Object.values(r));
  });

  // ---- Compute summary ----
  const totalRows = rowsData.allDataRows.length;
  const uniqueCameras = new Set(rowsData.allDataRows.map((r) => r.Camera)).size;
  const uniqueCategories = new Set(rowsData.allDataRows.map((r) => r.Category))
    .size;

  // ---- Add summary section ----
  worksheet.addRow([]); // blank line
  const summaryTitleRow = worksheet.addRow(["Summary"]);
  worksheet.mergeCells(`A${summaryTitleRow.number}:B${summaryTitleRow.number}`);
  summaryTitleRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 13 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "808080" }, // blue background
    };
    cell.alignment = { horizontal: "center", vertical: "middle" };
  });
  worksheet.addRow([]); // blank line
  // Metric/Value header
  const metricHeaderRow = worksheet.addRow(["Metric", "Value"]);
  metricHeaderRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } }; // white text
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "808080" }, // black background
    };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" },
    };
  });

  // Add summary values
  worksheet.addRow(["Total Records", totalRows]);
  worksheet.addRow(["Unique Cameras", uniqueCameras]);
  worksheet.addRow(["Unique Categories", uniqueCategories]);

  // ---- Auto-size columns ----
  worksheet.columns.forEach((col) => {
    let maxLength = 15;
    col.eachCell({ includeEmpty: true }, (cell) => {
      const len = cell.value ? cell.value.toString().length : 0;
      if (len > maxLength) maxLength = len;
    });
    col.width = maxLength + 2;
  });

  // ---- Stream Excel to response ----
  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
  res.setHeader(
    "Content-Disposition",
    "attachment; filename=unauthorized_access_report.xlsx"
  );

  await workbook.xlsx.write(res);
  res.end();
});

const assignUserUnauthorizedAccess = catchAsync(async (req, res) => {
  const { id } = req.params;
  const { user, body } = req;
  const doc = await unauthorizedAccessService.assignUserUnauthorizedAccess(
    {
      _id: id,
      orgId: user.orgId,
    },
    body
  );
  res.status(httpStatus.CREATED).send(doc);
});

const closeUnauthorizedAccess = catchAsync(async (req, res) => {
  const { id } = req.params;
  const { user, body } = req;
  const doc = await unauthorizedAccessService.closeUnauthorizedAccess(
    {
      _id: id,
      userAssigned: user._id,
      orgId: user.orgId,
    },
    body
  );
  res.status(httpStatus.CREATED).send(doc);
});

const createUaCategory = catchAsync(async (req, res) => {
  const { user, body } = req;
  body.orgId = user.orgId;
  const doc = await unauthorizedAccessService.createUaCategory(body);
  res.status(httpStatus.CREATED).send(doc);
});

const getUnauthorizedAccessStats = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const now = new Date();
  const startDate = new Date(now);
  startDate.setDate(now.getDate() - 30);
  startDate.setHours(0, 0, 0, 0);

  const endDate = new Date(now);
  endDate.setDate(now.getDate() - 1);
  endDate.setHours(23, 59, 59, 999);
  const filter = {
    orgId,
    logTime: {
      $gte: startDate,
      $lte: endDate,
    },
  };
  applyCameraScope(
    filter,
    "camera",
    await branchService.resolveBranchCameraIds(orgId, req.query.branch)
  );
  const result = await unauthorizedAccessService.getUnauthorizedAccessStats(
    filter
  );
  res.send(result);
});

module.exports = {
  queryUnauthorizedAccess,
  assignUserUnauthorizedAccess,
  closeUnauthorizedAccess,
  createUaCategory,
  getUnauthorizedAccessStats,
};
