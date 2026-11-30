const moment = require("moment");
const {
  DailyAttendanceReport,
  CameraSet,
  AttendanceLog,
  Incident,
  Category,
  HeadCount,
} = require("../models");
const ApiError = require("../utils/ApiError");
const httpStatus = require("http-status");

const generateReport = async (attendance, shift, user, department) => {
  if (!attendance || attendance.length === 0) {
    throw new Error("No attendance logs provided");
  }

  const sortedLogs = attendance.sort(
    (a, b) => new Date(a.logTime) - new Date(b.logTime)
  );

  const checkInsAndOuts = sortedLogs.map((log) => ({
    type: log.logType === "ENTRY" ? "CHECK_IN" : "CHECK_OUT",
    time: log.logTime,
  }));

  const checkInTime =
    checkInsAndOuts.find((c) => c.type === "CHECK_IN")?.time || null;
  const checkOutTime =
    [...checkInsAndOuts].reverse().find((c) => c.type === "CHECK_OUT")?.time ||
    null;

  let onPremiseTime = null;

  if (checkInsAndOuts && checkInsAndOuts.length > 0) {
    let totalMinutes = 0;

    for (let i = 0; i < checkInsAndOuts.length; i++) {
      if (checkInsAndOuts[i].type === "CHECK_IN") {
        const checkInMoment = moment(checkInsAndOuts[i].time);
        const next = checkInsAndOuts[i + 1];

        if (next && next.type === "CHECK_OUT") {
          const checkOutMoment = moment(next.time);
          const diffMinutes = checkOutMoment.diff(checkInMoment, "minutes");
          totalMinutes += diffMinutes;
        }
      }
    }

    if (totalMinutes > 0) {
      onPremiseTime = `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m`;
    }
  }

  let status = "ABSENT";

  if (checkInTime) {
    // checkInTime is full datetime
    const actual = moment(checkInTime);

    // shift.startTime is only "HH:mm", so merge into same day as checkIn
    const [shiftHour, shiftMinute] = shift.startTime.split(":");
    const expected = moment(actual).set({
      hour: parseInt(shiftHour, 10),
      minute: parseInt(shiftMinute, 10),
      second: 0,
      millisecond: 0,
    });
    status = actual.isAfter(expected) ? "LATE" : "PRESENT";
  }

  const report = {
    orgId: attendance[0].orgId,
    userId: attendance[0].userId,
    userName: user.name,
    department: user.department,
    shiftId: shift._id,
    expectedCheckIn: shift.startTime,
    expectedCheckOut: shift.endTime,
    checkInTime,
    checkOutTime,
    status,
    checkInsAndOuts,
    onPremiseTime,
  };

  return report;
};

const createReport = async (data) => {
  const report = await DailyAttendanceReport.create(data);
  return report;
};

const getReport = async (filter, options) => {
  const report = await DailyAttendanceReport.paginate(filter, options);
  return report;
};

const downloadAttendanceReport = async (filter) => {
  const report = await DailyAttendanceReport.find(filter).populate(
    "shiftId department"
  );
  return report;
};

