const catchAsync = require("../utils/catchAsync");
const { overview } = require("../services/dashboard.service");
const dashboardService = require("../services/dashboard.service");
const branchService = require("../services/branch.service");

const scopeHeadCountFilter = async (filter, orgId, query) => {
  const ids = await branchService.resolveCameraScope(orgId, {
    branch: query.branch,
    cameraIds: query.cameraIds,
    cameraId: query.camera,
  });
  if (ids) filter.camera = ids.length === 1 ? ids[0] : { $in: ids };
  return filter;
};

const getOverview = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const days = req.query.days ? Number(req.query.days) : 7;
  const data = await overview(orgId, days);
  res.send(data);
});

const getCameraStats = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const data = await dashboardService.getCameraStats(orgId);
  res.send(data);
});

const getIncidentStats = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const data = await dashboardService.getIncidentStats(orgId);
  res.send(data);
});

const getDepartmentWiseAttendanceStats = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const now = new Date();

  const previousDay = new Date(now);
  previousDay.setDate(now.getDate() - 1);

  const startDate = new Date(previousDay);
  startDate.setHours(0, 0, 0, 0);

  const endDate = new Date(previousDay);
  endDate.setHours(23, 59, 59, 999);
  const data = await dashboardService.getDepartmentWiseAttendanceStats(orgId, {
    startDate,
    endDate,
  });
  const deptFilter = {
    orgId: req.user.orgId,
    archive: false,
  };
  const departments = await dashboardService.getAllDepartments(deptFilter);
  const deptMaps = new Map(departments.map((dept) => [dept._id, dept.name]));
  const result = data
    .filter((item) => Object.values(item).every((value) => value !== null))
    .map((item) => {
      return {
        ...item,
        department: deptMaps.get(item.department),
      };
    });
  res.send(result);
});

const getDepartmentWiseAverageProductivity = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const now = new Date();

  const previousDay = new Date(now);
  previousDay.setDate(now.getDate() - 1);

  const startDate = new Date(previousDay);
  startDate.setHours(0, 0, 0, 0);

  const endDate = new Date(previousDay);
  endDate.setHours(23, 59, 59, 999);
  const data = await dashboardService.getDepartmentWiseAverageProductivity(
    orgId,
    {
      startDate,
      endDate,
    }
  );
  const deptFilter = {
    orgId: req.user.orgId,
    archive: false,
  };
  const departments = await dashboardService.getAllDepartments(deptFilter);
  const deptMaps = new Map(departments.map((dept) => [dept._id, dept.name]));
  const result = data
    .filter((item) => Object.values(item).every((value) => value !== null))
    .map((item) => {
      return {
        ...item,
        department: deptMaps.get(item.department),
      };
    });
  res.send(result);
});

const getUserWiseStats = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const { shiftId, userId } = req.query;
  const now = new Date();

  const startDate = new Date(now);
  startDate.setDate(now.getDate() - 7);
  startDate.setHours(0, 0, 0, 0);

  const endDate = new Date(now);
  endDate.setDate(now.getDate() - 1);
  endDate.setHours(23, 59, 59, 999);
  const filter = {
    orgId,
    shiftStartingTime: {
      $gte: startDate,
      $lte: endDate,
    },
  };
  if (userId) {
    filter.userId = userId;
  }
  if (shiftId) {
    filter.shiftId = shiftId;
  }
  const data = await dashboardService.getUserWiseStats(filter);
  const userFilter = {
    orgId: req.user.orgId,
    archive: false,
  };
  const users = await dashboardService.getAllUsers(userFilter);
  const userMaps = new Map(users.map((user) => [user._id, user.name]));
  const result = data
    .filter((item) => Object.values(item).every((value) => value !== null))
    .map((item) => {
      return {
        ...item,
        userId: userMaps.get(item.userId),
      };
    });
  res.send(result);
});

