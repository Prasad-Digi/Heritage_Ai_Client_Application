const express = require("express");
const auth = require("../../middlewares/auth");
const validate = require("../../middlewares/validate");
const v = require("../../validations/dashboard.validation");
const c = require("../../controllers/dashboard.controller");
const { moduleNames, permissions } = require("../../utils/role-enums");

const router = express.Router();
router.get("/", auth(), c.getOverview);

router.get(
  "/camera",
  auth(moduleNames.Dashboard, permissions.Read),
  c.getCameraStats
);

router.get(
  "/incident",
  auth(moduleNames.Dashboard, permissions.Read),
  c.getIncidentStats
);

// UnAuthorized Access Trends
// Last 7 Day trend.

router.get(
  "/ua/last-week-trend",
  auth(moduleNames.Dashboard, permissions.Read),
  c.getLastWeekTrend
);

// Top 5 camera.

router.get(
  "/ua/top-cameras",
  auth(moduleNames.Dashboard, permissions.Read),
  c.getTopCameraTrend
);

// Top 5 Location.

router.get(
  "/ua/top-locations",
  auth(moduleNames.Dashboard, permissions.Read),
  c.getTopLocationTrend
);

// Category Wise (Pie Chart).

router.get(
  "/ua/category-wise-stats",
  auth(moduleNames.Dashboard, permissions.Read),
  c.getCategoryWiseStats
);

// Hourly Incidents for last 7 days

// 3. Daily Attendance, Late Arrival and Absent Trendline (Last 7 Days).

// 4. Department Wise Attendance (Previous).

// [
//   {
//     department: "Sales",
//     late: 2,
//     present: 1,
//     absent: 0,
//   },
//   {
//     department: "HR",
//     late: 0,
//     present: 1,
//     absent: 1,
//   },
// ];

router.get(
  "/department-wise-attendance",
  auth(moduleNames.Dashboard, permissions.Read),
  // v.getDepartmentWiseAttendanceStats,
  c.getDepartmentWiseAttendanceStats
);

// 5. Average %Productivity Hours By Department.
// [
//   ({
//     department: "Sales",
//     avgProductivity: 59.38,
//   },
//   {
//     department: "HR",
//     avgProductivity: 66.67,
//   }),
// ];

router.get(
  "/department-wise-average-productivity",
  auth(moduleNames.Dashboard, permissions.Read),
  c.getDepartmentWiseAverageProductivity
);

// 6. Shift Filter & User Wise Insights Average (% productivity, checkin and checkout).
// [
//   ({
//     userName: "Viswanath",
//     avgProductivity: 91.67,
//     avgCheckIn: ISODate("2025-10-29T06:29:00.000Z"),
//     avgCheckOut: ISODate("2025-10-29T14:48:00.000Z"),
//   },
//   {
//     userName: "Anita",
//     avgProductivity: 81.25,
//     avgCheckIn: ISODate("2025-10-29T06:15:00.000Z"),
//     avgCheckOut: ISODate("2025-10-29T14:25:00.000Z"),
//   }),
// ];

router.get(
  "/user-wise-stats",
  auth(moduleNames.Dashboard, permissions.Read),
  validate(v.getUserWiseStats),
  c.getUserWiseStats
);

// 7. Shift filter and Department Wise Average (Checkin, Checkout and productivity %).

// [
//   ({
//     department: "Sales",
//     avgProductivity: 91.67,
//     avgCheckIn: ISODate("2025-10-29T06:29:00.000Z"),
//     avgCheckOut: ISODate("2025-10-29T14:48:00.000Z"),
//   },
//   {
//     department: "HR",
//     avgProductivity: 81.25,
//     avgCheckIn: ISODate("2025-10-29T06:15:00.000Z"),
//     avgCheckOut: ISODate("2025-10-29T14:25:00.000Z"),
//   }),
// ];

router.get(
  "/department-wise-stats",
  auth(moduleNames.Dashboard, permissions.Read),
  validate(v.getDepartmentWiseStats),
  c.getDepartmentWiseStats
);

// 8. Overtime Hours Average User wise or department wise
// User Wise
// [
//   {
//     userName: "Viswanath",
//     avgOvertimeHours: 0.88,
//     totalOvertimeHours: 1.75,
//     records: 2,
//   },
//   {
//     userName: "Anita",
//     avgOvertimeHours: 0.17,
//     totalOvertimeHours: 0.17,
//     records: 1,
//   },
// ];

// Department Wise
// [
//   {
//     department: "Sales",
//     avgOvertimeHours: 0.64,
//     totalOvertimeHours: 1.92,
//     records: 3,
//   },
// ];

// router.get(
//   "/overtime-hours-by-users",
//   auth(moduleNames.Dashboard, permissions.Read),
//   // validate(v.getOvertimeHoursByUsers),
//   c.getOvertimeHoursByUsers
// );

router.get(
  "/overtime-hours-by-department",
  auth(moduleNames.Dashboard, permissions.Read),
  // validate(v.getOvertimeHoursByDepartment),
  c.getOvertimeHoursByDepartment
);

//Headcount

router.get(
  "/head-count/day-wise",
  auth(moduleNames.Dashboard, permissions.Read),
  validate(v.getHeadCount),
  c.getHeadCount
);

router.get(
  "/head-count/week-wise",
  auth(moduleNames.Dashboard, permissions.Read),
  validate(v.getWeekWiseHeadCount),
  c.getWeekWiseHeadCount
);

router.get(
  "/head-count/week-wise-top",
  auth(moduleNames.Dashboard, permissions.Read),
  validate(v.getLastWeekTopHeadCount),
  c.getLastWeekTopHeadCount
);

router.get(
  "/head-count/month-wise",
  auth(moduleNames.Dashboard, permissions.Read),
  validate(v.getMonthWiseHeadCount),
  c.getMonthWiseHeadCount
);
router.get(
  "/head-count/aggregated",
  auth(moduleNames.Dashboard, permissions.Read),
  validate(v.getAggregatedHeadCount),
  c.getAggregatedHeadCount
);

router.get(
  "/head-count/overview-by-block",
  auth(moduleNames.Dashboard, permissions.Read),
  validate(v.getHeadCountOverviewByBlock),
  c.getHeadCountOverviewByBlock
);

// Camera Tampering

router.get(
  "/camera-tampering/weekly-trend",
  auth(moduleNames.Dashboard, permissions.Read),
  c.getCameraTamperingWeekWise
);

router.get(
  "/camera-tampering/category-wise",
  auth(moduleNames.Dashboard, permissions.Read),
  c.getCameraTamperingCategoryWise
);

router.get(
  "/dashboard-stats",
  auth(moduleNames.Dashboard, permissions.Read),
  c.getDashboardStats
);

module.exports = router;
