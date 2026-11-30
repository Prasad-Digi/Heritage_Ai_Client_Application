const Joi = require("joi");

const createDepartment = {
  body: Joi.object().keys({
    name: Joi.string().trim().required(),
    hod: Joi.string(),
    description: Joi.string(),
  }),
};

const updateDepartment = {
  body: Joi.object().keys({
    name: Joi.string().trim(),
    hod: Joi.string(),
    description: Joi.string().trim(),
  }),
};

const queryDepartment = {
  query: Joi.object().keys({
    search: Joi.string(),
    sortBy: Joi.string(),
    limit: Joi.number().integer(),
    page: Joi.number().integer(),
  }),
};

const getDepartmentById = {
  params: Joi.object().keys({
    id: Joi.string().required(),
  }),
};

const downloadAllUsers = {
  body: Joi.object().keys({
    department: Joi.array().items(Joi.string()),
  }),
};

module.exports = {
  createDepartment,
  updateDepartment,
  queryDepartment,
  getDepartmentById,
  downloadAllUsers,
};
