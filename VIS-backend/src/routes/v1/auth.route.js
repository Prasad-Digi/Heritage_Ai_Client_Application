const express = require("express");
const validate = require("../../middlewares/validate");
const controller = require("../../controllers/auth.controller");
const v = require("../../validations/auth.validation");

const router = express.Router();

router.post("/new-org", validate(v.createOrganisation), controller.createOrganisation);

router.post("/register", controller.registerHandler);
router.post("/login", controller.loginHandler);
router.post("/refresh-tokens", controller.refreshTokens);

module.exports = router;
