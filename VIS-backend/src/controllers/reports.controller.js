const httpStatus = require("http-status");
const catchAsync = require("../utils/catchAsync");
const reportsService = require("../services/reports.service");
const attendanceService = require("../services/attendance-log.service");
const departmentService = require("../services/department.service");
const userService = require("../services/user.service");
const shiftService = require("../services/shift.service");
const cameraSetService = require("../services/camera-set.service");
const incidentService = require("../services/incident.service");

const pick = require("../utils/pick");
const XLSX = require("xlsx");
const ExcelJS = require("exceljs");
const { bufferToStream } = require("../utils/buffer-to-stream");

const createReport = catchAsync(async (req, res) => {
  const now = new Date();

  const prevDayStart = new Date(now);
  prevDayStart.setDate(prevDayStart.getDate() - 1);
  prevDayStart.setHours(0, 0, 0, 0);

  const prevDayEnd = new Date(now);
  prevDayEnd.setDate(prevDayEnd.getDate() - 1);
  prevDayEnd.setHours(23, 59, 59, 999);

  const orgId = "c31bd826-c37f-4304-966d-63d314dbcdcc";

  // Step 1: Fetch all required data
  const users = await userService.getAllUsers({ orgId });
  const departments = await departmentService.getAllDepartmentsByFilter({
    orgId,
  });
  const shifts = await shiftService.getAllShifts({ orgId });

  let createdReports = [];

  // Step 2: Loop through shifts
  for (const shift of shifts) {
    // Each shift has assigned users
    for (const userId of shift.users) {
      const user = users.find((u) => u._id === userId);
      if (!user) continue;

      const department = departments.find((d) => d._id == user.department);
      if (!department) continue;

      // Step 3: Fetch attendance for this user
      const attendance = await attendanceService.getAttendance({
        userId,
        logTime: {
          $gte: prevDayStart,
          $lte: prevDayEnd,
        },
      });

      // Step 4: Generate & save report
      const generatedReport = await reportsService.generateReport(
        attendance,
        shift,
        user,
        department
      );

      const doc = await reportsService.createReport(generatedReport);
      createdReports.push(doc);
    }
  }

  // Step 5: Respond with all created reports
  res.status(httpStatus.CREATED).send(createdReports);
});

function getISTStartEnd(dateStr) {
  // Convert string to UTC date
  const date = new Date(dateStr);

  // IST offset in minutes = 5 hours 30 minutes
  const istOffset = 5 * 60 + 30;

  // Start of day in UTC + IST offset
  const start = new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      0,
      0,
      0
    )
  );
  start.setMinutes(start.getMinutes() - istOffset); // shift back to UTC

  // End of day in UTC + IST offset
  const end = new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      23,
      59,
      59,
      999
    )
  );
  end.setMinutes(end.getMinutes() - istOffset); // shift back to UTC

  return { start, end };
}

const getReport = catchAsync(async (req, res) => {
  const filter = pick(req.query, ["shiftId", "department", "userId"]);
  filter.orgId = req.user.orgId;

  let start, end;

  if (req.query.date) {
    ({ start, end } = getISTStartEnd(req.query.date));
  } else {
    // default to previous day in IST
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    ({ start, end } = getISTStartEnd(yesterday));
  }

  filter.shiftStartingTime = { $gte: start, $lte: end };

  const options = pick(req.query, ["page", "limit", "sortBy"]);
  options.populate = "shiftId department";
  const doc = await reportsService.getReport(filter, options);
  if (!doc) return res.status(httpStatus.NOT_FOUND).send();
  res.send(doc);
});

