const express = require("express");
const auth = require("../../middlewares/auth");
const validate = require("../../middlewares/validate");
const v = require("../../validations/branch.validation");
const c = require("../../controllers/branch.controller");
const { moduleNames, permissions } = require("../../utils/role-enums");

const router = express.Router();

router
  .route("/")
  .post(
    auth(moduleNames.Settings, permissions.Admin),
    validate(v.createBranch),
    c.createBranch
  )
  .get(
    auth(moduleNames.Settings, permissions.Read),
    validate(v.queryBranches),
    c.queryBranches
  );

router.route("/all").get(auth(), c.getAllBranches);

router
  .route("/sync-from-cameras")
  .post(auth(moduleNames.Settings, permissions.Admin), c.syncFromCameras);

router
  .route("/:id")
  .get(
    auth(moduleNames.Settings, permissions.Read),
    validate(v.getBranchById),
    c.getBranchById
  )
  .put(
    auth(moduleNames.Settings, permissions.Admin),
    validate(v.updateBranch),
    c.updateBranch
  )
  .delete(
    auth(moduleNames.Settings, permissions.Admin),
    validate(v.deleteBranch),
    c.deleteBranch
  );

module.exports = router;
