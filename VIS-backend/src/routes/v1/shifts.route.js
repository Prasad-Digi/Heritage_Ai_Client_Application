const express = require("express");
const auth = require("../../middlewares/auth");
const validate = require("../../middlewares/validate");
const v = require("../../validations/shifts.validation");
const c = require("../../controllers/shifts.controller");
const { moduleNames, permissions } = require("../../utils/role-enums");
const upload = require("../../middlewares/upload-in-server");

const router = express.Router();

router
  .route("/")
  .post(
    auth(moduleNames.Department, permissions.Admin),
    validate(v.createShift),
    c.createShift
  )
  .put(
    auth(moduleNames.Department, permissions.Read),
    validate(v.queryShifts),
    c.queryShifts
  );

router
  .route("/upload-shift-users")
  .post(
    auth(moduleNames.Department, permissions.Read),
    upload.single("upload"),
    c.uploadShiftUsers
  );

router
  .route("/:id")
  .get(
    auth(moduleNames.Department, permissions.Admin),
    validate(v.getShiftById),
    c.getShiftById
  )
  .put(
    auth(moduleNames.Department, permissions.Admin),
    validate(v.updateShift),
    c.updateShift
  );

module.exports = router;
