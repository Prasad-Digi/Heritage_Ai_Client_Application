const mongoose = require("mongoose");
const { v4 } = require("uuid");
const toJSON = require("./plugins/toJSON");
const paginate = require("./plugins/paginate");

const BranchSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: v4,
    },
    orgId: {
      type: String,
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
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

BranchSchema.index({ orgId: 1, name: 1 });

BranchSchema.plugin(toJSON);
BranchSchema.plugin(paginate);

const Branch = mongoose.model("Branch", BranchSchema);
module.exports = Branch;
