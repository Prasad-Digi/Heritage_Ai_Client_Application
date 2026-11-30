const Joi = require("joi");

const createBranch = {
  body: Joi.object().keys({
    name: Joi.string().trim().required(),
    description: Joi.string().trim().allow(""),
  }),
};

const updateBranch = {
  params: Joi.object().keys({
    id: Joi.string().required(),
  }),
  body: Joi.object().keys({
    name: Joi.string().trim(),
    description: Joi.string().trim().allow(""),
  }),
};

const queryBranches = {
  query: Joi.object().keys({
    search: Joi.string().allow(""),
    sortBy: Joi.string(),
    limit: Joi.number().integer(),
    page: Joi.number().integer(),
  }),
};

const getBranchById = {
  params: Joi.object().keys({
    id: Joi.string().required(),
  }),
};

const deleteBranch = {
  params: Joi.object().keys({
    id: Joi.string().required(),
  }),
};

module.exports = {
  createBranch,
  updateBranch,
  queryBranches,
  getBranchById,
  deleteBranch,
};
