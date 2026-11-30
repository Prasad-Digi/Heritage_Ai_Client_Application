// services/aiModel.service.js
const AIModel = require("../models/aiModel.model");

/**
 * Create a new AI model
 * @param {Object} data - Model payload (e.g., { orgId, name, onnx, input_size, conf, iou, labels, target_fps })
 * @returns {Promise<Object>}
 */
const createModel = async (data) => {
  const model = await AIModel.create(data);
  return model;
};

/**
 * Query AI models with filters + pagination
 * @param {Object} filter - Mongo filter (e.g., { orgId, name: /fire/i })
 * @param {Object} options - paginate options { page, limit, sortBy, populate, ... }
 * @returns {Promise<Object>} - { results, page, limit, totalPages, totalResults }
 */
const queryModels = (filter, options) => AIModel.paginate(filter, options);

const listModels = (filter) => AIModel.paginate(filter);

/**
 * Get model by ID
 * @param {string} id - Model _id
 * @returns {Promise<Object|null>}
 */
const getById = (id) => AIModel.findById(id);

/**
 * Get model by name (optionally org-scoped)
 * @param {string} name
 * @param {string} [orgId]
 * @returns {Promise<Object|null>}
 */
const getByName = (name, orgId) =>
  AIModel.findOne(orgId ? { name, orgId } : { name });

/**
 * Update model by ID (org-scoped like your Incident service)
 * @param {string} id
 * @param {Object} body - Partial model payload (must include orgId for scoping)
 * @returns {Promise<Object|null>}
 */
const updateById = async (id, body) => {
  const doc = await AIModel.findOne({ _id: id, orgId: body.orgId });
  if (!doc) return null;
  Object.assign(doc, body);
  return doc.save();
};

/**
 * Remove model by ID (org-scoped)
 * @param {string} id
 * @param {string} orgId
 * @returns {Promise<void>}
 */
const removeById = async (id, orgId) => {
  await AIModel.findOneAndDelete({ _id: id, orgId });
};

module.exports = {
  createModel,
  queryModels,
  getById,
  getByName,
  updateById,
  removeById,
  listModels,
};