const getDepartmentWiseStats = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const { shiftId } = req.query;
  const now = new Date();

  const startDate = new Date(now);
  startDate.setDate(now.getDate() - 7);
  startDate.setHours(0, 0, 0, 0);

  const endDate = new Date(now);
  endDate.setDate(now.getDate() - 1);
  endDate.setHours(23, 59, 59, 999);
  const filter = {
    orgId,
    shiftStartingTime: {
      $gte: startDate,
      $lte: endDate,
    },
  };
  if (shiftId) {
    filter.shiftId = shiftId;
  }
  const data = await dashboardService.getDepartmentWiseStats(filter);
  const deptFilter = {
    orgId: req.user.orgId,
    archive: false,
  };
  const departments = await dashboardService.getAllDepartments(deptFilter);
  const deptMaps = new Map(departments.map((dept) => [dept._id, dept.name]));
  const result = data
    .filter((item) => Object.values(item).every((value) => value !== null))
    .map((item) => {
      return {
        ...item,
        department: deptMaps.get(item.department),
      };
    });
  res.send(result);
});

const getOvertimeHoursByUsers = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const now = new Date();

  const startDate = new Date(now);
  startDate.setDate(now.getDate() - 7);
  startDate.setHours(0, 0, 0, 0);

  const endDate = new Date(now);
  endDate.setDate(now.getDate() - 1);
  endDate.setHours(23, 59, 59, 999);
  const filter = {
    orgId,
    shiftStartingTime: {
      $gte: startDate,
      $lte: endDate,
    },
  };
  const data = await dashboardService.getOvertimeHoursByUsers(filter);
  res.send(data);
});

const getOvertimeHoursByDepartment = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const now = new Date();

  const startDate = new Date(now);
  startDate.setDate(now.getDate() - 7);
  startDate.setHours(0, 0, 0, 0);

  const endDate = new Date(now);
  endDate.setDate(now.getDate() - 1);
  endDate.setHours(23, 59, 59, 999);
  const filter = {
    orgId,
    shiftStartingTime: {
      $gte: startDate,
      $lte: endDate,
    },
  };
  const data = await dashboardService.getOvertimeHoursByDepartment(filter);
  const deptFilter = {
    orgId: req.user.orgId,
    archive: false,
  };
  const departments = await dashboardService.getAllDepartments(deptFilter);
  const deptMaps = new Map(departments.map((dept) => [dept._id, dept.name]));
  const result = data
    .filter((item) => Object.values(item).every((value) => value !== null))
    .map((item) => {
      return {
        ...item,
        department: deptMaps.get(item.department),
      };
    });
  res.send(result);
});

const getLastWeekTrend = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const now = new Date();

  const startDate = new Date(now);
  startDate.setDate(now.getDate() - 6);
  startDate.setHours(0, 0, 0, 0);

  const endDate = new Date(now);
  endDate.setDate(now.getDate());
  endDate.setHours(23, 59, 59, 999);
  const uaCategories = await dashboardService.getAllCategoriesId({
    name: {
      $in: ["UNAUTHORIZED_ACCESS", "BLACKLISTED_USER", "CAMERA_SPECIFIC"],
    },
    archive: false,
  });
  const filter = {
    orgId,
    occurredAt: {
      $gte: startDate,
      $lte: endDate,
    },
    category: {
      $in: uaCategories,
    },
  };
  const data = await dashboardService.getLastWeekTrend(filter);
  res.send(data);
});

