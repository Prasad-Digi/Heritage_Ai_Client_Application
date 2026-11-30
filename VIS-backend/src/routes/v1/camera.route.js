const express = require("express");
const auth = require("../../middlewares/auth");
const validate = require("../../middlewares/validate");
const v = require("../../validations/camera.validation");
const controller = require("../../controllers/camera.controller");
const { moduleNames, permissions } = require("../../utils/role-enums");

const router = express.Router();

router
  .route("/")
  .post(
    auth(moduleNames.Cameras, permissions.Write),
    validate(v.createCamera),
    controller.create
  )
  .get(
    auth(moduleNames.Cameras, permissions.Read),
    validate(v.getCameras),
    controller.list
  );

router.get(
  "/stats",
  auth(moduleNames.Cameras, permissions.Read),
  controller.stats
);

router.get(
  "/all-cam",
  auth(),
  // validate(v.getAllCams),
  controller.getAllCams
);

router.get("/cam-info", controller.getCamInfo);

router
  .route("/:id")
  .get(
    auth(moduleNames.Cameras, permissions.Read),
    validate(v.getCamera),
    controller.get
  )
  .put(
    auth(moduleNames.Cameras, permissions.Write),
    validate(v.updateCamera),
    controller.update
  )
  .delete(
    auth(moduleNames.Cameras, permissions.Admin),
    validate(v.deleteCamera),
    controller.remove
  );

module.exports = router;
