const Joi = require("joi");

const createRule = {
  body: Joi.object().keys({
    rule: Joi.string().required(),
    description: Joi.string().required(),
    type: Joi.string()
      // .valid("PPE", "SAFETY", "ACCESS", "BEHAVIORAL", "OTHERS")
      .default("OTHERS"),
    locations: Joi.array().items(Joi.string().allow("")),
    severity: Joi.string()
      // .valid("LOW", "MEDIUM", "HIGH", "CRITICAL")
      .default("LOW"),
  }),
};

const listRules = {
  query: Joi.object().keys({
    // orgId: Joi.number().integer().required(),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(10),
    sortBy: Joi.string(),
    search: Joi.string().allow(""),
    type: Joi.string(),
  }),
};

const updateRule = {
  params: Joi.object().keys({
    id: Joi.string().required(),
  }),
  body: Joi.object()
    .keys({
      rule: Joi.string(),
      description: Joi.string().allow(""),
      type: Joi.string(),
      // .valid(
      //   "PPE",
      //   "SAFETY",
      //   "ACCESS",
      //   "BEHAVIORAL",
      //   "OTHERS"
      // ),
      locations: Joi.array().items(Joi.string().allow("")),
    })
    .min(1),
};

const createViolation = {
  body: Joi.object().keys({
    ruleId: Joi.string().required(),
    violation: Joi.string().required(),
    type: Joi.string()
      // .valid("PPE", "SAFETY", "ACCESS", "BEHAVIORAL", "OTHERS")
      .default("OTHERS"),
    severity: Joi.string()
      // .valid("LOW", "MEDIUM", "HIGH", "CRITICAL")
      .default("LOW"),
    employee: Joi.string(),
    location: Joi.string().allow(""),
    camera: Joi.string(),
    status: Joi.string()
      // .valid("DETECTED", "REVIEWING", "RESOLVED", "FALSE_POSITIVE")
      .default("DETECTED"),
    timestamp: Joi.date(),
    meta: Joi.object(),
  }),
};

const listViolations = {
  query: Joi.object().keys({
    // orgId: Joi.number().integer().required(),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(10),
    sortBy: Joi.string(),
    startDate: Joi.date(),
    endDate: Joi.date(),
    type: Joi.string(),
    severity: Joi.string(),
    status: Joi.string(),
    employee: Joi.string(),
    location: Joi.string(),
    search: Joi.string().allow(""),
  }),
};

const updateViolation = {
  params: Joi.object().keys({
    id: Joi.string().required(),
  }),
  body: Joi.object()
    .keys({
      ruleId: Joi.string(),
      violation: Joi.string(),
      type: Joi.string(),
      // .valid(
      //   "PPE",
      //   "SAFETY",
      //   "ACCESS",
      //   "BEHAVIORAL",
      //   "OTHERS"
      // ),
      severity: Joi.string(),
      // .valid("LOW", "MEDIUM", "HIGH", "CRITICAL"),
      employee: Joi.string().allow(""),
      location: Joi.string().allow(""),
      camera: Joi.string().allow(""),
      status: Joi.string(),
      // .valid(
      //   "DETECTED",
      //   "REVIEWING",
      //   "RESOLVED",
      //   "FALSE_POSITIVE"
      // ),
      timestamp: Joi.date(),
      meta: Joi.object(),
    })
    .min(1),
};

module.exports = {
  createRule,
  listRules,
  updateRule,
  createViolation,
  listViolations,
  updateViolation,
};
