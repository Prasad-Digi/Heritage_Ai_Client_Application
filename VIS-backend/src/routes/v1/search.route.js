const express = require("express");
const auth = require("../../middlewares/auth");
const controller = require("../../controllers/search.controller");

const router = express.Router();
router.get("/", auth("viewDashboard"), controller.search);
module.exports = router;
