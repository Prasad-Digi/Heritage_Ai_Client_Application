const { DailyAttendanceReport } = require("../models");

const createDailyAttendanceReport = async (body) => {
  const doc = await DailyAttendanceReport.create(body);
  return doc;
};

module.exports = {
  createDailyAttendanceReport,
};
