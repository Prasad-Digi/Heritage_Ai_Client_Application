const express = require("express");
const auth = require("../../middlewares/auth");
const validate = require("../../middlewares/validate");
const v = require("../../validations/camera-set.validation");
const c = require("../../controllers/camera-set.controller");
const { moduleNames, permissions } = require("../../utils/role-enums");

const router = express.Router();

router
  .route("/")
  .post(
    auth(moduleNames.Settings, permissions.Write),
    validate(v.createCameraSet),
    c.createCameraSet
  )
  .get(
    auth(moduleNames.Settings, permissions.Read),
    validate(v.getCameraSets),
    c.getCameraSets
  );

router
  .route("/:id")
  .put(
    auth(moduleNames.Settings, permissions.Write),
    validate(v.updateCameraSet),
    c.updateCameraSet
  )
  .get(
    auth(moduleNames.Settings, permissions.Read),
    validate(v.getCameraSetById),
    c.getCameraSetById
  )
  .delete(
    auth(moduleNames.Settings, permissions.Admin),
    validate(v.deleteCameraSet),
    c.deleteCameraSet
  );

module.exports = router;
