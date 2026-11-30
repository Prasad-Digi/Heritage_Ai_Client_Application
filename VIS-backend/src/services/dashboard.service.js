const { dashboardStats } = require("./incident.service");
const { complianceScore } = require("./compliance.service");
const {
  Incident,
  DailyAttendanceReport,
  Department,
  User,
  Category,
  Camera,
  HeadCount,
} = require("../models");
const catchAsync = require("../utils/catchAsync");

const overview = async (orgId, incidentDays) => {
  const [totalCameras, onlineCameras, offlineCameras] = await Promise.all([
    Camera.countDocuments({ orgId }),
    Camera.countDocuments({ orgId, status: "online" }),
    Camera.countDocuments({ orgId, status: "offline" }),
  ]);
  const incident = await dashboardStats(orgId, incidentDays || 7);
  const compliance = await complianceScore(orgId);
  const agg = await Camera.aggregate([
    { $match: { orgId } },
    { $group: { _id: null, avgUptime: { $avg: "$uptimePercent" } } },
  ]);
  const systemUptime = agg.length ? agg[0].avgUptime : 0;
  const cameras = await Camera.find({ orgId }).select(
    "name location status offlineSince updatedAt uptimePercent"
  );
  const now = Date.now();
  const cameraStatus = cameras.map((c) => ({
    id: c._id,
    name: c.name,
    location: c.location,
    status: c.status,
    offlineForMs:
      c.status === "offline" && c.offlineSince
        ? now - new Date(c.offlineSince).getTime()
        : 0,
    uptimePercent: c.uptimePercent,
    updatedAt: c.updatedAt,
  }));
  return {
    stats: {
      activeCameras: onlineCameras,
      totalCameras,
      camerasOffline: offlineCameras,
      incidents: {
        active: incident.current,
        changePct: incident.changePct,
        recent: incident.recent,
      },
      compliance,
      systemUptime,
    },
    cameraStatus,
    quickActions: [
      { id: "1", label: "Live View", icon: "eye" },
      { id: "2", label: "New Incident", icon: "alert-triangle" },
      { id: "3", label: "Reports", icon: "bar-chart-3" },
      { id: "4", label: "Add Camera", icon: "camera" },
    ],
  };
};

const getCameraStats = async (orgId) => {
  const [total, online, offline, maintenance] = await Promise.all([
    Camera.countDocuments({ orgId }),
    Camera.countDocuments({ orgId, status: "online", archive: false }),
    Camera.countDocuments({ orgId, status: "offline", archive: false }),
    Camera.countDocuments({ orgId, status: "maintenance", archive: false }),
  ]);
  const pipeline = [
    {
      $match: { orgId },
    },
    {
      $group: {
        _id: {
          location: "$location",
          status: "$status",
        },
        count: { $sum: 1 },
      },
    },
    {
      $project: {
        _id: 0,
        site: "$_id.location",
        status: "$_id.status",
        count: 1,
      },
    },
  ];
  const byLocation = await Camera.aggregate(pipeline);
  const result = Object.values(
    byLocation.reduce((acc, { site, status, count }) => {
      if (!acc[site]) {
        acc[site] = { site, total: 0, online: 0, offline: 0, maintenance: 0 };
      }

      acc[site].total += count;
      acc[site][status] = (acc[site][status] || 0) + count;

      return acc;
    }, {})
  );

  return {
    total,
    online,
    offline,
    maintenance,
    byLocation: result,
  };
};

const getIncidentStats = async (orgId) => {
  const [stats] = await Incident.aggregate([
    { $match: { orgId } },
    {
      $facet: {
        statusCounts: [
          {
            $group: {
              _id: "$status",
              count: { $sum: 1 },
            },
          },
        ],
        severityCounts: [
          {
            $group: {
              _id: "$severity",
              count: { $sum: 1 },
            },
          },
        ],
        total: [{ $count: "count" }],
      },
    },
  ]);

  const total = stats.total[0]?.count || 0;
  const statusMap = Object.fromEntries(
    stats.statusCounts.map((s) => [s._id, s.count])
  );
  const severityMap = Object.fromEntries(
    stats.severityCounts.map((s) => [s._id, s.count])
  );

  return {
    total,
    active: statusMap["OPENED"] || 0,
    investigating: statusMap["INVESTIGATING"] || 0,
    resolved: statusMap["RESOLVED"] || 0,
    closed: statusMap["CLOSED"] || 0,
    bySeverity: {
      critical: severityMap["critical"] || 0,
      high: severityMap["high"] || 0,
      medium: severityMap["medium"] || 0,
      low: severityMap["low"] || 0,
    },
  };
};

