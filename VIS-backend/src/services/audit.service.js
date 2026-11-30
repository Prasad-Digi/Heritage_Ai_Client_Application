const AuditLog = require("../models/auditLog.model");
const listAuditLogs = (filter, options) => AuditLog.paginate(filter, options);
module.exports = { listAuditLogs };