const getAttendanceSummary = async (filter) => {
  const report = await DailyAttendanceReport.aggregate([
    {
      $match: { ...filter },
    },
    {
      $group: {
        _id: null,
        totalRecords: { $sum: 1 },

        avgEntryTimeMs: { $avg: { $toLong: "$checkInTime" } },
        avgExitTimeMs: { $avg: { $toLong: "$checkOutTime" } },

        avgOnPremiseTime: {
          $avg: {
            $cond: [
              { $ifNull: ["$onPremiseTime", false] }, // if not null
              "$onPremiseTime",
              null, // ignore nulls
            ],
          },
        },

        avgShiftDurationMs: {
          $avg: {
            $subtract: ["$expectedCheckOut", "$expectedCheckIn"],
          },
        },

        late: {
          $sum: {
            $cond: [{ $eq: ["$status", "LATE"] }, 1, 0],
          },
        },
        absent: {
          $sum: {
            $cond: [{ $eq: ["$status", "ABSENT"] }, 1, 0],
          },
        },
        onTime: {
          $sum: {
            $cond: [{ $eq: ["$status", "PRESENT"] }, 1, 0],
          },
        },
      },
    },
    {
      $project: {
        _id: 0,
        totalRecords: 1,

        avgEntryTime: { $toDate: "$avgEntryTimeMs" },
        avgExitTime: { $toDate: "$avgExitTimeMs" },

        avgShiftHours: {
          $round: [{ $divide: ["$avgShiftDurationMs", 1000 * 60 * 60] }, 2],
        },

        avgOnPremiseTime: { $divide: ["$avgOnPremiseTime", 60] },
        onTime: 1,
        late: 1,
        absent: 1,
      },
    },
  ]);

  if (!report || !report.length) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Reports not available");
  }

  return report[0];
};

const getDepartmentSummaryReport = async (filter) => {
  const report = await DailyAttendanceReport.aggregate([
    {
      $match: filter,
    },
    {
      $group: {
        _id: "$department",
        shift: {
          $first: "$shiftId",
        },
        total: {
          $sum: 1,
        },
        present: {
          $sum: { $cond: [{ $eq: ["$status", "PRESENT"] }, 1, 0] },
        },
        absent: {
          $sum: { $cond: [{ $eq: ["$status", "ABSENT"] }, 1, 0] },
        },
        late: {
          $sum: { $cond: [{ $eq: ["$status", "LATE"] }, 1, 0] },
        },
      },
    },
  ]);
  if (!report || !report.length) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Reports not available");
  }
  return report;
};

const modifyForExcel = (departments) => {
  const headers = [
    "Department",
    "Total Employees",
    "Present",
    "Absent",
    "Late",
    "Attendance Rate (%)",
  ];

  const allDataRows = departments.map((dept) => ({
    Department: dept.department,
    "Total Employees": dept.totalEmployees,
    Present: dept.present,
    Absent: dept.absent,
    Late: dept.late,
    "Attendance Rate (%)": `${dept.attendanceRate.toFixed(2)}%`,
  }));

  return { headers, allDataRows };
};

const modifyAttendanceForExcel = (attendances) => {
  const headers = [
    "User Name",
    "Department",
    "Shift ID",
    "Expected Check-In",
    "Expected Check-Out",
    "Check-In Time",
    "Check-Out Time",
    "Status",
    "On Premise Time",
    "Created At",
  ];

  const allDataRows = attendances.map((a) => {
    const createdAtMoment = moment(a.createdAt);
    const previousDay = createdAtMoment.clone().subtract(1, "day");

    const expectedCheckInMoment = previousDay
      .clone()
      .hour(moment(a.expectedCheckIn, "HH:mm").hour())
      .minute(moment(a.expectedCheckIn, "HH:mm").minute())
      .second(0);

    const expectedCheckOutMoment = previousDay
      .clone()
      .hour(moment(a.expectedCheckOut, "HH:mm").hour())
      .minute(moment(a.expectedCheckOut, "HH:mm").minute())
      .second(0);
    if (expectedCheckOutMoment.isBefore(expectedCheckInMoment)) {
      expectedCheckOutMoment.add(1, "day");
    }

    const expectedCheckIn = expectedCheckInMoment.format("YYYY-MM-DD HH:mm");
    const expectedCheckOut = expectedCheckOutMoment.format("YYYY-MM-DD HH:mm");
    const checkInTime = a.checkInTime
      ? previousDay
          .clone()
          .hour(moment(a.checkInTime, "HH:mm").hour())
          .minute(moment(a.checkInTime, "HH:mm").minute())
          .second(0)
          .format("YYYY-MM-DD HH:mm")
      : "";

    const checkOutTime = a.checkOutTime
      ? previousDay
          .clone()
          .hour(moment(a.checkOutTime, "HH:mm").hour())
          .minute(moment(a.checkOutTime, "HH:mm").minute())
          .second(0)
          .format("YYYY-MM-DD HH:mm")
      : "";

    return {
      "User Name": a.userName,
      Department: a.department.name,
      "Shift ID": a.shiftId.name,
      "Expected Check-In": expectedCheckIn,
      "Expected Check-Out": expectedCheckOut,
      "Check-In Time": checkInTime,
      "Check-Out Time": checkOutTime,
      Status: a.status,
      "On Premise Time": a.onPremiseTime || "",
      "Created At": new Date(a.createdAt).toLocaleString(),
    };
  });
  return { headers, allDataRows };
};

