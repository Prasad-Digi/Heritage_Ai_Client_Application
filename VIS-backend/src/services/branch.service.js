const httpStatus = require("http-status");
const ApiError = require("../utils/ApiError");
const Camera = require("../models/camera.model");
const Branch = require("../models/branch.model");
const User = require("../models/user.model");

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const exactNameRegex = (name) =>
  new RegExp(`^\\s*${escapeRegex(name.trim())}\\s*$`, "i");

const findBranchByName = (orgId, name, excludeId) => {
  const filter = { orgId, archive: false, name: exactNameRegex(name) };
  if (excludeId) filter._id = { $ne: excludeId };
  return Branch.findOne(filter);
};

const createBranch = async (body) => {
  const existing = await findBranchByName(body.orgId, body.name);
  if (existing) {
    throw new ApiError(httpStatus.BAD_REQUEST, `Branch "${existing.name}" already exists`);
  }
  return Branch.create(body);
};

const queryBranches = (filter, options) => Branch.paginate(filter, options);

const getAllBranches = (orgId) =>
  Branch.find({ orgId, archive: false }).sort("name");

const getBranchById = async (filter) => {
  const doc = await Branch.findOne(filter);
  if (!doc) {
    throw new ApiError(httpStatus.NOT_FOUND, "Branch not found");
  }
  return doc;
};

const updateBranchById = async (filter, updateBody) => {
  const doc = await getBranchById(filter);
  const previousName = doc.name;
  if (updateBody.name) {
    const duplicate = await findBranchByName(doc.orgId, updateBody.name, doc._id);
    if (duplicate) {
      throw new ApiError(httpStatus.BAD_REQUEST, `Branch "${duplicate.name}" already exists`);
    }
  }
  Object.assign(doc, updateBody);
  await doc.save();
  if (updateBody.name && updateBody.name.trim() !== previousName) {
    const renameFilter = { orgId: doc.orgId, branch: exactNameRegex(previousName) };
    await Promise.all([
      Camera.updateMany(renameFilter, { $set: { branch: doc.name } }),
      User.updateMany(renameFilter, { $set: { branch: doc.name } }),
    ]);
  }
  return doc;
};

const deleteBranchById = async (filter) => {
  const doc = await getBranchById(filter);
  const usageFilter = { orgId: doc.orgId, branch: exactNameRegex(doc.name) };
  const [cameraCount, employeeCount] = await Promise.all([
    Camera.countDocuments(usageFilter),
    User.countDocuments({ ...usageFilter, archive: false }),
  ]);
  if (cameraCount > 0 || employeeCount > 0) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `Branch "${doc.name}" is assigned to ${cameraCount} camera(s) and ${employeeCount} employee(s). Reassign them before deleting.`
    );
  }
  doc.archive = true;
  await doc.save();
  return doc;
};

const resolveBranchName = async (orgId, name) => {
  const trimmed = typeof name === "string" ? name.trim() : "";
  const branch = trimmed ? await findBranchByName(orgId, trimmed) : null;
  if (!branch) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `Branch "${trimmed}" does not exist. Create it under Administration > Branch first.`
    );
  }
  return branch.name;
};

const syncBranchesFromCameras = async (orgId) => {
  const cameraBranches = await Camera.distinct("branch", { orgId });
  const existing = await getAllBranches(orgId);
  const known = new Set(existing.map((b) => b.name.trim().toLowerCase()));
  const toCreate = [];
  cameraBranches.forEach((raw) => {
    const name = typeof raw === "string" ? raw.trim() : "";
    const key = name.toLowerCase();
    if (!name || known.has(key)) return;
    known.add(key);
    toCreate.push({ orgId, name });
  });
  if (toCreate.length) await Branch.insertMany(toCreate);
  return { created: toCreate.map((b) => b.name) };
};

const resolveBranchCameraIds = async (orgId, branch) => {
  const trimmed = typeof branch === "string" ? branch.trim() : "";
  if (!trimmed) return null;
  const cameras = await Camera.find(
    { orgId, branch: exactNameRegex(trimmed) },
    { _id: 1 }
  ).lean();
  return cameras.map((cam) => String(cam._id));
};

const applyCameraScope = (filter, field, cameraIds) => {
  if (!cameraIds) return filter;
  const existing = filter[field];
  if (existing && typeof existing === "string") {
    filter[field] = cameraIds.includes(existing) ? existing : { $in: [] };
  } else {
    filter[field] = { $in: cameraIds };
  }
  return filter;
};

const resolveCameraScope = async (orgId, { branch, cameraIds, cameraId } = {}) => {
  let ids = await resolveBranchCameraIds(orgId, branch);
  const requested = [
    ...(Array.isArray(cameraIds) ? cameraIds : cameraIds ? [cameraIds] : []),
    ...(cameraId ? [cameraId] : []),
  ].map(String);
  if (requested.length) {
    ids = ids ? requested.filter((id) => ids.includes(id)) : requested;
  }
  return ids;
};

module.exports = {
  createBranch,
  queryBranches,
  getAllBranches,
  getBranchById,
  updateBranchById,
  deleteBranchById,
  resolveBranchName,
  syncBranchesFromCameras,
  resolveBranchCameraIds,
  resolveCameraScope,
  applyCameraScope,
};