const getDepartmentWiseAttendanceStats = async (
  orgId,
  { startDate, endDate }
) => {
  const pipeline = [
    {
      $match: {
        orgId,
        shiftStartingTime: {
          $gte: startDate,
          $lte: endDate,
        },
      },
    },
    {
      $group: {
        _id: "$department",
        total: { $sum: 1 },
        onTime: {
          $sum: {
            $cond: [
              {
                $eq: ["$status", "PRESENT"],
              },
              1,
              0,
            ],
          },
        },
        late: {
          $sum: {
            $cond: [
              {
                $eq: ["$status", "LATE"],
              },
              1,
              0,
            ],
          },
        },
        absent: {
          $sum: {
            $cond: [
              {
                $eq: ["$status", "ABSENT"],
              },
              1,
              0,
            ],
          },
        },
      },
    },
    {
      $project: {
        _id: false,
        department: "$_id",
        total: 1,
        onTime: 1,
        late: 1,
        absent: 1,
      },
    },
  ];
  const result = await DailyAttendanceReport.aggregate(pipeline);
  return result;
};

const getAllDepartments = async (filter) => {
  return await Department.find(filter);
};

const getDepartmentWiseAverageProductivity = async (
  orgId,
  { startDate, endDate }
) => {
  const pipeline = [
    {
      $match: {
        orgId,
        shiftStartingTime: {
          $gte: startDate,
          $lte: endDate,
        },
        onPremiseTime: {
          $exists: true,
          $ne: null,
        },
      },
    },
    {
      $addFields: {
        shiftDuration: {
          $divide: [
            { $subtract: ["$expectedCheckOut", "$expectedCheckIn"] },
            1000 * 60,
          ],
        },
      },
    },
    {
      $group: {
        _id: "$department",
        productivity: {
          $avg: {
            $multiply: [
              {
                $divide: ["$onPremiseTime", "$shiftDuration"],
              },
              100,
            ],
          },
        },
      },
    },
    {
      $project: {
        _id: false,
        department: "$_id",
        productivity: {
          $round: ["$productivity", 2],
        },
      },
    },
  ];
  const result = await DailyAttendanceReport.aggregate(pipeline);
  return result;
};

const getUserWiseStats = async (filter) => {
  const pipeline = [
    {
      $match: { ...filter },
    },
    {
      $addFields: {
        checkIn: {
          $cond: [
            { $eq: ["$checkInTime", null] },
            null,
            {
              $toDate: {
                $ifNull: [
                  { $getField: { field: "date", input: "$checkInTime" } },
                  "$checkInTime",
                ],
              },
            },
          ],
        },
        checkOut: {
          $cond: [
            { $eq: ["$checkOutTime", null] },
            null,
            {
              $toDate: {
                $ifNull: [
                  { $getField: { field: "date", input: "$checkOutTime" } },
                  "$checkOutTime",
                ],
              },
            },
          ],
        },
      },
    },
    {
      $addFields: {
        shiftDuration: {
          $divide: [
            { $subtract: ["$expectedCheckOut", "$expectedCheckIn"] },
            1000 * 60, // convert ms to minutes
          ],
        },
      },
    },
    {
      $group: {
        _id: "$userId",
        avgProductivity: {
          $avg: {
            $cond: [
              {
                $and: [
                  { $ne: ["$onPremiseTime", null] },
                  { $ne: ["$shiftDuration", 0] },
                ],
              },
              {
                $multiply: [
                  { $divide: ["$onPremiseTime", "$shiftDuration"] },
                  100,
                ],
              },
              null,
            ],
          },
        },
        avgCheckIn: { $avg: { $toLong: "$checkIn" } },
        avgCheckOut: { $avg: { $toLong: "$checkOut" } },
      },
    },
    {
      $project: {
        _id: 0,
        userId: "$_id",
        avgProductivity: { $round: ["$avgProductivity", 2] },
        avgCheckIn: { $toDate: "$avgCheckIn" },
        avgCheckOut: { $toDate: "$avgCheckOut" },
      },
    },
  ];

  const result = await DailyAttendanceReport.aggregate(pipeline);
  return result;
};

