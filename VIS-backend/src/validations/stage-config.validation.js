const Joi = require("joi");

const stageSchema = Joi.object({
  name: Joi.string().trim().required(),
  displayName: Joi.string().trim().required(),
  stageNumber: Joi.number().integer().min(1).required(),
  approverRole: Joi.string().required(),
  approverId: Joi.string().required(),
  description: Joi.string(),
});

const createStageConfig = {
  body: Joi.object().keys({
    stages: Joi.array().items(stageSchema).min(1).required(),
  }),
};

const updateStageConfig = {
  params: Joi.object().keys({
    id: Joi.string().required(),
  }),
  body: Joi.object().keys({
    stages: Joi.array().items(stageSchema).min(1).required(),
  }),
};

const getStageConfig = {
  query: Joi.object().keys({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(10),
    sortBy: Joi.string().optional(),
  }),
};

const getStageConfigById = {
  params: Joi.object().keys({
    id: Joi.string().required(),
  }),
};

module.exports = {
  createStageConfig,
  getStageConfig,
  getStageConfigById,
  updateStageConfig,
};
