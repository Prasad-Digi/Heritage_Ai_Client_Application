const express = require("express");
const auth = require("../../middlewares/auth");
const validate = require("../../middlewares/validate");
const v = require("../../validations/monitoring.validation");
const controller = require("../../controllers/monitoring.controller");

const router = express.Router();

router;
// .route("/")
// .post(
//   // auth(moduleNames.Cameras, permissions.Write),
//   validate(v.createOrUpdate),
//   controller.createOrUpdate
// )
// .get(validate(v.list), controller.list);

router.route("/").get(controller.getHealthStats);

router
  .route("/heartbeat")
  .post(validate(v.createHeartbeat), controller.createHeartbeat);

router
  .route("/inference")
  .post(validate(v.createInference), controller.createInference);

router.route("/stats").post(validate(v.createStats), controller.createStats);

module.exports = router;
