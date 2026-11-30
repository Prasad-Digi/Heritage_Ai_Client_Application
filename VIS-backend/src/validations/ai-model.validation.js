const Joi = require("joi");

/**
 * Common helpers
 */
const twoNumberArray = Joi.array()
  .items(Joi.number().integer().min(1))
  .length(2); // [width, height]

/**
 * POST /v1/ai-models
 */
const createModel = {
  body: Joi.object().keys({
    name: Joi.string().trim().required(),
    onnx: Joi.string().trim().required(), // path or URI
    input_size: twoNumberArray.required(),
    conf: Joi.number().min(0).max(1).default(0.4),
    iou: Joi.number().min(0).max(1).default(0.45),
    labels: Joi.array().items(Joi.string().trim()).min(1).required(),
    target_fps: Joi.number().integer().min(1).default(8),

    // optional extras (safe to keep for future)
    description: Joi.string().trim().allow(""),
    active: Joi.boolean().default(true),
    version: Joi.string().trim().allow(""),
    meta: Joi.object(),
  }),
};

/**
 * GET /v1/ai-models
 */
const getModels = {
  query: Joi.object().keys({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(10),
    sortBy: Joi.string().optional(),

    // filters
    name: Joi.string().optional(),
    target_fps: Joi.number().integer().min(1).optional(),
    labels: Joi.string().optional(), // comma-separated: "fire,smoke"
    minConf: Joi.number().min(0).max(1).optional(),
    maxConf: Joi.number().min(0).max(1).optional(),
    minIou: Joi.number().min(0).max(1).optional(),
    maxIou: Joi.number().min(0).max(1).optional(),
    search: Joi.string().allow("").optional(),
  }),
};

/**
 * GET /v1/ai-models/:id
 */
const getModel = {
  params: Joi.object().keys({
    id: Joi.string().required(),
  }),
};

/**
 * PUT /v1/ai-models/:id
 */
const updateModel = {
  params: Joi.object().keys({
    id: Joi.string().required(),
  }),
  body: Joi.object()
    .keys({
      name: Joi.string().trim(),
      onnx: Joi.string().trim(),
      input_size: twoNumberArray,
      conf: Joi.number().min(0).max(1),
      iou: Joi.number().min(0).max(1),
      labels: Joi.array().items(Joi.string().trim()).min(1),
      target_fps: Joi.number().integer().min(1),

      description: Joi.string().trim().allow(""),
      active: Joi.boolean(),
      version: Joi.string().trim().allow(""),
      meta: Joi.object(),
    })
    .min(1),
};

/**
 * DELETE /v1/ai-models/:id
 */
const deleteModel = {
  params: Joi.object().keys({
    id: Joi.string().required(),
  }),
};

module.exports = {
  createModel,
  getModels,
  getModel,
  updateModel,
  deleteModel,
};