const getAllUsers = async (filter) => {
  return await User.find(filter);
};

const getDepartmentWiseStats = async (filter) => {
  const pipeline = [
    {
      $match: { ...filter },
    },
    {
      $addFields: {
        checkIn: {
          $cond: [
            { $eq: ["$checkInTime", null] },
            null,
            {
              $toDate: {
                $ifNull: [
                  { $getField: { field: "date", input: "$checkInTime" } },
                  "$checkInTime",
                ],
              },
            },
          ],
        },
        checkOut: {
          $cond: [
            { $eq: ["$checkOutTime", null] },
            null,
            {
              $toDate: {
                $ifNull: [
                  { $getField: { field: "date", input: "$checkOutTime" } },
                  "$checkOutTime",
                ],
              },
            },
          ],
        },
      },
    },
    {
      $addFields: {
        shiftDuration: {
          $divide: [
            { $subtract: ["$expectedCheckOut", "$expectedCheckIn"] },
            1000 * 60, // ms → minutes
          ],
        },
      },
    },
    {
      $group: {
        _id: "$department",
        avgProductivity: {
          $avg: {
            $cond: [
              {
                $and: [
                  { $ne: ["$onPremiseTime", null] },
                  { $ne: ["$shiftDuration", 0] },
                ],
              },
              {
                $multiply: [
                  { $divide: ["$onPremiseTime", "$shiftDuration"] },
                  100,
                ],
              },
              null,
            ],
          },
        },
        avgCheckIn: { $avg: { $toLong: "$checkIn" } },
        avgCheckOut: { $avg: { $toLong: "$checkOut" } },
      },
    },
    {
      $project: {
        _id: 0,
        department: "$_id",
        avgProductivity: { $round: ["$avgProductivity", 2] },
        avgCheckIn: { $toDate: "$avgCheckIn" },
        avgCheckOut: { $toDate: "$avgCheckOut" },
      },
    },
  ];
  return await DailyAttendanceReport.aggregate(pipeline);
};

const getOvertimeHoursByUsers = async (filter) => {
  const pipeline = [
    {
      $match: {
        ...filter,
        onPremiseTime: {
          $exists: true,
          $ne: null,
        },
      },
    },
    {
      $addFields: {
        shiftDuration: {
          $divide: [
            {
              $subtract: ["$expectedCheckOut", "$expectedCheckIn"],
            },
            1000 * 60,
          ],
        },
      },
    },
    {
      $match: {
        $expr: {
          $gt: ["$onPremiseTime", "$shiftDuration"],
        },
      },
    },
    {
      $addFields: {
        overTimeHours: {
          $subtract: ["$onPremiseTime", "$shiftDuration"],
        },
      },
    },
    {
      $group: {
        _id: "$userId",
        avgOvertimeHours: {
          $round: [{ $avg: "$overTimeHours" }, 2],
        },
        totalOvertimeHours: {
          $sum: "$overTimeHours",
        },
      },
    },
  ];
  const result = await DailyAttendanceReport.aggregate(pipeline);
  return result;
};

const getOvertimeHoursByDepartment = async (filter) => {
  const pipeline = [
    {
      $match: {
        ...filter,
        onPremiseTime: {
          $exists: true,
          $ne: null,
        },
      },
    },
    {
      $addFields: {
        shiftDuration: {
          $divide: [
            {
              $subtract: ["$expectedCheckOut", "$expectedCheckIn"],
            },
            1000 * 60,
          ],
        },
      },
    },
    {
      $match: {
        $expr: {
          $gt: ["$onPremiseTime", "$shiftDuration"],
        },
      },
    },
    {
      $addFields: {
        overTimeHours: {
          $divide: [{ $subtract: ["$onPremiseTime", "$shiftDuration"] }, 60],
        },
      },
    },
    {
      $group: {
        _id: "$department",
        avgOvertimeHours: { $avg: "$overTimeHours" },
        totalOvertimeHours: {
          $sum: "$overTimeHours",
        },
      },
    },
    {
      $project: {
        _id: 0,
        department: "$_id",
        avgOvertimeHours: { $round: ["$avgOvertimeHours", 1] },
        totalOvertimeHours: { $round: ["$totalOvertimeHours", 1] },
      },
    },
  ];
  const result = await DailyAttendanceReport.aggregate(pipeline);
  return result;
};