const modifyUserAttendanceForExcel = (attendances) => {
  const headers = [
    "User Name",
    "Department",
    "Shift ID",
    "Day",
    "Expected Check-In",
    "Expected Check-Out",
    "Expected Hours",
    "Available Hours",
    "Unavailable Hours",
    "Check-In Time",
    "Check-Out Time",
    "Status",
  ];

  const allDataRows = attendances.map((a) => {
    const createdAtMoment = moment(a.createdAt);
    const previousDay = createdAtMoment.clone().subtract(1, "day");

    // Expected Check-In / Check-Out
    const expectedCheckInMoment = previousDay
      .clone()
      .hour(moment(a.expectedCheckIn, "HH:mm").hour())
      .minute(moment(a.expectedCheckIn, "HH:mm").minute())
      .second(0);

    const expectedCheckOutMoment = previousDay
      .clone()
      .hour(moment(a.expectedCheckOut, "HH:mm").hour())
      .minute(moment(a.expectedCheckOut, "HH:mm").minute())
      .second(0);

    // Handle overnight shifts
    if (expectedCheckOutMoment.isBefore(expectedCheckInMoment)) {
      expectedCheckOutMoment.add(1, "day");
    }

    const expectedCheckIn = expectedCheckInMoment.format("YYYY-MM-DD HH:mm");
    const expectedCheckOut = expectedCheckOutMoment.format("YYYY-MM-DD HH:mm");

    // Expected Hours in minutes
    const expectedMinutes = expectedCheckOutMoment.diff(
      expectedCheckInMoment,
      "minutes"
    );

    const expectedHours = (expectedMinutes / 60).toFixed(2);

    // Check-In / Check-Out times (previous day)
    const checkInTime = a.checkInTime
      ? previousDay
          .clone()
          .hour(moment(a.checkInTime, "HH:mm").hour())
          .minute(moment(a.checkInTime, "HH:mm").minute())
          .second(0)
          .format("YYYY-MM-DD HH:mm")
      : "";

    const checkOutTime = a.checkOutTime
      ? previousDay
          .clone()
          .hour(moment(a.checkOutTime, "HH:mm").hour())
          .minute(moment(a.checkOutTime, "HH:mm").minute())
          .second(0)
          .format("YYYY-MM-DD HH:mm")
      : "";

    let unavailableHours;
    if (a.onPremiseTime) {
      const onPremiseTotalMinutes = a.onPremiseTime;

      const unavailableMinutes = Math.max(
        expectedMinutes - onPremiseTotalMinutes,
        0
      );
      unavailableHours = (unavailableMinutes / 60).toFixed(2);
    }

    return {
      "User Name": a.userName,
      Department: a.department?.name || "",
      "Shift ID": a.shiftId?.name || "",
      Day: createdAtMoment.clone().subtract(1, "day").format("YYYY-MM-DD"),
      "Expected Check-In": expectedCheckIn,
      "Expected Check-Out": expectedCheckOut,
      "Expected Hours": expectedHours || "",
      "Available Hours": a.onPremiseTime || "",
      "Unavailable Hours": unavailableHours || "",
      "Check-In Time": checkInTime,
      "Check-Out Time": checkOutTime,
      Status: a.status,
    };
  });

  return { headers, allDataRows };
};

