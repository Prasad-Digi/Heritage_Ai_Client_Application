const Joi = require("joi");

// ✅ Create Camera Set
const createCameraSet = {
  body: Joi.object().keys({
    name: Joi.string().trim().required(),
    entry: Joi.array().items(Joi.string()).min(1).required(),
    exit: Joi.array().items(Joi.string()).min(1).required(),
  }),
};

// ✅ Get Camera Sets (List / Pagination)
const getCameraSets = {
  query: Joi.object().keys({
    search: Joi.string(),
    sortBy: Joi.string(),
    limit: Joi.number().integer(),
    page: Joi.number().integer(),
  }),
};

// ✅ Get Camera Set by ID
const getCameraSetById = {
  params: Joi.object().keys({
    id: Joi.string().required(),
  }),
};

// ✅ Update Camera Set
const updateCameraSet = {
  params: Joi.object().keys({
    id: Joi.string().required(),
  }),
  body: Joi.object()
    .keys({
      name: Joi.string().trim(),
      entry: Joi.array().items(Joi.string()).min(1),
      exit: Joi.array().items(Joi.string()).min(1),
    })
    .min(1),
};

// ✅ Delete Camera Set
const deleteCameraSet = {
  params: Joi.object().keys({
    id: Joi.string().required(),
  }),
};

module.exports = {
  createCameraSet,
  getCameraSets,
  getCameraSetById,
  updateCameraSet,
  deleteCameraSet,
};
