const Camera = require("../models/camera.model");

const createCamera = (data) => Camera.create(data);
const queryCameras = (filter, options) => Camera.paginate(filter, options);
const getById = (id) => Camera.findById(id);
const updateById = async (id, body) => {
  const doc = await Camera.findOne({ _id: id, orgId: body.orgId });
  if (!doc) return null;
  Object.assign(doc, body);
  return doc.save();
};
const removeById = async (id, orgId) => {
  await Camera.findOneAndDelete({ _id: id, orgId: orgId });
  return;
};

const aggregateStats = async (orgId) => {
  const pipeline = [
    { $match: { orgId } },
    {
      $group: {
        _id: "$status",
        count: { $sum: 1 },
        avgUptime: { $avg: "$uptimePercent" },
      },
    },
  ];
  const rows = await Camera.aggregate(pipeline);
  const summary = {
    online: 0,
    offline: 0,
    maintenance: 0,
    avgUptime: 0,
    total: 0,
  };
  let totalUptime = 0;
  rows.forEach((r) => {
    summary[r._id] = r.count;
    summary.total += r.count;
    totalUptime += r.avgUptime * r.count;
  });
  summary.avgUptime = summary.total ? totalUptime / summary.total : 0;
  return summary;
};

const getAllCameras = async (filter) => {
  return await Camera.find(filter).lean();
};

module.exports = {
  createCamera,
  queryCameras,
  getById,
  updateById,
  removeById,
  aggregateStats,
  getAllCameras,
};
