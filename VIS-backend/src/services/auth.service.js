const httpStatus = require("http-status");
const User = require("../models/user.model");
const tokenService = require("./token.service");
const userService = require("./user.service");
const { verifyToken } = require("../utils/jwt");
const ApiError = require("../utils/ApiError");
const { tokenTypes } = require("../config/tokens");

const loginUserWithEmailAndPassword = async (email, password) => {
  const user = await User.findOne({ email }).populate("roleId");
  if (!user || !(await user.isPasswordMatch(password))) {
    throw new ApiError(httpStatus.UNAUTHORIZED, "Incorrect email or password");
  }
  await User.findOneAndUpdate(
    {
      _id: user._id,
    },
    {
      $set: {
        lastLogin: new Date(),
      },
    }
  );
  return user;
};

const refreshAuth = async (refreshToken) => {
  try {
    const refreshTokenDoc = await tokenService.verifyToken(
      refreshToken,
      tokenTypes.REFRESH
    );
    const user = await userService.getUserById(refreshTokenDoc.user);
    if (!user) {
      throw new Error();
    }
    await tokenService.deleteToken({
      token: refreshToken,
    });
    return tokenService.generateAuthTokens(user);
  } catch (error) {
    throw new ApiError(httpStatus.UNAUTHORIZED, "Please authenticate");
  }
};

module.exports = {
  loginUserWithEmailAndPassword,
  refreshAuth,
};