const getAllCategoriesId = async (filter) => {
  const category = await Category.distinct("_id", filter);
  return category;
};

const days = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const getLastWeekTrend = async (filter) => {
  const pipeline = [
    {
      $match: {
        ...filter,
      },
    },
    {
      $addFields: {
        dayOfWeek: {
          $dayOfWeek: "$occurredAt",
        },
      },
    },
    {
      $group: {
        _id: "$dayOfWeek",
        count: {
          $sum: 1,
        },
      },
    },
    {
      $project: {
        _id: 0,
        day: "$_id",
        count: 1,
      },
    },
  ];
  const result = await Incident.aggregate(pipeline);
  const trendByDay = days.map((day, index) => {
    const mongoDay = index + 1;
    const entry = result.find((r) => r.day === mongoDay);
    return {
      day,
      count: entry ? entry.count : 0,
    };
  });
  const todayIndex = new Date().getDay();
  const orderedTrend = [
    ...trendByDay.slice(todayIndex),
    ...trendByDay.slice(0, todayIndex),
  ];
  return orderedTrend;
};

const getTopCameraTrend = async (filter) => {
  const pipeline = [
    {
      $match: {
        ...filter,
      },
    },
    {
      $group: {
        _id: "$relatedCamera",
        count: {
          $sum: 1,
        },
      },
    },
    {
      $sort: {
        count: -1,
      },
    },
    {
      $limit: 5,
    },
    {
      $project: {
        _id: 0,
        cameraId: "$_id",
        count: 1,
      },
    },
  ];
  const result = await Incident.aggregate(pipeline);
  return result;
};

const getAllCameras = async (filter) => {
  const cameras = await Camera.find(filter);
  return cameras;
};

const getTopLocationTrend = async (filter) => {
  const pipeline = [
    {
      $match: {
        ...filter,
      },
    },
    {
      $group: {
        _id: "$location",
        count: {
          $sum: 1,
        },
      },
    },
    {
      $sort: {
        count: -1,
      },
    },
    {
      $limit: 5,
    },
    {
      $project: {
        _id: 0,
        location: "$_id",
        count: 1,
      },
    },
  ];
  const result = await Incident.aggregate(pipeline);
  return result;
};

const getCategoryWiseStats = async (filter) => {
  const pipeline = [
    {
      $match: {
        ...filter,
      },
    },
    {
      $group: {
        _id: "$category",
        count: {
          $sum: 1,
        },
      },
    },
    {
      $project: {
        _id: 0,
        category: "$_id",
        count: 1,
      },
    },
  ];
  const result = await Incident.aggregate(pipeline);
  return result;
};

const getAllCategories = async (filter) => {
  const categories = await Category.find(filter);
  return categories;
};

const getHeadCount = async (filter) => {
  const pipeline = [
    {
      $match: {
        ...filter,
      },
    },
    {
      // 2️⃣ Extract the hour of the day (UTC by default)
      $addFields: {
        hour: {
          $hour: {
            date: "$startTime",
            timezone: "Asia/Kolkata",
          },
        },
      },
    },
    {
      // 3️⃣ Group by hour and sum the counts
      $group: {
        _id: "$hour",
        totalCount: { $sum: "$count" },
      },
    },
    {
      // 4️⃣ Format the hour range like "0-1", "1-2", ..., "23-0"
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
      $project: {
        _id: 0,
        hour: "$hourRange",
        count: { $round: ["$totalCount", 0] },
      },
    },
    {
      $sort: { hour: 1 },
    },
  ];
  const result = await HeadCount.aggregate(pipeline);
  const fullDay = Array.from({ length: 24 }, (_, i) => {
    const nextHour = (i + 1) % 24;
    const hourLabel = `${i}-${nextHour}`;
    const existing = result.find((r) => r.hour === hourLabel);
    return {
      hour: hourLabel,
      count: existing ? existing.count : 0,
    };
  });

  return fullDay;
};

