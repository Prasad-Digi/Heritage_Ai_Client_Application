const express = require("express");
const auth = require("../../middlewares/auth");
const validate = require("../../middlewares/validate");
const v = require("../../validations/unauthorized-access.validation");
const c = require("../../controllers/unauthorized-access.controller");
const { moduleNames, permissions } = require("../../utils/role-enums");

const router = express.Router();

router
  .route("/")
  .get(
    auth(moduleNames.Settings, permissions.Read),
    validate(v.queryUnauthorizedAccess),
    c.queryUnauthorizedAccess
  );

// router.post("/create-category", auth(), c.createUaCategory);

router.get(
  "/stats",
  auth(moduleNames.Settings, permissions.Read),
  validate(v.getStats),
  c.getUnauthorizedAccessStats
);

// router.put(
//   "/assign-user/:id",
//   auth(moduleNames.Settings, permissions.Admin),
//   validate(v.assignUserUnauthorizedAccess),
//   c.assignUserUnauthorizedAccess
// );

// router.put(
//   "/close/:id",
//   auth(),
//   validate(v.closeUnauthorizedAccess),
//   c.closeUnauthorizedAccess
// );

module.exports = router;
