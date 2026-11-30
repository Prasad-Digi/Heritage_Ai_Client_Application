const mongoose = require("mongoose");
const { v4 } = require("uuid");
const { toJSON, paginate } = require("./plugins");

const unAuthorizedAccessCategorySchema = mongoose.Schema(
  {
    _id: {
      type: String,
      default: v4,
    },
    orgId: {
      type: String,
      ref: "Organisation",
      required: true,
    },
    name: {
      type: String,
      required: true,
    },
    archive: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

unAuthorizedAccessCategorySchema.plugin(toJSON);
unAuthorizedAccessCategorySchema.plugin(paginate);

unAuthorizedAccessCategorySchema.index({ orgId: 1, name: 1 }, { unique: true });

const UnAuthorizedAccessCategory = mongoose.model(
  "unauthorized-access-category",
  unAuthorizedAccessCategorySchema
);

module.exports = UnAuthorizedAccessCategory;
