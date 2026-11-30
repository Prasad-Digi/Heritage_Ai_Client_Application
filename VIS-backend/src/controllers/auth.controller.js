const httpStatus = require("http-status");
const catchAsync = require("../utils/catchAsync");
const mongoose = require("mongoose");
const userService = require("../services/user.service");
const authService = require("../services/auth.service");
const tokenService = require("../services/token.service");
const orgService = require("../services/organisation.service");
const roleService = require("../services/role.service");
const departmentService = require("../services/department.service");
const categoryService = require("../services/category.service");
const branchService = require("../services/branch.service");
const { v4 } = require("uuid");

const registerHandler = catchAsync(async (req, res) => {
  if (req.body.branch) {
    req.body.branch = await branchService.resolveBranchName(
      req.body.orgId,
      req.body.branch
    );
  }
  const user = await userService.createUser(req.body);
  const tokens = await tokenService.generateAuthTokens(user);
  res.status(httpStatus.CREATED).send({ user, tokens });
});

const loginHandler = catchAsync(async (req, res) => {
  const user = await authService.loginUserWithEmailAndPassword(
    req.body.email,
    req.body.password
  );
  const tokens = await tokenService.generateAuthTokens(user);
  res.send({ user, tokens });
});

const refreshTokens = catchAsync(async (req, res) => {
  const tokens = await authService.refreshAuth(req.body.refreshToken);
  res.send({ ...tokens });
});

const createOrganisation = catchAsync(async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const { body } = req;

    // 1. Create Organisation
    const apiKey = v4();
    const org = await orgService.createOrganisation(
      { name: body.name, prefix: body.prefix, apiKey },
      { session }
    );

    // 2. Create Admin Role
    const role = await roleService.createRole(
      {
        name: "Admin",
        orgId: org._id,
        permissions: {
          users: "ADMIN",
          cameras: "ADMIN",
          incidents: "ADMIN",
          compliance: "ADMIN",
          dashboard: "ADMIN",
          roles: "ADMIN",
          logs: "ADMIN",
          monitoring: "ADMIN",
          attendance: "ADMIN",
          reports: "ADMIN",
          systemHealth: "ADMIN",
          settings: "ADMIN",
          exportData: "ADMIN",
          department: "ADMIN",
          shifts: "ADMIN",
        },
      },
      { session }
    );

    // 3. Create Department
    const dept = await departmentService.createDepartment(
      {
        orgId: org._id,
        name: "SECURITY",
      },
      { session }
    );

    // 4. Create User
    const user = await userService.createUser(
      {
        orgId: org._id,
        name: body.userName,
        email: body.email,
        password: body.password,
        code: body.code,
        roleId: role._id,
        department: dept._id,
      },
      { session }
    );

    // 5. Create Categories
    const categoryData = [
      {
        orgId: org._id,
        name: "FIRE",
        department: dept._id,
        stageOne: user._id,
        stageTwo: user._id,
        stageThree: user._id,
        stageFour: user._id,
        parent: null,
      },
      {
        orgId: org._id,
        name: "SMOKE",
        department: dept._id,
        stageOne: user._id,
        stageTwo: user._id,
        stageThree: user._id,
        stageFour: user._id,
        parent: null,
      },
      {
        orgId: org._id,
        name: "UNAUTHORIZED_ACCESS",
        department: dept._id,
        stageOne: user._id,
        stageTwo: user._id,
        stageThree: user._id,
        stageFour: user._id,
        parent: null,
      },
      {
        orgId: org._id,
        name: "BLACKLISTED_USER",
        department: dept._id,
        stageOne: user._id,
        stageTwo: user._id,
        stageThree: user._id,
        stageFour: user._id,
        parent: null,
      },
      {
        orgId: org._id,
        name: "CAMERA_SPECIFIC",
        department: dept._id,
        stageOne: user._id,
        stageTwo: user._id,
        stageThree: user._id,
        stageFour: user._id,
        parent: null,
      },
      {
        orgId: org._id,
        name: "CAMERA_TAMPERING",
        department: dept._id,
        stageOne: user._id,
        stageTwo: user._id,
        stageThree: user._id,
        stageFour: user._id,
        parent: null,
      },
      {
        orgId: org._id,
        name: "OBSTRUCTION",
        department: dept._id,
        stageOne: user._id,
        stageTwo: user._id,
        stageThree: user._id,
        stageFour: user._id,
        parent: null,
      },
      {
        orgId: org._id,
        name: "DISCONNECTION",
        department: dept._id,
        stageOne: user._id,
        stageTwo: user._id,
        stageThree: user._id,
        stageFour: user._id,
        parent: null,
      },
      {
        orgId: org._id,
        name: "OTHER",
        department: dept._id,
        stageOne: user._id,
        stageTwo: user._id,
        stageThree: user._id,
        stageFour: user._id,
        parent: null,
      },
    ];

    await categoryService.createCategory(categoryData[0], { session });
    await categoryService.createCategory(categoryData[1], { session });
    await categoryService.createCategory(categoryData[2], { session });
    await categoryService.createCategory(categoryData[3], { session });
    await categoryService.createCategory(categoryData[4], { session });
    await categoryService.createCategory(categoryData[5], { session });
    await categoryService.createCategory(categoryData[6], { session });
    await categoryService.createCategory(categoryData[7], { session });
    await categoryService.createCategory(categoryData[8], { session });

    // ✅ Commit all if successful
    await session.commitTransaction();
    session.endSession();

    res.status(httpStatus.CREATED).send(user);
  } catch (error) {
    // ❌ Rollback all if any step fails
    await session.abortTransaction();
    session.endSession();
    throw error;
  }
});

module.exports = {
  registerHandler,
  loginHandler,
  refreshTokens,
  createOrganisation,
};