const getWeekWiseHeadCount = async (filter) => {
  const pipeline = [
    {
      $match: {
        ...filter,
      },
    },
    {
      $addFields: {
        day: { $dayOfWeek: "$startTime" },
      },
    },
    {
      $group: {
        _id: "$day",
        count: { $sum: "$count" },
      },
    },
    {
      $project: {
        _id: 0,
        day: "$_id",
        count: {
          $round: ["$count", 0],
        },
      },
    },
  ];
  const result = await HeadCount.aggregate(pipeline);
  const report = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // 7 days ago (previous 7 days excluding today)
  const startDate = new Date(today);
  startDate.setDate(today.getDate() - 7);

  for (let i = 0; i < 7; i++) {
    const d = new Date(startDate);
    d.setDate(startDate.getDate() + i);

    const dayIndex = d.getDay();
    const dayName = days[dayIndex];

    const record = result.find((rec) => rec.day === dayIndex + 1);

    report.push({
      day: dayName,
      count: record ? record.count : 0,
    });
  }

  return report;
};

const getLastWeekTopHeadCount = async (filter) => {
  const pipeline = [
    {
      $match: {
        ...filter,
      },
    },
    {
      // 2️⃣ Extract the hour of the day (UTC by default)
      $addFields: {
        hour: {
          $hour: {
            date: "$startTime",
            timezone: "Asia/Kolkata",
          },
        },
      },
    },
    {
      // 3️⃣ Group by hour and sum the counts
      $group: {
        _id: "$hour",
        totalCount: { $sum: "$count" },
      },
    },
    {
      // 4️⃣ Format the hour range like "0-1", "1-2", ..., "23-0"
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
      $project: {
        _id: 0,
        hour: "$hourRange",
        count: { $round: ["$totalCount", 0] },
      },
    },
    {
      $sort: { hour: 1 },
    },
  ];
  const result = await HeadCount.aggregate(pipeline);
  const fullDay = Array.from({ length: 24 }, (_, i) => {
    const nextHour = (i + 1) % 24;
    const hourLabel = `${i}-${nextHour}`;
    const existing = result.find((r) => r.hour === hourLabel);
    return {
      hour: hourLabel,
      count: existing ? existing.count : 0,
    };
  });
  const top5 = fullDay.sort((a, b) => b.count - a.count).slice(0, 5);

  return top5;
};

const getAggregatedHeadCount = async (filter, interval, rangeStart, rangeEnd) => {
  const records = await HeadCount.find(filter, { startTime: 1, count: 1 }).lean();

  const stepMs = interval * 60 * 1000;
  const startMs = rangeStart.getTime();
  const endMs = rangeEnd.getTime();
  const slots = [];
  for (let t = startMs; t < endMs; t += stepMs) {
    slots.push({
      startTime: new Date(t),
      endTime: new Date(Math.min(t + stepMs, endMs)),
      count: 0,
    });
  }

  records.forEach((rec) => {
    const ts = new Date(rec.startTime).getTime();
    if (ts < startMs || ts >= endMs) return;
    const slot = slots[Math.floor((ts - startMs) / stepMs)];
    if (slot) slot.count += rec.count || 0;
  });

  return slots;
};

const getCameraTamperingWeekWise = async (filter) => {
  const pipeline = [
    {
      $match: {
        ...filter,
      },
    },
    {
      $addFields: {
        day: { $dayOfWeek: "$occurredAt" },
      },
    },
    {
      $group: {
        _id: "$day",
        count: { $sum: 1 },
      },
    },
    {
      $project: {
        _id: 0,
        day: "$_id",
        count: 1,
      },
    },
  ];
  const result = await Incident.aggregate(pipeline);
  const report = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // 7 days ago (previous 7 days excluding today)
  const startDate = new Date(today);
  startDate.setDate(today.getDate() - 7);

  for (let i = 0; i < 7; i++) {
    const d = new Date(startDate);
    d.setDate(startDate.getDate() + i);

    const dayIndex = d.getDay();
    const dayName = days[dayIndex];

    const record = result.find((rec) => rec.day === dayIndex + 1);

    report.push({
      day: dayName,
      count: record ? record.count : 0,
    });
  }

  return report;
};

