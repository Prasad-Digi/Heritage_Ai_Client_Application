const express = require("express");
const auth = require("../../middlewares/auth");
const validate = require("../../middlewares/validate");
const v = require("../../validations/compliance.validation");
const controller = require("../../controllers/compliance.controller");

const router = express.Router();

router
  .route("/rules")
  .post(auth("manageCompliance"), validate(v.createRule), controller.createRule)
  .get(auth("manageCompliance"), validate(v.listRules), controller.listRules);

router
  .route("/rules/:id")
  .patch(auth("manageCompliance"), validate(v.updateRule), controller.updateRule)
  .delete(auth("manageCompliance"), controller.removeRule);

router
  .route("/violations")
  .post(auth("manageCompliance"), validate(v.createViolation), controller.createViolation)
  .get(auth("manageCompliance"), validate(v.listViolations), controller.listViolations);

router
  .route("/violations/:id")
  .patch(auth("manageCompliance"), validate(v.updateViolation), controller.updateViolation)
  .delete(auth("manageCompliance"), controller.removeViolation);

module.exports = router;