const downloadAttendanceReport = catchAsync(async (req, res) => {
  let startDate, endDate;
  if (req.body.dateRange?.startDate && req.body.dateRange?.endDate) {
    startDate = new Date(req.body.dateRange.startDate);
    startDate.setHours(0, 0, 0, 0);

    endDate = new Date(req.body.dateRange.endDate);
    endDate.setHours(23, 59, 59, 999);
  } else {
    const now = new Date();
    startDate = new Date(now);
    startDate.setHours(0, 0, 0, 0);

    endDate = new Date(now);
    endDate.setHours(23, 59, 59, 999);
  }
  const filter = {
    orgId: req.user.orgId,
    // createdAt: {
    //   $gte: startDate,
    //   $lte: endDate,
    // },
  };
  const result = await reportsService.downloadAttendanceReport(filter);
  const summaryData = await reportsService.getAttendanceSummary(filter);
  const rowsData = reportsService.modifyAttendanceForExcel(result);

  // --- Create workbook ---
  const workbook = new ExcelJS.Workbook();

  // ======================================================
  // 1️⃣ Sheet 1: Attendance Data
  // ======================================================
  const dataSheet = workbook.addWorksheet("Attendance Report");

  // --- Header row ---
  dataSheet.addRow(rowsData.headers);
  const headerRow = dataSheet.getRow(1);

  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } }; // white text
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "808080" }, // gray background
    };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" },
    };
  });

  // --- Add data rows ---
  rowsData.allDataRows.forEach((r) => {
    dataSheet.addRow(Object.values(r));
  });

  // --- Auto column widths ---
  dataSheet.columns.forEach((col) => {
    let maxLength = 15;
    col.eachCell({ includeEmpty: true }, (cell) => {
      const len = cell.value ? cell.value.toString().length : 0;
      if (len > maxLength) maxLength = len;
    });
    col.width = maxLength + 2;
  });

  // --- Freeze header row ---
  dataSheet.views = [{ state: "frozen", ySplit: 1 }];

  // ======================================================
  // 2️⃣ Sheet 2: Summary
  // ======================================================
  const summarySheet = workbook.addWorksheet("Summary");

  // --- Title Row ---
  const titleRow = summarySheet.addRow(["Attendance Summary"]);
  summarySheet.mergeCells(`A${titleRow.number}:B${titleRow.number}`);
  titleRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 14 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "808080" },
    };
    cell.alignment = { horizontal: "center", vertical: "middle" };
  });

  // --- Empty line ---
  summarySheet.addRow([]);

  // --- Metric Header Row ---
  const metricHeader = summarySheet.addRow(["Metric", "Value"]);
  metricHeader.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "808080" },
    };
    cell.alignment = { horizontal: "center", vertical: "middle" };
  });

  // --- Summary Data Rows ---
  const summaryRows = [
    ["Average Shift Hours", `${summaryData.avgShiftHours} hours`],
    ["Average Productivity Hours", `${summaryData.avgOnPremiseTime} hours`],
    ["On Time Entries", summaryData.onTime],
    ["Late Entries", summaryData.late],
    ["Absent", summaryData.absent],
  ];

  summaryRows.forEach((row) => summarySheet.addRow(row));

  // --- Auto column widths for summary sheet ---
  summarySheet.columns.forEach((col) => {
    let maxLength = 15;
    col.eachCell({ includeEmpty: true }, (cell) => {
      const len = cell.value ? cell.value.toString().length : 0;
      if (len > maxLength) maxLength = len;
    });
    col.width = maxLength + 2;
  });

  // ======================================================
  // 📤 Send workbook to response
  // ======================================================

  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
  res.setHeader(
    "Content-Disposition",
    "attachment; filename=attendance_report.xlsx"
  );

  await workbook.xlsx.write(res);
  res.end();
});

