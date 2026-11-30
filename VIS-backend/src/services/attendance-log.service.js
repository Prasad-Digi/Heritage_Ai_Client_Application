const { AttendanceLog } = require("../models");

const create = async (data) => {
  const log = await AttendanceLog.create(data);
  return log;
};

const getAttendance = async (filter) => {
  const logs = await AttendanceLog.find(filter);
  return logs;
};

const query = async (filter, options) => {
  const logs = await AttendanceLog.paginate(filter, options);
  return logs;
};

const getAttendanceLogByFilter = async (filter) => {
  const logs = await AttendanceLog.find(filter);
  return logs;
};

module.exports = {
  create,
  getAttendance,
  query,
  getAttendanceLogByFilter,
};