const attendanceStats = async (filter) => {
  const pipeline = [
    {
      $match: filter,
    },
    {
      $group: {
        _id: "$status",
        count: { $sum: 1 },
      },
    },
    {
      $project: {
        _id: 0,
        status: "$_id",
        count: 1,
      },
    },
  ];
  const report = await DailyAttendanceReport.aggregate(pipeline);
  return report;
};

const cameraSetWiseReport = async (camSet, filter) => {
  const camIds = new Set(camSet.entry.concat(camSet.exit));
  const camIdArray = Array.from(camIds);
  const report = await AttendanceLog.find({
    ...filter,
    cameraId: {
      $in: camIdArray,
    },
  })
    .populate({
      path: "userId",
      populate: [
        { path: "department", select: "name" },
        { path: "shiftId", select: "name" },
      ],
      select: "name code department shiftId",
    })
    .populate({
      path: "cameraId",
    });
  return report;
};

const modifyCamSetWiserReportForExcel = (logs, cameraSetName) => {
  const headers = [
    "Camera Set",
    "User Name",
    "Employee Code",
    "Department",
    "Shift",
    "Log Time",
    "Log Type",
    "Camera Name",
    "Location",
    "Camera Ip",
  ];
  const allDataRows = logs.map((log) => ({
    "Camera Set": cameraSetName,
    "User Name": log.userId.name,
    "Employee Code": log.userId.code,
    Department: log.userId?.department?.name || "",
    Shift: log.userId?.shiftId?.name || "",
    "Log Time":
      moment(log.logTime)
        .add(5, "hours")
        .add(30, "minutes")
        .local()
        .format("YYYY-MM-DD HH:mm:ss") || "",
    "Log Type": log.logType || "",
    "Camera Name": log.cameraId?.name || "",
    Location: log.location || "",
    "Camera Ip": log.cameraId?.ipAddress || "",
  }));
  return { headers, allDataRows };
};

const cameraWiseReport = async (filter) => {
  const report = await AttendanceLog.find({
    ...filter,
  })
    .populate({
      path: "userId",
      populate: [
        { path: "department", select: "name" },
        { path: "shiftId", select: "name" },
      ],
      select: "name code department shiftId",
    })
    .populate({
      path: "cameraId",
    });
  return report;
};

const modifyCamWiserReportForExcel = (logs) => {
  const headers = [
    "User Name",
    "Employee Code",
    "Department",
    "Shift",
    "Log Time",
    "Log Type",
    "Camera Name",
    "Location",
    "Camera Ip",
  ];
  const allDataRows = logs.map((log) => ({
    "User Name": log.userId.name,
    "Employee Code": log.userId.code,
    Department: log.userId?.department?.name || "",
    Shift: log.userId?.shiftId?.name || "",
    "Log Time":
      moment(log.logTime)
        .add(5, "hours")
        .add(30, "minutes")
        .local()
        .format("YYYY-MM-DD HH:mm:ss") || "",
    "Log Type": log.logType || "",
    "Camera Name": log.cameraId?.name || "",
    Location: log.location || "",
    "Camera Ip": log.cameraId?.ipAddress || "",
  }));
  return { headers, allDataRows };
};

const getAllCategoriesId = async (filter) => {
  const category = await Category.distinct("_id", filter);
  return category;
};

const getCameraTamperingReport = async (filter) => {
  const report = await Incident.find(filter).populate("category relatedCamera");
  return report;
};