const downloadUserAttendanceReport = catchAsync(async (req, res) => {
  let startDate, endDate;
  if (req.body.dateRange?.startDate && req.body.dateRange?.endDate) {
    startDate = new Date(req.body.dateRange.startDate);
    startDate.setHours(0, 0, 0, 0);

    endDate = new Date(req.body.dateRange.endDate);
    endDate.setHours(23, 59, 59, 999);
  } else {
    const now = new Date();
    startDate = new Date(now);
    startDate.setHours(0, 0, 0, 0);

    endDate = new Date(now);
    endDate.setHours(23, 59, 59, 999);
  }
  const filter = {
    orgId: req.user.orgId,
    createdAt: {
      $gte: startDate,
      $lte: endDate,
    },
  };
  const result = await reportsService.downloadAttendanceReport(filter);
  const rowsData = reportsService.modifyUserAttendanceForExcel(result);
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("User Attendance Report");

  // ----- Add header row -----
  worksheet.addRow(rowsData.headers);

  // Style header row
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

  // ----- Add attendance data rows -----
  rowsData.allDataRows.forEach((r) => {
    worksheet.addRow(Object.values(r));
  });

  // ----- Auto-adjust column widths -----
  worksheet.columns.forEach((col) => {
    let maxLength = 15;
    col.eachCell({ includeEmpty: true }, (cell) => {
      const len = cell.value ? cell.value.toString().length : 0;
      if (len > maxLength) maxLength = len;
    });
    col.width = maxLength + 2;
  });

  // ----- Stream Excel file to response -----
  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
  res.setHeader(
    "Content-Disposition",
    "attachment; filename=user_attendance_report.xlsx"
  );

  await workbook.xlsx.write(res);
  res.end();
});