const getTopCameraTrend = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const now = new Date();

  const startDate = new Date(now);
  startDate.setDate(now.getDate() - 6);
  startDate.setHours(0, 0, 0, 0);

  const endDate = new Date(now);
  endDate.setDate(now.getDate());
  endDate.setHours(23, 59, 59, 999);
  const uaCategories = await dashboardService.getAllCategoriesId({
    name: {
      $in: ["UNAUTHORIZED_ACCESS", "BLACKLISTED_USER", "CAMERA_SPECIFIC"],
    },
    archive: false,
  });
  const filter = {
    orgId,
    occurredAt: {
      $gte: startDate,
      $lte: endDate,
    },
    category: {
      $in: uaCategories,
    },
  };
  const data = await dashboardService.getTopCameraTrend(filter);
  const cameraIds = data.map((item) => item.cameraId);
  const cameraFilter = {
    orgId: req.user.orgId,
    _id: {
      $in: cameraIds,
    },
    archive: false,
  };
  const cameras = await dashboardService.getAllCameras(cameraFilter);
  const cameraMaps = new Map(
    cameras.map((camera) => [camera._id, camera.name])
  );
  for (const item of data) {
    item.cameraId = cameraMaps.get(item.cameraId);
  }
  res.send(data);
});

const getTopLocationTrend = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const now = new Date();

  const startDate = new Date(now);
  startDate.setDate(now.getDate() - 6);
  startDate.setHours(0, 0, 0, 0);

  const endDate = new Date(now);
  endDate.setDate(now.getDate());
  endDate.setHours(23, 59, 59, 999);
  const uaCategories = await dashboardService.getAllCategoriesId({
    name: {
      $in: ["UNAUTHORIZED_ACCESS", "BLACKLISTED_USER", "CAMERA_SPECIFIC"],
    },
    archive: false,
  });
  const filter = {
    orgId,
    occurredAt: {
      $gte: startDate,
      $lte: endDate,
    },
    category: {
      $in: uaCategories,
    },
  };
  const data = await dashboardService.getTopLocationTrend(filter);
  res.send(data);
});

const getCategoryWiseStats = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const uaCategories = await dashboardService.getAllCategoriesId({
    name: {
      $in: ["UNAUTHORIZED_ACCESS", "BLACKLISTED_USER", "CAMERA_SPECIFIC"],
    },
    archive: false,
  });
  const filter = {
    orgId,
    category: {
      $in: uaCategories,
    },
    archive: false,
  };
  const data = await dashboardService.getCategoryWiseStats(filter);
  const cat = await dashboardService.getAllCategories({
    name: {
      $in: ["UNAUTHORIZED_ACCESS", "BLACKLISTED_USER", "CAMERA_SPECIFIC"],
    },
    archive: false,
  });
  const catMaps = new Map(cat.map((c) => [c._id, c.name]));
  for (const item of data) {
    item.category = catMaps.get(item.category);
  }
  res.send(data);
});

const getHeadCount = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const { date, camera } = req.query;
  let startDate;
  let endDate;
  if (!date) {
    const now = new Date();
    startDate = new Date(now);
    startDate.setDate(now.getDate());
    startDate.setHours(0, 0, 0, 0);
    endDate = new Date(now);
    endDate.setDate(now.getDate());
    endDate.setHours(23, 59, 59, 999);
  }
  const filter = {
    orgId,
    startTime: {
      $gte: startDate,
      $lte: endDate,
    },
  };
  if (camera) {
    filter.camera = camera;
  }
  const data = await dashboardService.getHeadCount(filter);
  res.send(data);
});

const getWeekWiseHeadCount = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const now = new Date();
  const startDate = new Date(now);
  startDate.setDate(now.getDate() - 7);
  startDate.setHours(0, 0, 0, 0);
  const endDate = new Date(now);
  endDate.setDate(now.getDate() - 1);
  endDate.setHours(23, 59, 59, 999);
  const filter = {
    orgId,
    startTime: {
      $gte: startDate,
      $lte: endDate,
    },
  };
  await scopeHeadCountFilter(filter, orgId, req.query);
  const data = await dashboardService.getWeekWiseHeadCount(filter);
  res.send(data);
});

const getLastWeekTopHeadCount = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const now = new Date();
  const startDate = new Date(now);
  startDate.setDate(now.getDate() - 7);
  startDate.setHours(0, 0, 0, 0);
  const endDate = new Date(now);
  endDate.setDate(now.getDate() - 1);
  endDate.setHours(23, 59, 59, 999);
  const filter = {
    orgId,
    startTime: {
      $gte: startDate,
      $lte: endDate,
    },
  };
  
  await scopeHeadCountFilter(filter, orgId, req.query);
  const data = await dashboardService.getLastWeekTopHeadCount(filter);
  res.send(data);
});