const getCameraTamperingSummary = async (filter) => {
  const pipeline = [
    {
      $facet: {
        total: [
          {
            $match: filter,
          },
          { $count: "total" },
        ],
        maxTamperingLocation: [
          { $match: filter },
          {
            $group: {
              _id: "$location",
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1 } },
          { $limit: 1 },
          {
            $project: {
              _id: 0,
              location: "$_id",
              count: 1,
            },
          },
        ],
        minTamperingLocation: [
          { $match: filter },
          {
            $group: {
              _id: "$location",
              count: { $sum: 1 },
            },
          },
          { $sort: { count: 1 } },
          { $limit: 1 },
          {
            $project: {
              _id: 0,
              location: "$_id",
              count: 1,
            },
          },
        ],
        maxTamperingCamera: [
          { $match: filter },
          {
            $group: {
              _id: "$relatedCamera",
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1 } },
          { $limit: 1 },
          {
            $lookup: {
              from: "cameras",
              localField: "_id",
              foreignField: "_id",
              as: "camera",
            },
          },
          {
            $project: {
              _id: 0,
              camera: { $arrayElemAt: ["$camera.name", 0] },
              count: 1,
            },
          },
        ],
        minTamperingCamera: [
          { $match: filter },
          {
            $group: {
              _id: "$relatedCamera",
              count: { $sum: 1 },
            },
          },
          { $sort: { count: 1 } },
          { $limit: 1 },
          {
            $lookup: {
              from: "cameras",
              localField: "_id",
              foreignField: "_id",
              as: "camera",
            },
          },
          {
            $project: {
              _id: 0,
              camera: { $arrayElemAt: ["$camera.name", 0] },
              count: 1,
            },
          },
        ],
        maxCategory: [
          { $match: filter },
          {
            $group: {
              _id: "$category",
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1 } },
          { $limit: 1 },
          {
            $lookup: {
              from: "categories",
              localField: "_id",
              foreignField: "_id",
              as: "category",
            },
          },
          {
            $project: {
              _id: 0,
              category: { $arrayElemAt: ["$category.name", 0] },
              count: 1,
            },
          },
        ],
        minCategory: [
          { $match: filter },
          {
            $group: {
              _id: "$category",
              count: { $sum: 1 },
            },
          },
          { $sort: { count: 1 } },
          { $limit: 1 },
          {
            $lookup: {
              from: "categories",
              localField: "_id",
              foreignField: "_id",
              as: "category",
            },
          },
          {
            $project: {
              _id: 0,
              category: { $arrayElemAt: ["$category.name", 0] },
              count: 1,
            },
          },
        ],
        statusStats: [
          { $match: filter },
          {
            $group: {
              _id: null,
              open: {
                $sum: { $cond: [{ $eq: ["$status", "OPENED"] }, 1, 0] },
              },
              closed: {
                $sum: { $cond: [{ $eq: ["$status", "CLOSED"] }, 1, 0] },
              },
              resolved: {
                $sum: { $cond: [{ $eq: ["$status", "RESOLVED"] }, 1, 0] },
              },
              investigating: {
                $sum: { $cond: [{ $eq: ["$status", "INVESTIGATING"] }, 1, 0] },
              },
            },
          },
          {
            $project: {
              _id: 0,
              open: 1,
              investigating: 1,
              resolved: 1,
              closed: 1,
            },
          },
        ],
      },
    },
    {
      $project: {
        total: { $arrayElemAt: ["$total.total", 0] },
        maxTamperingLocation: { $arrayElemAt: ["$maxTamperingLocation", 0] },
        minTamperingLocation: { $arrayElemAt: ["$minTamperingLocation", 0] },
        maxTamperingCamera: { $arrayElemAt: ["$maxTamperingCamera", 0] },
        minTamperingCamera: { $arrayElemAt: ["$minTamperingCamera", 0] },
        maxCategory: { $arrayElemAt: ["$maxCategory", 0] },
        minCategory: { $arrayElemAt: ["$minCategory", 0] },
        statusStats: { $arrayElemAt: ["$statusStats", 0] },
      },
    },
  ];
  const report = await Incident.aggregate(pipeline);
  if (!report || !report.length) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Reports not available");
  }
  return report[0];
};

