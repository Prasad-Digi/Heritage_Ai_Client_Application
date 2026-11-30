const mongoose = require("mongoose");
const { v4 } = require("uuid");
const toJSON = require("./plugins/toJSON");
const paginate = require("./plugins/paginate");

const permissions = ["NULL", "READ", "WRITE", "ADMIN"];

const RoleSchema = new mongoose.Schema(
  {
    _id: { type: String, default: v4 },
    orgId: { type: String, required: true, index: true },
    name: { type: String, required: true, index: true },
    userCount: { type: Number, default: 0 },
    permissions: {
      type: {
        _id: false,
        users: {
          type: String,
          enum: permissions,
          default: "NULL",
        },
        cameras: {
          type: String,
          enum: permissions,
          default: "NULL",
        },
        incidents: {
          type: String,
          enum: permissions,
          default: "NULL",
        },
        compliance: {
          type: String,
          enum: permissions,
          default: "NULL",
        },
        dashboard: {
          type: String,
          enum: permissions,
          default: "NULL",
        },
        roles: {
          type: String,
          enum: permissions,
          default: "NULL",
        },
        logs: {
          type: String,
          enum: permissions,
          default: "NULL",
        },
        monitoring: {
          type: String,
          enum: permissions,
          default: "NULL",
        },
        attendance: {
          type: String,
          enum: permissions,
          default: "NULL",
        },
        reports: {
          type: String,
          enum: permissions,
          default: "NULL",
        },
        systemHealth: {
          type: String,
          enum: permissions,
          default: "NULL",
        },
        settings: {
          type: String,
          enum: permissions,
          default: "NULL",
        },
        exportData: {
          type: String,
          enum: permissions,
          default: "NULL",
        },
        department: {
          type: String,
          enum: permissions,
          default: "NULL",
        },
        shifts: {
          type: String,
          enum: permissions,
          default: "NULL",
        },
      },
    },
  },
  { timestamps: true, _id: false }
);
RoleSchema.plugin(toJSON);
RoleSchema.plugin(paginate);

module.exports = mongoose.model("Role", RoleSchema);
