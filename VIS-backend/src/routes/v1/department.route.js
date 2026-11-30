const express = require("express");
const auth = require("../../middlewares/auth");
const validate = require("../../middlewares/validate");
const v = require("../../validations/department.validation");
const c = require("../../controllers/department.controller");
const { moduleNames, permissions } = require("../../utils/role-enums");

const router = express.Router();

router
  .route("/")
  .post(
    auth(moduleNames.Settings, permissions.Admin),
    validate(v.createDepartment),
    c.createDepartment
  )
  .get(
    auth(moduleNames.Settings, permissions.Read),
    validate(v.queryDepartment),
    c.queryDepartment
  );

router
  .route("/download-users")
  .post(
    auth(moduleNames.Settings, permissions.Read),
    validate(v.downloadAllUsers),
    c.downloadAllUsers
  );

router
  .route("/:id")
  .get(
    auth(moduleNames.Settings, permissions.Read),
    validate(v.getDepartmentById),
    c.getDepartmentById
  )
  .put(
    auth(moduleNames.Settings, permissions.Admin),
    validate(v.updateDepartment),
    c.updateDepartment
  );

module.exports = router;
