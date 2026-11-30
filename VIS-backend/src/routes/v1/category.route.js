const express = require("express");
const auth = require("../../middlewares/auth");
const validate = require("../../middlewares/validate");
const v = require("../../validations/category.validation");
const c = require("../../controllers/category.controller");
const { moduleNames, permissions } = require("../../utils/role-enums");

const router = express.Router();

router
  .route("/")
  .post(auth(), validate(v.createCategory), c.createCategory)
  .get(auth(), validate(v.getCategories), c.getCategories);

router.get("/cat-info", c.getCatInfo);

router
  .route("/:id")
  .put(auth(), validate(v.updateCategory), c.updateCategory)
  .get(auth(), validate(v.getCategoryById), c.getCategoryById)
  .delete(auth(), validate(v.deleteCategory), c.deleteCategory);

module.exports = router;
