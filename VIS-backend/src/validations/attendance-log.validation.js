const Joi = require("joi");

const create = {
  body: Joi.object().keys({
    orgId: Joi.string().required(),
    userId: Joi.string().required(),
    logTime: Joi.date().required(),
    logType: Joi.string().valid("ENTRY", "EXIT").required(),
    cameraId: Joi.string().required(),
    location: Joi.string().required(),
    evidenceImage: Joi.string(),
  }),
};

const query = {
  query: Joi.object().keys({
    userId: Joi.string(),
    cameraId: Joi.string(),
    branch: Joi.string().trim(),
    startDate: Joi.date(),
    endDate: Joi.date(),
    page: Joi.number(),
    limit: Joi.number(),
    sortBy: Joi.string(),
  }),
};

module.exports = {
  create,
  query,
};
