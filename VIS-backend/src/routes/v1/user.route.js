const express = require("express");
const auth = require("../../middlewares/auth");
const controller = require("../../controllers/user.controller");
const { moduleNames, permissions } = require("../../utils/role-enums");

const router = express.Router();

router
  .route("/")
  .get(auth(moduleNames.Users, permissions.Read), controller.list);

router.route("/search").get(auth(), controller.search);

router
  .route("/:id")
  .get(auth(moduleNames.Users, permissions.Read), controller.get)
  .put(auth(moduleNames.Users, permissions.Write), controller.update)
  .delete(auth(moduleNames.Users, permissions.Write), controller.remove);

module.exports = router;