const getDepartmentSummaryReport = catchAsync(async (req, res) => {
  // 1. Handle date range (from body or default to today)
  let { startDate, endDate } = req.body.dateRange || {};
  if (startDate && endDate) {
    startDate = new Date(startDate);
    endDate = new Date(endDate);
    // normalize times
    startDate.setHours(0, 0, 0, 0);
    endDate.setHours(23, 59, 59, 999);
  } else {
    const now = new Date();
    startDate = new Date(now);
    startDate.setHours(0, 0, 0, 0);

    endDate = new Date(now);
    endDate.setHours(23, 59, 59, 999);
  }

  const deptFilter = {
    orgId: req.user.orgId,
    archive: false,
  };
  if (req.query.department) {
    deptFilter._id = req.query.department;
  }
  const userFilter = {
    orgId: req.user.orgId,
    archive: false,
  };
  if (req.query.department) {
    userFilter.department = req.query.department;
  }
  const users = await userService.getAllUsers({
    ...userFilter,
  });
  const shiftsMap = new Map();
  users.forEach((user) => {
    if (user.shiftId) {
      const shiftId = user.shiftId.toString();
      if (!shiftsMap.has(shiftId)) {
        shiftsMap.set(shiftId, []);
      }
      shiftsMap.get(shiftId).push(user._id);
    }
  });

  const departments = await departmentService.getAllDepartmentsByFilter(
    deptFilter
  );
  const departmentMap = new Map();
  departments.forEach((d) => {
    departmentMap.set(d._id.toString(), d);
  });
  const filter = pick(req.query, ["shiftId", "department"]);
  filter.orgId = req.user.orgId;
  filter.createdAt = {
    $gte: startDate,
    $lte: endDate,
  };
  const options = pick(req.query, ["page", "limit", "sortBy"]);
  options.populate = "shiftId,department";
  const doc = await reportsService.getDepartmentSummaryReport(filter);
  if (!doc || !doc.length) {
    return res.status(httpStatus.NOT_FOUND).send();
  }

  const result = await Promise.all(
    doc.map(async (d) => {
      const usersInShift = shiftsMap.get(d.shift.toString()) || [];
      const deptUsersCount = await userService.noOfUsers({
        _id: { $in: usersInShift },
        department: d._id,
      });
      return {
        department: departmentMap.get(d._id).name || "Unknown",
        totalEmployees: deptUsersCount,
        present: d.present,
        absent: d.absent,
        late: d.late,
        attendanceRate: ((d.present + d.late) / (deptUsersCount || 1)) * 100,
      };
    })
  );
  if (!req.query.download) {
    return res.send(result);
  }
  const rowsData = reportsService.modifyForExcel(result);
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

const incidentReport = catchAsync(async (req, res) => {
  const type = req.query.type;
  const currentYear = new Date().getFullYear();
  const result = await incidentService.incidentReport(
    type,
    currentYear,
    req.user.orgId
  );
  return res.send(result);
});

const attendanceReport = catchAsync(async (req, res) => {
  const result = await incidentService.attendanceReport(req.user.orgId);
  return res.send(result);
});

const attendanceStats = catchAsync(async (req, res) => {
  const now = new Date();
  // Start of previous day (00:00:00.000)
  const prevDayStart = new Date(now);
  prevDayStart.setHours(0, 0, 0, 0);
  // End of previous day (23:59:59.999)
  const prevDayEnd = new Date(now);
  prevDayEnd.setHours(23, 59, 59, 999);
  const filter = pick(req.query, ["shiftId", "department", "userId"]);
  filter.orgId = req.user.orgId;
  filter.createdAt = {
    $gte: prevDayStart,
    $lte: prevDayEnd,
  };
  const options = pick(req.query, ["page", "limit", "sortBy"]);
  options.populate = "shiftId department";
  const userFilter = {
    orgId: req.user.orgId,
    archive: false,
  };
  if (req.query.department) {
    userFilter.department = req.query.department;
  }
  if (req.query.shiftId) {
    userFilter.shiftId = req.query.shiftId;
  }
  if (req.query.userId) {
    userFilter._id = req.query.userId;
  }
  const getUsersCount = await userService.noOfUsers(userFilter);
  const result = await reportsService.attendanceStats(filter);
  const finalResult = [...result, { status: "TOTAL", count: getUsersCount }];
  return res.send(addAttendanceRate(finalResult));
});

function addAttendanceRate(arr) {
  const present = arr.find((d) => d.status === "PRESENT")?.count || 0;
  const late = arr.find((d) => d.status === "LATE")?.count || 0;
  const total = arr.find((d) => d.status === "TOTAL")?.count || 0;

  const rate = total > 0 ? ((present + late) / total) * 100 : 0;

  arr.push({
    status: "ATTENDANCE_RATE",
    value: parseFloat(rate.toFixed(2)),
  });
  return arr;
}

const cameraSetWiseReport = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const camSetId = req.params.id;
  const { startDate, endDate } = req.body.dateRange;
  const filter = {
    orgId,
  };
  if (startDate && !endDate) {
    throw new ApiError(httpStatus.BAD_REQUEST, "End date is missing");
  }
  if (!startDate && endDate) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Start date is missing");
  }
  if (startDate && endDate) {
    filter.createdAt = {
      $gte: new Date(startDate),
      $lte: new Date(endDate),
    };
  } else {
    const now = new Date();
    const dayStart = new Date(now);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(now);
    dayEnd.setHours(23, 59, 59, 999);
    filter.createdAt = {
      $gte: dayStart,
      $lte: dayEnd,
    };
  }
  const camSet = await cameraSetService.getCameraSetById(
    filter.orgId,
    camSetId
  );
  const result = await reportsService.cameraSetWiseReport(camSet, filter);
  const rowsData = reportsService.modifyCamSetWiserReportForExcel(
    result,
    camSet.name
  );
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Camera Set Wise Report");

  worksheet.addRow(rowsData.headers);
  const headerRow = worksheet.getRow(1);

  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "808080" },
    };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" },
    };
  });

  rowsData.allDataRows.forEach((r) => {
    worksheet.addRow(Object.values(r));
  });

  worksheet.columns.forEach((col) => {
    let maxLength = 15;
    col.eachCell({ includeEmpty: true }, (cell) => {
      const len = cell.value ? cell.value.toString().length : 0;
      if (len > maxLength) maxLength = len;
    });
    col.width = maxLength + 2;
  });

  worksheet.views = [{ state: "frozen", ySplit: 1 }];

  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
  res.setHeader(
    "Content-Disposition",
    `attachment; filename=camera_set_wise_report_${camSet.name}.xlsx`
  );

  await workbook.xlsx.write(res);
  res.end();
});

