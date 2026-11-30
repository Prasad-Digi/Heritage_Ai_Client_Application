const Joi = require("joi");

const createIncident = {
  body: Joi.object().keys({
    title: Joi.string().required(),
    type: Joi.string()
      // .valid(
      //   "SECURITY_BREACH",
      //   "SAFETY_VIOLATION",
      //   "COMPLIANCE_ISSUE",
      //   "TECHNICAL_PROBLEM"
      // )
      .required(),
    severity: Joi.string()
      // .valid("LOW", "MEDIUM", "HIGH", "CRITICAL")
      .default("low"),
    status: Joi.string()
      // .valid("open", "acknowledged", "resolved")
      .default("open"),
    location: Joi.string(),
    assignee: Joi.string(),
    description: Joi.string().allow(""),
    relatedCamera: Joi.string(),
    witness: Joi.string(),
    immediateActionTaken: Joi.string().allow(""),
    tags: Joi.array().items(Joi.string()).default([]),
  }),
};

const getIncidents = {
  query: Joi.object().keys({
    cameraId: Joi.string(),
    branch: Joi.string().trim(),
    category: Joi.string(),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(10),
    sortBy: Joi.string(),
    type: Joi.string(),
    severity: Joi.string(),
    status: Joi.string().valid("OPENED", "INVESTIGATING", "RESOLVED", "CLOSED"),
    currentStage: Joi.string().valid(
      "Assignment and Acknowledgement",
      "Investigation and Diagnosis",
      "Resolution and Recovery",
      "Closure and Review",
      "Completed"
    ),
    location: Joi.string(),
    assignee: Joi.string(),
    startDate: Joi.date(),
    endDate: Joi.date(),
    search: Joi.string().allow(""),
  }),
};

const updateIncident = {
  params: Joi.object().keys({ id: Joi.string().required() }),
  body: Joi.object()
    .keys({
      title: Joi.string(),
      type: Joi.string(),
      severity: Joi.string(),
      status: Joi.string(),
      location: Joi.string(),
      relatedCamera: Joi.string(),
      assignee: Joi.string(),
      evidenceVideos: Joi.array().items(Joi.string().uri()),
      description: Joi.string().allow(""),
      occurredAt: Joi.date(),
      immediateActionTaken: Joi.string(),
    })
    .min(1),
};

const deleteIncident = {
  params: Joi.object().keys({ id: Joi.string().required() }),
};

const stats = {
  query: Joi.object().keys({
    branch: Joi.string().trim(),
    status: Joi.string().valid("OPENED", "INVESTIGATING", "RESOLVED", "CLOSED"),
    stage: Joi.string().valid(
      "Assignment and Acknowledgement",
      "Investigation and Diagnosis",
      "Resolution and Recovery",
      "Closure and Review",
      "Completed"
    ),
  }),
};

const addComment = {
  params: Joi.object().keys({
    id: Joi.string().required(),
  }),
  body: Joi.object().keys({
    comment: Joi.string().required(),
  }),
};

const addAttachments = {
  params: Joi.object().keys({
    id: Joi.string().required(),
  }),
  body: Joi.object().keys({
    attachmentUrl: Joi.string().required(),
  }),
};

const downloadIncident = {
  query: Joi.object().keys({
    cameraId: Joi.string(),
    startDate: Joi.date(),
    endDate: Joi.date(),
  }),
};

module.exports = {
  createIncident,
  getIncidents,
  updateIncident,
  deleteIncident,
  stats,
  addComment,
  addAttachments,
  downloadIncident,
};
