const Joi = require("joi");

const getReport = {
  query: Joi.object().keys({
    date: Joi.date(),
    department: Joi.string(),
    shiftId: Joi.string(),
    user: Joi.string(),
    page: Joi.number(),
    limit: Joi.number(),
    sortBy: Joi.string(),
  }),
};

const downloadAttendanceReport = {
  body: {
    dateRange: Joi.object().keys({
      startDate: Joi.date().required(),
      endDate: Joi.date().required(),
    }),
  },
};

const getDepartmentSummaryReport = {
  query: Joi.object().keys({
    department: Joi.string(),
    shiftId: Joi.string(),
    download: Joi.boolean().default(false),
  }),
  body: {
    dateRange: Joi.object().keys({
      startDate: Joi.date().required(),
      endDate: Joi.date().required(),
    }),
  },
};

const incidentReport = {
  query: Joi.object().keys({
    type: Joi.string().valid("MONTHLY", "WEEKLY"),
  }),
};

const attendanceStats = {
  query: Joi.object().keys({
    department: Joi.string(),
    shiftId: Joi.string(),
    user: Joi.string(),
  }),
};

const cameraSetWiseReport = {
  params: Joi.object().keys({
    id: Joi.string().required(),
  }),
  body: {
    dateRange: Joi.object().keys({
      startDate: Joi.date().required(),
      endDate: Joi.date().required(),
    }),
  },
};

const cameraWiseReport = {
  body: {
    cameraId: Joi.array().items(Joi.string()),
    dateRange: Joi.object().keys({
      startDate: Joi.date().required(),
      endDate: Joi.date().required(),
    }),
  },
};

module.exports = {
  getReport,
  downloadAttendanceReport,
  getDepartmentSummaryReport,
  incidentReport,
  attendanceStats,
  cameraSetWiseReport,
  cameraWiseReport,
};