const cameraWiseReport = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const { startDate, endDate } = req.body.dateRange;
  const filter = {
    orgId,
  };
  if (req.body.cameraId) {
    filter.cameraId = {
      $in: req.body.cameraId,
    };
  }
  if (startDate && !endDate) {
    throw new ApiError(httpStatus.BAD_REQUEST, "End date is missing");
  }
  if (!startDate && endDate) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Start date is missing");
  }
  if (startDate && endDate) {
    filter.createdAt = {
      $gte: new Date(startDate),
      $lte: new Date(endDate),
    };
  } else {
    const now = new Date();
    const dayStart = new Date(now);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(now);
    dayEnd.setHours(23, 59, 59, 999);
    filter.createdAt = {
      $gte: dayStart,
      $lte: dayEnd,
    };
  }
  const result = await reportsService.cameraWiseReport(filter);
  const rowsData = reportsService.modifyCamWiserReportForExcel(result);
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Camera Wise Report");

  // ----- Add header row -----
  worksheet.addRow(rowsData.headers);
  const headerRow = worksheet.getRow(1);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } }; // white text
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF808080" }, // gray background
    };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" },
    };
  });

  // ----- Add data rows -----
  rowsData.allDataRows.forEach((r) => {
    worksheet.addRow(Object.values(r));
  });

  // ----- Auto-adjust column widths -----
  worksheet.columns.forEach((col) => {
    let maxLength = 15;
    col.eachCell({ includeEmpty: true }, (cell) => {
      const len = cell.value ? cell.value.toString().length : 0;
      if (len > maxLength) maxLength = len;
    });
    col.width = maxLength + 2;
  });

  // ----- Freeze header row -----
  worksheet.views = [{ state: "frozen", ySplit: 1 }];

  // ----- Send Excel file -----
  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
  res.setHeader(
    "Content-Disposition",
    "attachment; filename=camera_wise_report.xlsx"
  );

  await workbook.xlsx.write(res);
  res.end();
});

const getCameraTamperingReport = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  let startDate, endDate;
  if (req.body.dateRange?.startDate && req.body.dateRange?.endDate) {
    startDate = new Date(req.body.dateRange.startDate);
    startDate.setHours(0, 0, 0, 0);

    endDate = new Date(req.body.dateRange.endDate);
    endDate.setHours(23, 59, 59, 999);
  } else {
    const now = new Date();
    startDate = new Date(now);
    startDate.setHours(0, 0, 0, 0);

    endDate = new Date(now);
    endDate.setHours(23, 59, 59, 999);
  }
  const filter = {
    orgId,
    createdAt: {
      $gte: startDate,
      $lte: endDate,
    },
  };
  const categories = await reportsService.getAllCategoriesId({
    name: {
      $in: ["OBSTRUCTION", "DISCONNECTION"],
    },
    archive: false,
  });
  filter.$or = [
    { category: { $in: categories } },
    { parent: { $in: categories } },
  ];
  const result = await reportsService.getCameraTamperingReport(filter);
  const summary = await reportsService.getCameraTamperingSummary(filter);
  const rowsData = await reportsService.modifyCameraTamperingReportForExcel(
    result
  );
  // ----- Create workbook -----
  const workbook = new ExcelJS.Workbook();

  // ================================================================
  // 1️⃣ SHEET 1 — CAMERA TAMPERING DATA
  // ================================================================
  const dataSheet = workbook.addWorksheet("Camera Tampering Report");

  // --- Add headers ---
  dataSheet.addRow(rowsData.headers);
  const headerRow = dataSheet.getRow(1);

  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } }; // white
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "808080" }, // gray background
    };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" },
    };
  });

  // --- Add data rows ---
  rowsData.allDataRows.forEach((r) => {
    dataSheet.addRow(Object.values(r));
  });

  // --- Auto-adjust column widths ---
  dataSheet.columns.forEach((col) => {
    let maxLength = 15;
    col.eachCell({ includeEmpty: true }, (cell) => {
      const len = cell.value ? cell.value.toString().length : 0;
      if (len > maxLength) maxLength = len;
    });
    col.width = maxLength + 2;
  });

  // --- Freeze header row ---
  dataSheet.views = [{ state: "frozen", ySplit: 1 }];

  // ================================================================
  // 2️⃣ SHEET 2 — SUMMARY
  // ================================================================
  const summarySheet = workbook.addWorksheet("Summary");

  // --- Title row ---
  const titleRow = summarySheet.addRow(["Camera Tampering Summary"]);
  summarySheet.mergeCells(`A${titleRow.number}:B${titleRow.number}`);
  titleRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 14 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "808080" }, // gray header
    };
    cell.alignment = { horizontal: "center", vertical: "middle" };
  });

  // --- Empty spacer row ---
  summarySheet.addRow([]);

  // --- Metric header row ---
  const metricHeader = summarySheet.addRow(["Metric", "Value"]);
  metricHeader.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "808080" }, // black background
    };
    cell.alignment = { horizontal: "center", vertical: "middle" };
  });

  // --- Add summary rows ---
  const summaryRows = [
    ["Total Records", summary.total],
    [
      "Max Tampering Location",
      `${summary.maxTamperingLocation.location} (${summary.maxTamperingLocation.count})`,
    ],
    [
      "Min Tampering Location",
      `${summary.minTamperingLocation.location} (${summary.minTamperingLocation.count})`,
    ],
    [
      "Max Tampering Camera",
      `${summary.maxTamperingCamera.camera} (${summary.maxTamperingCamera.count})`,
    ],
    [
      "Min Tampering Camera",
      `${summary.minTamperingCamera.camera} (${summary.minTamperingCamera.count})`,
    ],
    [
      "Max Category",
      `${summary.maxCategory.category} (${summary.maxCategory.count})`,
    ],
    [
      "Min Category",
      `${summary.minCategory.category} (${summary.minCategory.count})`,
    ],
    ["Status - Open", summary.statusStats.open],
    ["Status - Investigating", summary.statusStats.investigating],
    ["Status - Resolved", summary.statusStats.resolved],
    ["Status - Closed", summary.statusStats.closed],
  ];

  summaryRows.forEach((row) => summarySheet.addRow(row));

  // --- Auto-adjust columns ---
  summarySheet.columns.forEach((col) => {
    let maxLength = 15;
    col.eachCell({ includeEmpty: true }, (cell) => {
      const len = cell.value ? cell.value.toString().length : 0;
      if (len > maxLength) maxLength = len;
    });
    col.width = maxLength + 2;
  });

  // ================================================================
  // 📤 SEND FILE
  // ================================================================

  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
  res.setHeader(
    "Content-Disposition",
    "attachment; filename=camera_tampering_report.xlsx"
  );

  await workbook.xlsx.write(res);
  res.end();
});