const getCameraTamperingCategoryWise = async (filter) => {
  const pipeline = [
    {
      $match: {
        ...filter,
      },
    },
    {
      $group: {
        _id: "$category",
        count: { $sum: 1 },
      },
    },
    {
      $project: {
        _id: 0,
        category: "$_id",
        count: 1,
      },
    },
  ];
  const result = await Incident.aggregate(pipeline);
  return result;
};

const getUnAuthStats = async (filter, startDate, endDate) => {
  const pipeline = [
    {
      $facet: {
        total: [
          {
            $match: {
              ...filter,
            },
          },
          {
            $count: "count",
          },
          {
            $project: {
              _id: 0,
              count: 1,
            },
          },
        ],
        today: [
          {
            $match: {
              ...filter,
              occurredAt: {
                $gte: startDate,
                $lt: endDate,
              },
            },
          },
          {
            $count: "count",
          },
          {
            $project: {
              _id: 0,
              count: 1,
            },
          },
        ],
      },
    },
  ];
  const result = await Incident.aggregate(pipeline);
  const total = result[0]?.total[0]?.count || 0;
  const today = result[0]?.today[0]?.count || 0;
  return { total, today };
};

const getHeadCountStats = async (filter, startDate, endDate) => {
  const pipeline = [
    {
      $facet: {
        total: [
          {
            $match: {
              ...filter,
            },
          },
          {
            $group: {
              _id: null,
              count: { $avg: "$count" },
            },
          },
          {
            $project: {
              _id: 0,
              count: 1,
            },
          },
        ],
        today: [
          {
            $match: {
              ...filter,
              startTime: {
                $gte: startDate,
                $lte: endDate,
              },
            },
          },
          {
            $group: {
              _id: null,
              count: { $avg: "$count" },
            },
          },
          {
            $project: {
              _id: 0,
              count: {
                $round: ["$count", 2],
              },
            },
          },
        ],
      },
    },
  ];
  const result = await HeadCount.aggregate(pipeline);
  const total = result[0]?.total[0]?.count.toFixed(2) || 0;
  const today = result[0]?.today[0]?.count || 0;
  return { total, today };
};

const getCameraTamperingStats = async (filter, startDate, endDate) => {
  const pipeline = [
    {
      $facet: {
        total: [
          {
            $match: {
              ...filter,
            },
          },
          {
            $count: "count",
          },
          {
            $project: {
              _id: 0,
              count: 1,
            },
          },
        ],
        today: [
          {
            $match: {
              ...filter,
              occurredAt: {
                $gte: startDate,
                $lt: endDate,
              },
            },
          },
          {
            $count: "count",
          },
          {
            $project: {
              _id: 0,
              count: 1,
            },
          },
        ],
      },
    },
  ];
  const result = await Incident.aggregate(pipeline);
  const total = result[0]?.total[0]?.count || 0;
  const today = result[0]?.today[0]?.count || 0;
  return { total, today };
};

const getTopIssueCategory = async (filter, startDate, endDate) => {
  const pipeline = [
    {
      $facet: {
        total: [
          {
            $match: {
              ...filter,
            },
          },
          {
            $group: {
              _id: "$category",
              count: { $sum: 1 },
            },
          },
          {
            $sort: {
              count: -1,
            },
          },
          {
            $limit: 1,
          },
          {
            $project: {
              _id: 0,
              category: "$_id",
              count: 1,
            },
          },
        ],
        today: [
          {
            $match: {
              ...filter,
              occurredAt: {
                $gte: startDate,
                $lt: endDate,
              },
            },
          },
          {
            $group: {
              _id: "$category",
              count: { $sum: 1 },
            },
          },
          {
            $sort: {
              count: -1,
            },
          },
          {
            $limit: 1,
          },
          {
            $project: {
              _id: 0,
              category: "$_id",
              count: 1,
            },
          },
        ],
      },
    },
  ];
  const result = await Incident.aggregate(pipeline);
  const total = result[0]?.total || [];
  const today = result[0]?.today || [];
  return { total, today };
};

