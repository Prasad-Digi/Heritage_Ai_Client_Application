const mongoose = require("mongoose");
const { v4 } = require("uuid");
const toJSON = require("./plugins/toJSON");
const paginate = require("./plugins/paginate");

const DepartmentSchema = new mongoose.Schema(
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
    },
    hod: {
      type: String,
      ref: "User",
    },
    description: {
      type: String,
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

DepartmentSchema.plugin(toJSON);
DepartmentSchema.plugin(paginate);

const Department = mongoose.model("Department", DepartmentSchema);
module.exports = Department;