const downloadHeadcountReport = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  let startDate, endDate;
  if (req.body.dateRange?.startDate && req.body.dateRange?.endDate) {
    startDate = new Date(req.body.dateRange.startDate);
    startDate.setHours(0, 0, 0, 0);

    endDate = new Date(req.body.dateRange.endDate);
    endDate.setHours(23, 59, 59, 999);
  } else {
    const now = new Date();
    startDate = new Date(now);
    startDate.setHours(0, 0, 0, 0);

    endDate = new Date(now);
    endDate.setHours(23, 59, 59, 999);
  }
  const filter = {
    orgId,
    createdAt: {
      $gte: startDate,
      $lte: endDate,
    },
  };
  const result = await reportsService.downloadHeadcountReport(filter);
  const headCountSummary = await reportsService.getHeadcountSummary(filter);
  const rowsData = await reportsService.modifyHeadcountForExcel(result);
  // ---- Create workbook ----
  const workbook = new ExcelJS.Workbook();

  // =============================================================
  // 1️⃣ Sheet 1 — Headcount Data
  // =============================================================
  const dataSheet = workbook.addWorksheet("Headcount Report");

  // ---- Add headers ----
  dataSheet.addRow(rowsData.headers);
  const headerRow = dataSheet.getRow(1);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "808080" }, // gray header
    };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" },
    };
  });

  // ---- Add data rows ----
  rowsData.allDataRows.forEach((r) => dataSheet.addRow(Object.values(r)));

  // ---- Auto-adjust column widths ----
  dataSheet.columns.forEach((col) => {
    let maxLength = 15;
    col.eachCell({ includeEmpty: true }, (cell) => {
      const len = cell.value ? cell.value.toString().length : 0;
      if (len > maxLength) maxLength = len;
    });
    col.width = maxLength + 2;
  });

  // =============================================================
  // 2️⃣ Sheet 2 — Summary
  // =============================================================
  const summarySheet = workbook.addWorksheet("Summary");
  const summary = headCountSummary?.[0];

  if (summary) {
    // ---- Title Row ----
    const summaryTitleRow = summarySheet.addRow(["Summary"]);
    summaryTitleRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 13 };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "808080" },
      };
      cell.alignment = { horizontal: "center", vertical: "middle" };
    });
    summarySheet.mergeCells(
      `A${summaryTitleRow.number}:B${summaryTitleRow.number}`
    );

    summarySheet.addRow([]);

    // ---- Summary table header ----
    const metricHeader = summarySheet.addRow(["Metric", "Value"]);
    metricHeader.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "808080" },
      };
      cell.alignment = { horizontal: "center", vertical: "middle" };
      cell.border = {
        top: { style: "thin" },
        left: { style: "thin" },
        bottom: { style: "thin" },
        right: { style: "thin" },
      };
    });

    // ---- Flatten and insert summary metrics ----
    const summaryRows = [];

    if (summary.maxCameraCount?.length)
      summaryRows.push([
        "Max Camera Count",
        `${summary.maxCameraCount[0].camera.join(", ")} (${
          summary.maxCameraCount[0].total
        })`,
      ]);

    if (summary.minCameraCount?.length)
      summaryRows.push([
        "Min Camera Count",
        `${summary.minCameraCount[0].camera.join(", ")} (${
          summary.minCameraCount[0].total
        })`,
      ]);

    if (summary.maxLocationCount?.length)
      summaryRows.push([
        "Max Location Count",
        `${summary.maxLocationCount[0].location} (${summary.maxLocationCount[0].total})`,
      ]);

    if (summary.minLocationCount?.length)
      summaryRows.push([
        "Min Location Count",
        `${summary.minLocationCount[0].location} (${summary.minLocationCount[0].total})`,
      ]);

    if (summary.averageCount?.length)
      summaryRows.push(["Average Count", summary.averageCount[0].total]);

    if (summary.peakTime?.length)
      summaryRows.push([
        "Peak Time",
        `${summary.peakTime[0].hour} (${summary.peakTime[0].count})`,
      ]);

    if (summary.quietHours?.length)
      summaryRows.push([
        "Quiet Hours",
        `${summary.quietHours[0].hour} (${summary.quietHours[0].count})`,
      ]);

    // Add all summary rows
    summaryRows.forEach((row) => summarySheet.addRow(row));

    // ---- Auto-adjust column widths ----
    summarySheet.columns.forEach((col) => {
      let maxLength = 15;
      col.eachCell({ includeEmpty: true }, (cell) => {
        const len = cell.value ? cell.value.toString().length : 0;
        if (len > maxLength) maxLength = len;
      });
      col.width = maxLength + 2;
    });
  }

  // =============================================================
  // 📤 Send workbook
  // =============================================================
  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
  res.setHeader(
    "Content-Disposition",
    "attachment; filename=headcount_report.xlsx"
  );

  await workbook.xlsx.write(res);
  res.end();
});