function formatDateToLocal(date) {
  if (!date) return "";
  const d = new Date(date);
  d.setHours(d.getHours() + 5);
  d.setMinutes(d.getMinutes() + 30);
  const day = d.getDate().toString().padStart(2, "0");
  const month = (d.getMonth() + 1).toString().padStart(2, "0");
  const year = d.getFullYear();
  return d;
}

function formatTimeToLocal(date) {
  if (!date) return "";
  const d = new Date(date);
  d.setHours(d.getHours() + 5);
  d.setMinutes(d.getMinutes() + 30);
  return d.toLocaleTimeString("en-IN", { hour12: true });
}

const modifyCameraTamperingReportForExcel = async (incidents) => {
  const headers = [
    "Incident Id",
    "Camera Name",
    "Location",
    "Incident Date",
    "Incident Time",
    "Incident Type",
    "Category",
    "Stage",
    "Status",
  ];
  const allDataRows = incidents.map((incident) => ({
    "Incident Id": incident._id,
    "Camera Name": incident.relatedCamera?.name || "",
    Location: incident.location || "",
    "Incident Date": incident.occurredAt
      ? formatDateToLocal(incident.occurredAt)
      : "",
    "Incident Time": incident.occurredAt
      ? formatTimeToLocal(incident.occurredAt)
      : "",
    "Incident Type": incident.type || "",
    Category: incident.category?.name || "",
    Stage: incident.currentStage || "",
    Status: incident.status || "",
  }));
  return { headers, allDataRows };
};

const downloadHeadcountReport = async (filter) => {
  const report = await HeadCount.find(filter).populate("camera");
  if (!report || !report.length) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Reports not available");
  }
  return report;
};

const getHeadcountSummary = async (filter) => {
  const pipeline = [
    {
      $facet: {
        maxCameraCount: [
          { $match: filter },
          {
            $group: {
              _id: "$camera",
              total: { $avg: "$count" },
            },
          },
          {
            $sort: { total: -1 },
          },
          {
            $limit: 1,
          },
          {
            $lookup: {
              from: "cameras",
              localField: "_id",
              foreignField: "_id",
              as: "camera",
            },
          },
          {
            $project: {
              _id: 0,
              camera: "$camera.name",
              total: 1,
            },
          },
        ],
        minCameraCount: [
          { $match: filter },
          {
            $group: {
              _id: "$camera",
              total: { $avg: "$count" },
            },
          },
          {
            $sort: { total: 1 },
          },
          {
            $limit: 1,
          },
          {
            $lookup: {
              from: "cameras",
              localField: "_id",
              foreignField: "_id",
              as: "camera",
            },
          },
          {
            $project: {
              _id: 0,
              camera: "$camera.name",
              total: 1,
            },
          },
        ],
        maxLocationCount: [
          { $match: filter },
          {
            $group: {
              _id: "$location",
              total: { $avg: "$count" },
            },
          },
          {
            $sort: { total: -1 },
          },
          {
            $limit: 1,
          },
          {
            $project: {
              _id: 0,
              location: "$_id",
              total: 1,
            },
          },
        ],
        minLocationCount: [
          { $match: filter },
          {
            $group: {
              _id: "$location",
              total: { $avg: "$count" },
            },
          },
          {
            $sort: { total: 1 },
          },
          {
            $limit: 1,
          },
          {
            $project: {
              _id: 0,
              location: "$_id",
              total: 1,
            },
          },
        ],
        averageCount: [
          { $match: filter },
          {
            $group: {
              _id: null,
              total: { $avg: "$count" },
            },
          },
          {
            $project: {
              _id: 0,
              total: 1,
            },
          },
        ],
        peakTime: [
          {
            $match: filter,
          },
          {
            $addFields: {
              hour: { $hour: "$startTime" },
            },
          },
          {
            $group: {
              _id: "$hour",
              count: { $avg: "$count" },
            },
          },
          {
            $addFields: {
              hourRange: {
                $concat: [
                  { $toString: "$_id" },
                  "-",
                  {
                    $toString: {
                      $mod: [{ $add: ["$_id", 1] }, 24],
                    },
                  },
                ],
              },
            },
          },
          {
            $sort: { count: -1 },
          },
          {
            $limit: 1,
          },
          {
            $project: {
              _id: 0,
              hour: "$hourRange",
              count: "$count",
            },
          },
        ],
        quietHours: [
          {
            $match: filter,
          },
          {
            $addFields: {
              hour: { $hour: "$startTime" },
            },
          },
          {
            $group: {
              _id: "$hour",
              count: { $avg: "$count" },
            },
          },
          {
            $addFields: {
              hourRange: {
                $concat: [
                  { $toString: "$_id" },
                  "-",
                  {
                    $toString: {
                      $mod: [{ $add: ["$_id", 1] }, 24],
                    },
                  },
                ],
              },
            },
          },
          {
            $sort: { count: 1 },
          },
          {
            $limit: 1,
          },
          {
            $project: {
              _id: 0,
              hour: "$hourRange",
              count: "$count",
            },
          },
        ],
      },
    },
  ];
  const report = await HeadCount.aggregate(pipeline);
  return report;
};

