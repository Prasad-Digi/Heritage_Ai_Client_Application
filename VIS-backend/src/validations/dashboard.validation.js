const Joi = require("joi");

const cameraIdList = Joi.alternatives()
  .try(Joi.array().items(Joi.string()), Joi.string())
  .custom((value) =>
    (Array.isArray(value) ? value : value.split(","))
      .map((id) => id.trim())
      .filter(Boolean)
  );

const headCountScope = {
  camera: Joi.string(),
  cameraIds: cameraIdList,
  branch: Joi.string().trim(),
};

// const getDepartmentWiseAttendanceStats = {
//   query: Joi.object().keys({
//     startDate: Joi.date().required(),
//     endDate: Joi.date().required(),
//   }),
// };

const getUserWiseStats = {
  query: Joi.object().keys({
    userId: Joi.string(),
    shiftId: Joi.string(),
  }),
};

const getDepartmentWiseStats = {
  query: Joi.object().keys({
    shiftId: Joi.string(),
  }),
};

const getOvertimeHours = {
  query: Joi.object().keys({
    shiftId: Joi.string().required(),
  }),
};

const getHeadCount = {
  query: Joi.object().keys({
    date: Joi.date(),
    camera: Joi.string(),
  }),
};

const getWeekWiseHeadCount = {
  query: Joi.object().keys({ ...headCountScope }),
};

const getLastWeekTopHeadCount = {
  query: Joi.object().keys({ ...headCountScope }),
};

const getMonthWiseHeadCount = {
  query: Joi.object().keys({ ...headCountScope }),
};

const getAggregatedHeadCount = {
  query: Joi.object().keys({
    date: Joi.string()
      .pattern(/^\d{4}-\d{2}-\d{2}$/)
      .required(),
    startTime: Joi.string().pattern(/^([01]\d|2[0-3]):[0-5]\d$/),
    endTime: Joi.string().pattern(/^([01]\d|2[0-3]):[0-5]\d$/),
    interval: Joi.number().valid(15, 30, 60).default(60),
    ...headCountScope,
  }),
};

const getHeadCountOverviewByBlock = {
  query: Joi.object().keys({}),
};

module.exports = {
  //   getDepartmentWiseAttendanceStats,
  getUserWiseStats,
  getDepartmentWiseStats,
  getOvertimeHours,
  getHeadCount,
  getWeekWiseHeadCount,
  getLastWeekTopHeadCount,
  getMonthWiseHeadCount,
  getAggregatedHeadCount,
  getHeadCountOverviewByBlock,
};