const getMTTRStats = async (filter, startDate, endDate) => {
  const pipeline = [
    {
      $facet: {
        total: [
          {
            $match: {
              ...filter,
              status: { $in: ["RESOLVED", "CLOSED"] },
            },
          },
          {
            $addFields: {
              resTime: { $subtract: ["$stage3.completedOn", "$occurredAt"] },
            },
          },
          {
            $group: {
              _id: null,
              count: { $avg: "$resTime" },
            },
          },
          {
            $project: {
              _id: 0,
              count: {
                $round: [
                  {
                    $divide: ["$count", 1000 * 60 * 60],
                  },
                  2,
                ],
              },
            },
          },
        ],
        today: [
          {
            $match: {
              ...filter,
              status: { $in: ["RESOLVED", "CLOSED"] },
              occurredAt: {
                $gte: startDate,
                $lt: endDate,
              },
            },
          },
          {
            $addFields: {
              resTime: { $subtract: ["$stage3.completedOn", "$occurredAt"] },
            },
          },
          {
            $group: {
              _id: null,
              count: { $avg: "$resTime" },
            },
          },
          {
            $project: {
              _id: 0,
              count: {
                $round: [
                  {
                    $divide: ["$count", 1000 * 60 * 60],
                  },
                  2,
                ],
              },
            },
          },
        ],
      },
    },
  ];
  const result = await Incident.aggregate(pipeline);
  const total = result[0]?.total[0]?.count || 0;
  const today = result[0]?.today[0]?.count || 0;
  return { total, today };
};

const getHeadCountOverviewByBlock = async (filter) => {
  const pipeline = [
    { $match: filter },
    {
      $lookup: {
        from: "cameras",
        localField: "camera",
        foreignField: "_id",
        as: "cameraInfo",
      },
    },
    {
      $addFields: {
        cameraInfo: { $arrayElemAt: ["$cameraInfo", 0] },
      },
    },
    {
      $match: {
        "cameraInfo.archive": { $ne: true },
      },
    },
    {
      $project: {
        count: 1,
        block: {
          $let: {
            vars: {
              trimmed: { $trim: { input: { $ifNull: ["$cameraInfo.block", ""] } } },
            },
            in: {
              $cond: [
                { $eq: ["$$trimmed", ""] },
                "Unassigned",
                "$$trimmed",
              ],
            },
          },
        },
        floor: {
          $let: {
            vars: {
              trimmed: { $trim: { input: { $ifNull: ["$cameraInfo.floor", ""] } } },
            },
            in: {
              $cond: [
                { $eq: ["$$trimmed", ""] },
                "Unassigned",
                "$$trimmed",
              ],
            },
          },
        },
      },
    },
    {
      $group: {
        _id: { block: "$block", floor: "$floor" },
        floorCount: { $sum: "$count" },
      },
    },
    { $sort: { "_id.block": 1, floorCount: -1 } },
    {
      $group: {
        _id: "$_id.block",
        totalCount: { $sum: "$floorCount" },
        floors: { $push: { floor: "$_id.floor", count: "$floorCount" } },
      },
    },
    {
      $project: {
        _id: 0,
        block: "$_id",
        totalCount: 1,
        busiestFloor: { $arrayElemAt: ["$floors", 0] },
      },
    },
    { $sort: { block: 1 } },
  ];
  return HeadCount.aggregate(pipeline);
};

module.exports = {
  overview,
  getCameraStats,
  getIncidentStats,
  getDepartmentWiseAttendanceStats,
  getAllDepartments,
  getDepartmentWiseAverageProductivity,
  getUserWiseStats,
  getAllUsers,
  getDepartmentWiseStats,
  getOvertimeHoursByUsers,
  getOvertimeHoursByDepartment,
  getAllCategoriesId,
  getLastWeekTrend,
  getTopCameraTrend,
  getAllCameras,
  getTopLocationTrend,
  getCategoryWiseStats,
  getAllCategories,
  getHeadCount,
  getWeekWiseHeadCount,
  getLastWeekTopHeadCount,
  getAggregatedHeadCount,
  getCameraTamperingWeekWise,
  getCameraTamperingCategoryWise,
  getUnAuthStats,
  getHeadCountStats,
  getCameraTamperingStats,
  getTopIssueCategory,
  getMTTRStats,
  getHeadCountOverviewByBlock,
};
