const mongoose = require("mongoose");
const { v4 } = require("uuid");
const toJSON = require("./plugins/toJSON");
const paginate = require("./plugins/paginate");

const levelSchema = mongoose.Schema(
  {
    timeInMinutes: {
      type: Number,
      required: true,
    },
    level: {
      type: Number,
      required: true,
    },
    escalateTo: {
      type: String,
      ref: "User",
    },
  },
  { _id: false }
);

const CategorySchema = new mongoose.Schema(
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
    department: {
      type: String,
      ref: "Department",
      required: true,
    },
    name: {
      type: String,
      enum: [
        "SMOKE",
        "FIRE",
        "UNAUTHORIZED_ACCESS",
        "BLACKLISTED_USER",
        "CAMERA_SPECIFIC",
        "CAMERA_TAMPERING",
        "OBSTRUCTION",
        "DISCONNECTION",
        "OTHER",
      ],
      required: true,
    },
    description: {
      type: String,
    },
    escalationMatrix: {
      type: [levelSchema],
    },
    stageOne: {
      type: String,
      ref: "User",
      required: true,
    },
    stageTwo: {
      type: String,
      ref: "User",
      required: true,
    },
    stageThree: {
      type: String,
      ref: "User",
      required: true,
    },
    stageFour: {
      type: String,
      ref: "User",
      required: true,
    },
    parent: {
      type: String,
      default: null,
      ref: "Category",
    },
    archive: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    _id: false,
  }
);
CategorySchema.plugin(toJSON);
CategorySchema.plugin(paginate);
CategorySchema.index({ orgId: 1, name: 1 }, { unique: true });

const Category = mongoose.model("Category", CategorySchema);
module.exports = Category;
