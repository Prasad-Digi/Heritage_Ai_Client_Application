const Joi = require("joi");

const levelSchema = Joi.object({
  timeInMinutes: Joi.number().required(),
  level: Joi.number().required(),
  escalateTo: Joi.string(),
});

const createCategory = {
  body: Joi.object({
    name: Joi.string()
      .required()
      .valid(
        "SMOKE",
        "FIRE",
        "UNAUTHORIZED_ACCESS",
        "BLACKLISTED_USER",
        "CAMERA_SPECIFIC",
        "CAMERA_TAMPERING",
        "OBSTRUCTION",
        "DISCONNECTION",
        "OTHER"
      ),
    department: Joi.string().required(),
    description: Joi.string(),
    escalationMatrix: Joi.array().items(levelSchema),
    stageOne: Joi.string().required(),
    stageTwo: Joi.string().required(),
    stageThree: Joi.string().required(),
    stageFour: Joi.string().required(),
  }),
};

const getCategories = {
  query: Joi.object({
    orgId: Joi.string(),
    name: Joi.string(),
    search: Joi.string(),
    page: Joi.number(),
    limit: Joi.number(),
    sortBy: Joi.string(),
  }),
};

const getCategoryById = {
  params: Joi.object({
    id: Joi.string().required(),
  }),
};

const updateCategory = {
  params: Joi.object({
    id: Joi.string().required(),
  }),
  body: Joi.object({
    name: Joi.string().valid(
      "SMOKE",
      "FIRE",
      "UNAUTHORIZED_ACCESS",
      "BLACKLISTED_USER",
      "CAMERA_SPECIFIC",
      "CAMERA_TAMPERING",
      "OBSTRUCTION",
      "DISCONNECTION",
      "OTHER"
    ),
    department: Joi.string(),
    description: Joi.string(),
    parent: Joi.string().allow(null),
    escalationMatrix: Joi.array().items(levelSchema),
    stageOne: Joi.string(),
    stageTwo: Joi.string(),
    stageThree: Joi.string(),
    stageFour: Joi.string(),
  }),
};

const deleteCategory = {
  params: Joi.object({
    id: Joi.string().required(),
  }),
};

module.exports = {
  createCategory,
  getCategories,
  getCategoryById,
  updateCategory,
  deleteCategory,
};
