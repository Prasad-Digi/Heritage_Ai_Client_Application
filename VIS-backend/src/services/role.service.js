const Role = require("../models/role.model");
const User = require("../models/user.model");

const createRole = (data) => Role.create(data);
const listRoles = (filter, options) => Role.paginate(filter, options);
const getRole = (id) => Role.findById(id);
const updateRole = async (id, body) => {
  const doc = await getRole(id);
  if (!doc) return null;
  Object.assign(doc, body);
  return doc.save();
};
const removeRole = (id) => Role.findByIdAndDelete(id);

const updateUserCount = async () => {
  const userCount = await User.aggregate([
    {
      $group: {
        _id: "$roleId",
        count: {
          $sum: 1,
        },
      },
    },
  ]);
  for (const { _id, count } of userCount) {
    await Role.findOneAndUpdate({ _id }, { $set: { userCount: count } });
  }
  return;
};

const getRoleByFilter = async (filter) => {
  const role = await Role.findOne(filter);
  return role;
};

module.exports = {
  createRole,
  listRoles,
  getRole,
  updateRole,
  removeRole,
  updateUserCount,
  getRoleByFilter,
};