const mergeHeadCounts = (prevMonth, currMonth) => {
  const allHours = new Set([
    ...prevMonth.map((item) => item.hour),
    ...currMonth.map((item) => item.hour),
  ]);

  const merged = Array.from(allHours).map((hour) => {
    const prev = prevMonth.find((item) => item.hour === hour);
    const curr = currMonth.find((item) => item.hour === hour);

    return {
      hour,
      lastMonth: prev ? prev.count : 0,
      currentMonth: curr ? curr.count : 0,
    };
  });

  return merged;
};

const getMonthWiseHeadCount = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const now = new Date();

  // 🔹 Current month range
  const currMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const currMonthEnd = new Date(
    now.getFullYear(),
    now.getMonth() + 1,
    0,
    23,
    59,
    59,
    999
  );

  // 🔹 Previous month range
  const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevMonthEnd = new Date(
    now.getFullYear(),
    now.getMonth(),
    0,
    23,
    59,
    59,
    999
  );

  const scope = await scopeHeadCountFilter({}, orgId, req.query);

  const prevFilter = {
    orgId,
    startTime: { $gte: prevMonthStart, $lte: prevMonthEnd },
    ...scope,
  };

  const currFilter = {
    orgId,
    startTime: { $gte: currMonthStart, $lte: currMonthEnd },
    ...scope,
  };

  const [prevMonth, currMonth] = await Promise.all([
    dashboardService.getHeadCount(prevFilter),
    dashboardService.getHeadCount(currFilter),
  ]);

  const data = mergeHeadCounts(prevMonth, currMonth);

  res.send(data);
});

const getAggregatedHeadCount = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const { date, camera } = req.query;
  const interval = req.query.interval || 60;
  const startTime = req.query.startTime || "00:00";
  const endTime = req.query.endTime || "23:59";

  const rangeStart = new Date(`${date}T${startTime}:00.000+05:30`);
  const rangeEnd = new Date(`${date}T${endTime}:59.999+05:30`);

  const filter = {
    orgId,
    startTime: { $gte: rangeStart, $lte: rangeEnd },
  };
  await scopeHeadCountFilter(filter, orgId, req.query);

  const slots = await dashboardService.getAggregatedHeadCount(
    filter,
    interval,
    rangeStart,
    rangeEnd
  );

  res.send({ date, interval, slots });
});

const getHeadCountOverviewByBlock = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const windowMinutes = 15;
  const now = new Date();
  const rangeStart = new Date(now.getTime() - windowMinutes * 60 * 1000);

  const filter = {
    orgId,
    archive: false,
    startTime: { $gte: rangeStart, $lte: now },
  };

  const blocks = await dashboardService.getHeadCountOverviewByBlock(filter);

  res.send({ generatedAt: now, windowMinutes, blocks });
});

const getCameraTamperingWeekWise = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const now = new Date();
  const startDate = new Date(now);
  startDate.setDate(now.getDate() - 7);
  startDate.setHours(0, 0, 0, 0);
  const endDate = new Date(now);
  endDate.setDate(now.getDate() - 1);
  endDate.setHours(23, 59, 59, 999);
  const filter = {
    orgId,
    occurredAt: {
      $gte: startDate,
      $lte: endDate,
    },
  };
  const categories = await dashboardService.getAllCategoriesId({
    name: {
      $in: ["OBSTRUCTION", "DISCONNECTION"],
    },
    archive: false,
  });
  filter.category = { $in: categories };
  const data = await dashboardService.getCameraTamperingWeekWise(filter);
  res.send(data);
});