const modifyHeadcountForExcel = async (logs) => {
  const headers = ["Location", "Camera", "Start Time", "End Time", "Count"];
  const allDataRows = logs.map((log) => ({
    Location: log.location || "",
    Camera: log.camera?.name || "",
    "Start Time": log.startTime.toLocaleString() || "",
    "End Time": log.endTime.toLocaleString() || "",
    Count: log.count || "",
  }));
  return { headers, allDataRows };
};

const getSmokeFireReport = async (filter) => {
  const report = await Incident.find(filter).populate("category relatedCamera");
  if (!report || !report.length) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Reports not available");
  }
  return report;
};

const getSmokeFireSummary = async (filter) => {
  const pipeline = [
    {
      $facet: {
        total: [
          {
            $match: filter,
          },
          { $count: "total" },
        ],
        maxIncidentLocation: [
          { $match: filter },
          {
            $group: {
              _id: "$location",
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1 } },
          { $limit: 1 },
          {
            $project: {
              _id: 0,
              location: "$_id",
              count: 1,
            },
          },
        ],
        minIncidentLocation: [
          { $match: filter },
          {
            $group: {
              _id: "$location",
              count: { $sum: 1 },
            },
          },
          { $sort: { count: 1 } },
          { $limit: 1 },
          {
            $project: {
              _id: 0,
              location: "$_id",
              count: 1,
            },
          },
        ],
        maxIncidentCamera: [
          { $match: filter },
          {
            $group: {
              _id: "$relatedCamera",
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1 } },
          { $limit: 1 },
          {
            $lookup: {
              from: "cameras",
              localField: "_id",
              foreignField: "_id",
              as: "camera",
            },
          },
          {
            $project: {
              _id: 0,
              camera: { $arrayElemAt: ["$camera.name", 0] },
              count: 1,
            },
          },
        ],
        minIncidentCamera: [
          { $match: filter },
          {
            $group: {
              _id: "$relatedCamera",
              count: { $sum: 1 },
            },
          },
          { $sort: { count: 1 } },
          { $limit: 1 },
          {
            $lookup: {
              from: "cameras",
              localField: "_id",
              foreignField: "_id",
              as: "camera",
            },
          },
          {
            $project: {
              _id: 0,
              camera: { $arrayElemAt: ["$camera.name", 0] },
              count: 1,
            },
          },
        ],
        maxCategory: [
          { $match: filter },
          {
            $group: {
              _id: "$category",
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1 } },
          { $limit: 1 },
          {
            $lookup: {
              from: "categories",
              localField: "_id",
              foreignField: "_id",
              as: "category",
            },
          },
          {
            $project: {
              _id: 0,
              category: { $arrayElemAt: ["$category.name", 0] },
              count: 1,
            },
          },
        ],
        minCategory: [
          { $match: filter },
          {
            $group: {
              _id: "$category",
              count: { $sum: 1 },
            },
          },
          { $sort: { count: 1 } },
          { $limit: 1 },
          {
            $lookup: {
              from: "categories",
              localField: "_id",
              foreignField: "_id",
              as: "category",
            },
          },
          {
            $project: {
              _id: 0,
              category: { $arrayElemAt: ["$category.name", 0] },
              count: 1,
            },
          },
        ],
        statusStats: [
          { $match: filter },
          {
            $group: {
              _id: null,
              open: {
                $sum: { $cond: [{ $eq: ["$status", "OPENED"] }, 1, 0] },
              },
              closed: {
                $sum: { $cond: [{ $eq: ["$status", "CLOSED"] }, 1, 0] },
              },
              resolved: {
                $sum: { $cond: [{ $eq: ["$status", "RESOLVED"] }, 1, 0] },
              },
              investigating: {
                $sum: { $cond: [{ $eq: ["$status", "INVESTIGATING"] }, 1, 0] },
              },
            },
          },
          {
            $project: {
              _id: 0,
              open: 1,
              investigating: 1,
              resolved: 1,
              closed: 1,
            },
          },
        ],
      },
    },
    {
      $project: {
        total: { $arrayElemAt: ["$total.total", 0] },
        maxIncidentLocation: { $arrayElemAt: ["$maxIncidentLocation", 0] },
        minIncidentLocation: { $arrayElemAt: ["$minIncidentLocation", 0] },
        maxIncidentCamera: { $arrayElemAt: ["$maxIncidentCamera", 0] },
        minIncidentCamera: { $arrayElemAt: ["$minIncidentCamera", 0] },
        maxCategory: { $arrayElemAt: ["$maxCategory", 0] },
        minCategory: { $arrayElemAt: ["$minCategory", 0] },
        statusStats: { $arrayElemAt: ["$statusStats", 0] },
      },
    },
  ];
  const report = await Incident.aggregate(pipeline);
  if (!report || !report.length) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Reports not available");
  }
  return report[0];
};

