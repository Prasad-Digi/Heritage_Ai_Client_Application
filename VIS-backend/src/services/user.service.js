const httpStatus = require("http-status");
const User = require("../models/user.model");
const ApiError = require("../utils/ApiError");

const createUser = async (userBody) => {
  const exists = await User.findOne({ email: userBody.email });
  if (exists) throw new ApiError(httpStatus.BAD_REQUEST, "Email already taken");
  return User.create(userBody);
};

const queryUsers = async (filter, options) => User.paginate(filter, options);
const getUserById = async (id) => User.findById(id);

const updateUserById = async (userId, updateBody) => {
  const user = await getUserByFilter({
    _id: userId,
    archive: false,
    orgId: updateBody.orgId,
  });
  if (!user) throw new ApiError(httpStatus.NOT_FOUND, "User not found");
  Object.assign(user, updateBody);
  await user.save();
  return user;
};

const deleteUserById = async (userId, orgId) => {
  const user = await User.findOneAndUpdate(
    { _id: userId, orgId },
    {
      archive: true,
    },
    {
      new: true,
    }
  );
  if (!user) throw new ApiError(httpStatus.NOT_FOUND, "User not found");
  return user;
};

const getUserByFilter = async (filter) => await User.findOne(filter);

const getAllUsers = async (filter) => {
  return await User.find(filter).populate("shiftId department");
};

const modifyForExcel = (users) => {
  const headers = ["Id", "Name", "Email", "Department", "Branch", "Shift"];
  const allDataRows = users.map((user) => ({
    Id: user._id,
    Name: user.name || "",
    Email: user.email || "",
    Department: user?.department?.name || "",
    Branch: user.branch || "",
    Shift: user?.shiftId?.name || "",
  }));

  return { headers, allDataRows };
};

const noOfUsers = async (filter) => {
  return await User.countDocuments(filter);
};

const countShiftUsers = async (filter) => {
  filter.archive = false;
  const pipeline = [
    {
      $match: filter,
    },
    {
      $group: {
        _id: "$shiftId",
        count: { $sum: 1 },
      },
    },
    {
      $project: {
        _id: 0,
        shiftId: "$_id",
        count: 1,
      },
    },
  ];
  return await User.aggregate(pipeline);
};

module.exports = {
  createUser,
  queryUsers,
  getUserById,
  updateUserById,
  deleteUserById,
  getUserByFilter,
  getAllUsers,
  modifyForExcel,
  noOfUsers,
  countShiftUsers,
};
