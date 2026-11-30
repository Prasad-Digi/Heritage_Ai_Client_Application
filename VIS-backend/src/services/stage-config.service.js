const { StageConfig } = require("../models");

const createStageConfig = async (data) => {
  const config = await StageConfig.create(data);
  return config;
};

const getStageConfig = async (filter, options) => {
  const config = await StageConfig.paginate(filter, options);
  return config;
};

const getStageConfigById = async (id) => {
  const config = await StageConfig.findById(id);
  return config;
};

const updateStageConfig = async (filter, data) => {
  const config = await StageConfig.findOneAndUpdate(
    {
      ...filter,
    },
    data,
    { new: true }
  );
  if (!config) return null;
  return config;
};

module.exports = {
  createStageConfig,
  getStageConfig,
  getStageConfigById,
  updateStageConfig,
};
