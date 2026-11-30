const express = require("express");
const auth = require("../../middlewares/auth");
const validate = require("../../middlewares/validate");
const v = require("../../validations/attendance-log.validation");
const c = require("../../controllers/attendance-log.controller");

const router = express.Router();

router
  .route("/")
  .post(validate(v.create), c.create)
  .get(auth(), validate(v.query), c.query);

module.exports = router;
