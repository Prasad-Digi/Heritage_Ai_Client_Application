const express = require("express");
const auth = require("../../middlewares/auth");
const validate = require("../../middlewares/validate");
const v = require("../../validations/aiModel.validation");
const controller = require("../../controllers/aiModel.controller");

const router = express.Router();

router
  .route("/")
  .post(auth("manageModels"), validate(v.createModel), controller.create)
  .get(auth("viewDashboard"), validate(v.getModels), controller.list);

router
  .route("/:id")
  .get(auth("viewDashboard"), validate(v.getModel), controller.get)
  .put(auth("manageModels"), validate(v.updateModel), controller.update)
  .delete(auth("manageModels"), validate(v.deleteModel), controller.remove);

module.exports = router;
