const express = require("express");
const auth = require("../../middlewares/auth");
const controller = require("../../controllers/organisation.controller");

const router = express.Router();

router.route("/").get(controller.list).post(controller.createOrganisation);

module.exports = router;
