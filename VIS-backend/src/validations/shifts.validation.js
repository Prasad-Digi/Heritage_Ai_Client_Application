const Joi = require("joi");

const timeRegex = /^([0-1]\d|2[0-3]):([0-5]\d)$/;

const createShift = {
  body: Joi.object().keys({
    name: Joi.string().trim().required(),
    startTime: Joi.string().pattern(timeRegex).required().messages({
      "string.pattern.base": "startTime must be in HH:mm format",
    }),
    endTime: Joi.string().pattern(timeRegex).required().messages({
      "string.pattern.base": "endTime must be in HH:mm format",
    }),
    delayTimeInMinutes: Joi.number().integer().min(0),
  }),
};

const queryShifts = {
  query: Joi.object().keys({
    _id: Joi.string(),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(10),
    sortBy: Joi.string().optional(),
  }),
  body: Joi.object().keys({
    department: Joi.array().items(Joi.string()),
  }),
};

const getShiftById = {
  params: Joi.object().keys({
    id: Joi.string().required(),
  }),
};

const updateShift = {
  params: Joi.object().keys({
    id: Joi.string().required(),
  }),
  body: Joi.object()
    .keys({
      name: Joi.string().trim(),
      startTime: Joi.string().pattern(timeRegex).messages({
        "string.pattern.base": "startTime must be in HH:mm format",
      }),
      endTime: Joi.string().pattern(timeRegex).messages({
        "string.pattern.base": "endTime must be in HH:mm format",
      }),
      users: Joi.array().items(Joi.string()),
      delayTimeInMinutes: Joi.number().integer().min(0),
    })
    .min(1),
};

module.exports = {
  createShift,
  queryShifts,
  getShiftById,
  updateShift,
};
