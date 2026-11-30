const Joi = require("joi");

const queryUnauthorizedAccess = {
  query: Joi.object().keys({
    download: Joi.boolean().default(false),
    q: Joi.string().allow(""),
    category: Joi.string(),
    camera: Joi.string(),
    branch: Joi.string().trim(),
    userAssigned: Joi.string(),
    startDate: Joi.date(),
    endDate: Joi.date(),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer(),
    sortBy: Joi.string(),
  }),
};

const assignUserUnauthorizedAccess = {
  params: Joi.object().keys({
    id: Joi.string().required(),
  }),
  body: Joi.object().keys({
    userAssigned: Joi.string().required(),
  }),
};

const closeUnauthorizedAccess = {
  params: Joi.object().keys({
    id: Joi.string().required(),
  }),
  body: Joi.object().keys({
    status: Joi.string().allow("CLOSED").required(),
    closingStatement: Joi.string().allow(""),
  }),
};

const getStats = {
  query: Joi.object().keys({
    branch: Joi.string().trim(),
  }),
};

module.exports = {
  queryUnauthorizedAccess,
  getStats,
  assignUserUnauthorizedAccess,
  closeUnauthorizedAccess,
};
