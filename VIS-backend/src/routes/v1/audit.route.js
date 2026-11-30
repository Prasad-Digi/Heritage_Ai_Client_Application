const express = require("express");
const auth = require("../../middlewares/auth");
const controller = require("../../controllers/audit.controller");

const router = express.Router();
router.get("/", auth("viewAuditLogs"), controller.list);
module.exports = router;
