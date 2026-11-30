const httpStatus = require("http-status");
const ApiError = require("../utils/ApiError");
const { verifyToken } = require("../utils/jwt");
const User = require("../models/user.model");
const Role = require("../models/role.model");

const permissionHierarchy = {
  read: 1,
  write: 2,
  admin: 3,
};

const auth = (moduleName, permission) => async (req, res, next) => {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token)
      throw new ApiError(httpStatus.UNAUTHORIZED, "Authentication required");

    const payload = verifyToken(token);
    const user = await User.findById(payload.sub);
    if (!user) throw new ApiError(httpStatus.UNAUTHORIZED, "Invalid user");
    req.user = user;

    if (moduleName && permission) {
      let requiredPermission = permission.toUpperCase();
      const role = user.roleId ? await Role.findById(user.roleId) : null;
      if (!role || !role.permissions || !role.permissions[moduleName]) {
        throw new ApiError(httpStatus.FORBIDDEN, "Insufficient permissions");
      }

      const userPermission = role.permissions[moduleName];
      if (
        permissionHierarchy[userPermission] <
        permissionHierarchy[requiredPermission]
      ) {
        throw new ApiError(httpStatus.FORBIDDEN, "Insufficient permissions");
      }
    }

    next();
  } catch (e) {
    next(
      new ApiError(
        e.statusCode || httpStatus.UNAUTHORIZED,
        e.message || "Unauthorized"
      )
    );
  }
};

module.exports = auth;
