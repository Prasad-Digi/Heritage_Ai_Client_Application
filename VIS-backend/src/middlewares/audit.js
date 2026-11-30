const AuditLog = require("../models/auditLog.model");

const audit = async (req, res, next) => {
  const isMutation = ["POST", "PUT", "PATCH", "DELETE"].includes(req.method);
  if (!isMutation) return next();

  const userId = req.user ? req.user._id : 0;
  const orgId = (req.user && req.user.orgId) || Number(req.headers["x-org-id"]) || req.body.orgId || req.query.orgId || 0;

  res.on("finish", async () => {
    try {
      await AuditLog.create({
        orgId,
        userId,
        action: `${req.method} ${req.originalUrl}`,
        statusCode: res.statusCode,
        ip: req.ip,
        userAgent: req.headers["user-agent"] || ""
      });
    } catch (_e) {}
  });

  next();
};

module.exports = audit;