const getCameraTamperingCategoryWise = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const now = new Date();
  const startDate = new Date(now);
  startDate.setDate(now.getDate() - 7);
  startDate.setHours(0, 0, 0, 0);
  const endDate = new Date(now);
  endDate.setDate(now.getDate() - 1);
  endDate.setHours(23, 59, 59, 999);
  const filter = {
    orgId,
    occurredAt: {
      $gte: startDate,
      $lte: endDate,
    },
  };
  const categories = await dashboardService.getAllCategoriesId({
    name: {
      $in: ["OBSTRUCTION", "DISCONNECTION"],
    },
    archive: false,
  });
  filter.category = { $in: categories };
  const data = await dashboardService.getCameraTamperingCategoryWise(filter);
  const allCat = await dashboardService.getAllCategories({
    name: {
      $in: ["OBSTRUCTION", "DISCONNECTION"],
    },
    archive: false,
  });
  const catMaps = new Map(allCat.map((c) => [c._id, c.name]));
  for (const item of data) {
    item.category = catMaps.get(item.category);
  }
  res.send(data);
});

const getDashboardStats = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const now = new Date();
  // Start of today (00:00:00)
  const startDate = new Date(now);
  startDate.setHours(0, 0, 0, 0);

  // End of today (23:59:59.999)
  const endDate = new Date(now);
  endDate.setHours(23, 59, 59, 999);
  const allCategories = await dashboardService.getAllCategories({
    orgId,
    archive: false,
  });
  const catMaps = new Map(allCategories.map((c) => [c._id, c.name]));
  const unauthCat = await dashboardService.getAllCategoriesId({
    name: {
      $in: ["UNAUTHORIZED_ACCESS", "BLACKLISTED_USER", "CAMERA_SPECIFIC"],
    },
    archive: false,
  });
  const unauthfilter = {
    orgId,
    category: {
      $in: unauthCat,
    },
  };
  const unauthData = await dashboardService.getUnAuthStats(
    unauthfilter,
    startDate,
    endDate
  );
  const headCountData = await dashboardService.getHeadCountStats(
    { orgId, archive: false },
    startDate,
    endDate
  );
  const cameraTampering = await dashboardService.getAllCategoriesId({
    name: {
      $in: ["OBSTRUCTION", "DISCONNECTION"],
    },
    archive: false,
  });
  const cameraTameringData = await dashboardService.getCameraTamperingStats(
    { orgId, archive: false, category: { $in: cameraTampering } },
    startDate,
    endDate
  );
  let topIssueCategory = await dashboardService.getTopIssueCategory(
    {
      orgId,
      archive: false,
    },
    startDate,
    endDate
  );
  if (topIssueCategory?.total?.length > 0) {
    topIssueCategory.total[0].category =
      catMaps.get(topIssueCategory.total[0].category) ||
      topIssueCategory.total[0].category;
  }

  if (topIssueCategory?.today?.length > 0) {
    topIssueCategory.today[0].category =
      catMaps.get(topIssueCategory.today[0].category) ||
      topIssueCategory.today[0].category;
  }

  const mttrData = await dashboardService.getMTTRStats(
    {
      orgId,
      archive: false,
    },
    startDate,
    endDate
  );
  const data = {
    unauthData,
    headCountData,
    cameraTameringData,
    topIssueCategory,
    mttrData,
  };
  res.send(data);
});

module.exports = {
  getOverview,
  getCameraStats,
  getIncidentStats,
  getDepartmentWiseAttendanceStats,
  getDepartmentWiseAverageProductivity,
  getUserWiseStats,
  getDepartmentWiseStats,
  getOvertimeHoursByUsers,
  getOvertimeHoursByDepartment,
  getLastWeekTrend,
  getTopCameraTrend,
  getTopLocationTrend,
  getCategoryWiseStats,
  getHeadCount,
  getWeekWiseHeadCount,
  getLastWeekTopHeadCount,
  getMonthWiseHeadCount,
  getAggregatedHeadCount,
  getHeadCountOverviewByBlock,
  getCameraTamperingWeekWise,
  getCameraTamperingCategoryWise,
  getDashboardStats,
};
