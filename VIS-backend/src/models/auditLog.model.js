const mongoose = require("mongoose");
const toJSON = require("./plugins/toJSON");
const paginate = require("./plugins/paginate");
const AutoIncrement = require('mongoose-sequence')(mongoose);

const AuditLogSchema = new mongoose.Schema(
  {
    _id: { type: Number },
    orgId: { type: Number, required: true, index: true },
    userId: { type: Number, ref: "User" },
    action: { type: String, required: true },
    statusCode: { type: Number },
    ip: { type: String },
    userAgent: { type: String }
  },
  { timestamps: true, _id: false }
);
AuditLogSchema.plugin(toJSON);
AuditLogSchema.plugin(paginate);
AuditLogSchema.plugin(AutoIncrement, { id: 'audit_log_seq', inc_field: '_id' });
module.exports = mongoose.model("AuditLog", AuditLogSchema);