const modifySmokeFireReportForExcel = async (incidents) => {
  const headers = [
    "Incident Id",
    "Camera Name",
    "Location",
    "Incident Time",
    "Incident Type",
    "Category",
    "Stage",
    "Status",
  ];
  const allDataRows = incidents.map((incident) => ({
    "Incident Id": incident._id,
    "Camera Name": incident.relatedCamera?.name || "",
    Location: incident.location || "",
    "Incident Time": incident.occurredAt.toLocaleString() || "",
    "Incident Type": incident.type || "",
    Category: incident.category?.name || "",
    Stage: incident.currentStage || "",
    Status: incident.status || "",
  }));
  return { headers, allDataRows };
};

module.exports = {
  generateReport,
  createReport,
  getReport,
  downloadAttendanceReport,
  getAttendanceSummary,
  getDepartmentSummaryReport,
  modifyForExcel,
  modifyAttendanceForExcel,
  modifyUserAttendanceForExcel,
  attendanceStats,
  cameraSetWiseReport,
  modifyCamSetWiserReportForExcel,
  cameraWiseReport,
  modifyCamWiserReportForExcel,
  getAllCategoriesId,
  getCameraTamperingReport,
  getCameraTamperingSummary,
  modifyCameraTamperingReportForExcel,
  getHeadcountSummary,
  downloadHeadcountReport,
  modifyHeadcountForExcel,
  getSmokeFireReport,
  getSmokeFireSummary,
  modifySmokeFireReportForExcel,
};