const downloadSmokeFireReport = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  let startDate, endDate;
  if (req.body.dateRange?.startDate && req.body.dateRange?.endDate) {
    startDate = new Date(req.body.dateRange.startDate);
    startDate.setHours(0, 0, 0, 0);

    endDate = new Date(req.body.dateRange.endDate);
    endDate.setHours(23, 59, 59, 999);
  } else {
    const now = new Date();
    startDate = new Date(now);
    startDate.setHours(0, 0, 0, 0);

    endDate = new Date(now);
    endDate.setHours(23, 59, 59, 999);
  }
  const filter = {
    orgId,
    // createdAt: {
    //   $gte: startDate,
    //   $lte: endDate,
    // },
  };
  const categories = await reportsService.getAllCategoriesId({
    name: {
      $in: ["SMOKE", "FIRE"],
    },
    archive: false,
  });
  filter.$or = [
    { category: { $in: categories } },
    { parent: { $in: categories } },
  ];
  const result = await reportsService.getSmokeFireReport(filter);
  const cameraTamperingSummary = await reportsService.getSmokeFireSummary(
    filter
  );
  const rowsData = await reportsService.modifyCameraTamperingReportForExcel(
    result
  );

  // ----- Create workbook -----
  const workbook = new ExcelJS.Workbook();

  // ======================================================
  // 1️⃣ Sheet 1 — Smoke & Fire Report Data
  // ======================================================
  const worksheet = workbook.addWorksheet("Smoke & Fire Report");

  // ----- Header Row -----
  worksheet.addRow(rowsData.headers);
  const headerRow = worksheet.getRow(1);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } }; // white text
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "808080" }, // gray header
    };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" },
    };
  });

  // ----- Data Rows -----
  rowsData.allDataRows.forEach((r) => worksheet.addRow(Object.values(r)));

  // ----- Auto column width -----
  worksheet.columns.forEach((col) => {
    let maxLength = 15;
    col.eachCell({ includeEmpty: true }, (cell) => {
      const len = cell.value ? cell.value.toString().length : 0;
      if (len > maxLength) maxLength = len;
    });
    col.width = maxLength + 2;
  });

  // ======================================================
  // 2️⃣ Sheet 2 — Summary
  // ======================================================
  const summarySheet = workbook.addWorksheet("Summary");
  const summary = cameraTamperingSummary;

  // ----- Title Row -----
  const summaryTitleRow = summarySheet.addRow(["Summary"]);
  summaryTitleRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 13 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "808080" }, // gray
    };
    cell.alignment = { horizontal: "center", vertical: "middle" };
  });
  summarySheet.mergeCells(
    `A${summaryTitleRow.number}:B${summaryTitleRow.number}`
  );
  summarySheet.addRow([]);

  // ----- Metric Header -----
  const metricHeader = summarySheet.addRow(["Metric", "Value"]);
  metricHeader.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "808080" }, // same gray
    };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" },
    };
  });

  // ----- Add Summary Data -----
  const summaryRows = [
    ["Total Records", summary.total],
    [
      "Max Incident Location",
      `${summary.maxIncidentLocation.location} (${summary.maxIncidentLocation.count})`,
    ],
    [
      "Min Incident Location",
      `${summary.minIncidentLocation.location} (${summary.minIncidentLocation.count})`,
    ],
    [
      "Max Incident Camera",
      `${summary.maxIncidentCamera.camera} (${summary.maxIncidentCamera.count})`,
    ],
    [
      "Min Incident Camera",
      `${summary.minIncidentCamera.camera} (${summary.minIncidentCamera.count})`,
    ],
    [
      "Max Category",
      `${summary.maxCategory.category} (${summary.maxCategory.count})`,
    ],
    [
      "Min Category",
      `${summary.minCategory.category} (${summary.minCategory.count})`,
    ],
    ["Status - Open", summary.statusStats.open],
    ["Status - Investigating", summary.statusStats.investigating],
    ["Status - Resolved", summary.statusStats.resolved],
    ["Status - Closed", summary.statusStats.closed],
  ];

  summaryRows.forEach((row) => summarySheet.addRow(row));

  // ----- Auto column width -----
  summarySheet.columns.forEach((col) => {
    let maxLength = 15;
    col.eachCell({ includeEmpty: true }, (cell) => {
      const len = cell.value ? cell.value.toString().length : 0;
      if (len > maxLength) maxLength = len;
    });
    col.width = maxLength + 2;
  });

  // ======================================================
  // 📤 Stream Excel File
  // ======================================================
  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
  res.setHeader(
    "Content-Disposition",
    "attachment; filename=smoke_fire_report.xlsx"
  );

  await workbook.xlsx.write(res);
  res.end();
});

module.exports = {
  createReport,
  getReport,
  downloadAttendanceReport,
  downloadUserAttendanceReport,
  getDepartmentSummaryReport,
  incidentReport,
  attendanceReport,
  attendanceStats,
  cameraSetWiseReport,
  cameraWiseReport,
  getCameraTamperingReport,
  downloadHeadcountReport,
  downloadSmokeFireReport,
};
