const express = require("express");
const auth = require("../../middlewares/auth");
const validate = require("../../middlewares/validate");
const v = require("../../validations/role.validation");
const controller = require("../../controllers/role.controller");
const { moduleNames, permissions } = require("../../utils/role-enums");

const router = express.Router();

router
  .route("/")
  .post(
    auth(moduleNames.Roles, permissions.Write),
    validate(v.createRole),
    controller.create
  )
  .get(
    auth(moduleNames.Roles, permissions.Read),
    validate(v.listRoles),
    controller.list
  );

router
  .route("/:id")
  .get(auth(moduleNames.Roles, permissions.Read), controller.get)
  .put(
    auth(moduleNames.Roles, permissions.Write),
    validate(v.updateRole),
    controller.update
  )
  .delete(auth(moduleNames.Roles, permissions.Admin), controller.remove);

module.exports = router;
