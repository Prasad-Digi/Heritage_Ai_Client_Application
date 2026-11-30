const express = require("express");
const auth = require("../../middlewares/auth");
const validate = require("../../middlewares/validate");
const v = require("../../validations/stage-config.validation");
const controller = require("../../controllers/stage-config.controller");
const { moduleNames, permissions } = require("../../utils/role-enums");

const router = express.Router();

router
  .route("/")
  .post(
    auth(moduleNames.Incidents, permissions.Admin),
    validate(v.createStageConfig),
    controller.createStageConfig
  )
  .get(
    auth(moduleNames.Incidents, permissions.Read),
    validate(v.getStageConfig),
    controller.getStageConfig
  );

router
  .route("/:id")
  .get(
    auth(moduleNames.Incidents, permissions.Read),
    validate(v.getStageConfig),
    controller.getStageConfig
  )
  .put(
    auth(moduleNames.Incidents, permissions.Admin),
    validate(v.updateStageConfig),
    controller.updateStageConfig
  );

module.exports = router;
