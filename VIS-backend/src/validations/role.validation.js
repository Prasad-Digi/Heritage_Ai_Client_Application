const Joi = require("joi");

const createRole = {
  body: Joi.object().keys({
    name: Joi.string().required(),
    permissions: Joi.object().optional(),
  }),
};

const listRoles = {
  query: Joi.object().keys({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(10),
    sortBy: Joi.string().optional(),
    search: Joi.string().allow("").optional(),
  }),
};

const updateRole = {
  params: Joi.object().keys({ id: Joi.string().required() }),
  body: Joi.object()
    .keys({
      name: Joi.string(),
      permissions: Joi.object().optional(),
    })
    .min(1),
};

module.exports = { createRole, listRoles, updateRole };
