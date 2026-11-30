const httpStatus = require("http-status");
const catchAsync = require("../utils/catchAsync");
const incidentService = require("../services/incident.service");
const cameraService = require("../services/camera.service");
const branchService = require("../services/branch.service");
const { applyCameraScope } = branchService;
const roleService = require("../services/role.service");
const userService = require("../services/user.service");
// const stageService = require("../services/stage.service");
const logger = require("../config/logger");
const { PUBLIC_BASE_URL } = require("../config/config");
const ApiError = require("../utils/ApiError");
const pick = require("../utils/pick");
const ExcelJS = require("exceljs");

const create = catchAsync(async (req, res) => {
  const { body, user } = req;
  body.orgId = user.orgId;
  const doc = await incidentService.createIncident(body);
  res.status(httpStatus.CREATED).send(doc);
});

const list = catchAsync(async (req, res) => {
  const {
    orgId,
    page,
    limit,
    sortBy,
    type,
    severity,
    status,
    location,
    assignee,
    startDate,
    endDate,
    search,
    currentStage,
    cameraId,
    category,
    branch,
  } = req.query;
  const { user } = req;
  const filter = { orgId: user.orgId };
  if (cameraId) filter.relatedCamera = cameraId;
  applyCameraScope(
    filter,
    "relatedCamera",
    await branchService.resolveBranchCameraIds(user.orgId, branch)
  );
  if (type) filter.type = type;
  if (severity) filter.severity = severity;
  if (status) filter.status = status;
  if (location) filter.location = new RegExp(location, "i");
  if (assignee) filter.assignee = String(assignee);
  if (startDate || endDate) filter.occurredAt = {};
  if (startDate) filter.occurredAt.$gte = new Date(startDate);
  if (endDate) filter.occurredAt.$lte = new Date(endDate);
  if (currentStage) filter.currentStage = currentStage;
  if (category) {
    filter.$or = [{ category: category }, { parent: category }];
  }
  if (!startDate && !endDate) {
    const end = new Date();
    const start = new Date();
    start.setMonth(end.getMonth() - 4);
    filter.occurredAt = { $gte: start, $lte: end };
  }
  if (search)
    filter.$or = [
      { _id: new RegExp(search, "i") },
      { title: new RegExp(search, "i") },
      { description: new RegExp(search, "i") },
    ];
  const options = {
    page,
    limit,
    sortBy,
    populate: [
      { path: "assignee" },
      { path: "category", populate: { path: "parent" } },
    ],
  };
  const result = await incidentService.queryIncidents(filter, options);
  res.send(result);
});

const get = catchAsync(async (req, res) => {
  const doc = await incidentService.getById({ _id: req.params.id });
  if (!doc) return res.status(httpStatus.NOT_FOUND).send();
  const comments = await incidentService.getCommentById(doc._id);
  const attachments = await incidentService.getAttachmentsById(doc._id);
  res.send({ ...doc.toJSON(), comments, attachments });
});

const update = catchAsync(async (req, res) => {
  const { body, user } = req;
  body.orgId = user.orgId;
  const doc = await incidentService.updateById(req.params.id, req.body);
  if (!doc) return res.status(httpStatus.NOT_FOUND).send();
  res.send(doc);
});

const remove = catchAsync(async (req, res) => {
  const { user } = req;
  await incidentService.removeById(req.params.id, user.orgId);
  res.status(httpStatus.NO_CONTENT).send();
});

const stats = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  // const days = req.query.days ? Number(req.query.days) : 7;
  const filter = pick(req.query, ["status"]);
  if (req.query.stage) {
    filter.currentStage = req.query.stage;
  }
  filter.orgId = orgId;
  applyCameraScope(
    filter,
    "relatedCamera",
    await branchService.resolveBranchCameraIds(orgId, req.query.branch)
  );
  const s = await incidentService.dashboardStats(filter);
  res.send(s);
});

const videoUpload = catchAsync(async (req, res) => {
  const key = req.file.key;
  const localName = req.file.filename;
  const cleanUrl = key
    ? `${PUBLIC_BASE_URL.replace(/\/+$/, "")}/${encodeURI(key)}`
    : `${req.protocol}://${req.get("host")}/local-evidence/${encodeURIComponent(localName)}`;
  res.send({ fileName: key || localName, cleanUrl });
});

const camIncident = catchAsync(async (req, res) => {
  const { body } = req;
  const { cameraId, kind, score, startedAt, evidenceVideos, orgId, title } =
    body;
  const severity =
    kind && (kind.toLowerCase() === "smoke" || kind.toLowerCase() === "fire")
      ? "high"
      : "low";
  const cameraDetails = await cameraService.getById(cameraId);
  if (!cameraDetails) return res.status(httpStatus.NOT_FOUND).send();
  const userRole = await roleService.getRoleByFilter({
    orgId: orgId,
    "permissions.viewIncident": true,
  });
  const assignee = await userService.getUserByFilter({
    orgId: orgId,
    roleId: userRole._id,
  });
  const incidentPayload = {
    orgId,
    title: title || `${kind} detected`,
    type: kind,
    score: score,
    severity,
    location: cameraDetails.location,
    status: "open",
    relatedCamera: cameraId,
    evidenceVideos,
    assignee: assignee._id,
    description: `Incident detected of type ${kind} with score ${
      score ?? "N/A"
    }`,
    occurredAt: startedAt ? new Date(startedAt * 1000) : new Date(),
  };
  const incident = await incidentService.camIncident(incidentPayload);
  res.status(httpStatus.CREATED).send(incident);
});

const downloadIncidentReport = catchAsync(async (req, res) => {
  const orgId = req.user.orgId;
  const { startDate, endDate, cameraId } = req.query;
  const filter = {
    orgId,
  };
  if (startDate || endDate) {
    filter.occurredAt = {}; // initialize it as an object

    if (startDate) {
      filter.occurredAt.$gte = new Date(startDate);
    }
    if (endDate) {
      filter.occurredAt.$lte = new Date(endDate);
    }
  }
  if (cameraId) {
    filter.relatedCamera = cameraId;
  }
  const incidents = await incidentService.getAllIncidentsByFilter(filter);
  const rowsData = incidentService.modifyForExcel(incidents);
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Incident Report");

  // ----- Add header row -----
  worksheet.addRow(rowsData.headers);
  const headerRow = worksheet.getRow(1);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } }; // white
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "808080" }, // blue background
    };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" },
    };
  });

  // ----- Add data rows -----
  rowsData.allDataRows.forEach((r) => {
    worksheet.addRow(Object.values(r));
  });

  // ----- Auto-adjust column widths -----
  worksheet.columns.forEach((col) => {
    let maxLength = 15;
    col.eachCell({ includeEmpty: true }, (cell) => {
      const len = cell.value ? cell.value.toString().length : 0;
      if (len > maxLength) maxLength = len;
    });
    col.width = maxLength + 2;
  });

  // ----- Freeze header row -----
  worksheet.views = [{ state: "frozen", ySplit: 1 }];

  // ----- Stream Excel file -----
  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
  res.setHeader(
    "Content-Disposition",
    "attachment; filename=incident_report.xlsx"
  );

  await workbook.xlsx.write(res);
  res.end();
});

const stageOrder = ["stage1", "stage2", "stage3", "stage4"];

const stageNameToKey = {
  "Assignment and Acknowledgement": "stage1",
  "Investigation and Diagnosis": "stage2",
  "Resolution and Recovery": "stage3",
  "Closure and Review": "stage4",
};

const stageNames = {
  stage1: "Assignment and Acknowledgement",
  stage2: "Investigation and Diagnosis",
  stage3: "Resolution and Recovery",
  stage4: "Closure and Review",
};

const updateStage = catchAsync(async (req, res) => {
  const { id } = req.params;
  const { stage, updateData } = req.body;
  const userId = req.user.id;

  if (!stageOrder.includes(stage)) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Invalid stage");
  }

  // Fetch incident
  const incident = await incidentService.getById({
    _id: id,
    orgId: req.user.orgId,
    archive: false,
  });

  if (!incident) {
    throw new ApiError(httpStatus.NOT_FOUND, "Incident not found");
  }

  // Ensure sequential stage updates
  const currentStageKey =
    stageNameToKey[incident.currentStage] || incident.currentStage;
  const currentStageIndex = stageOrder.indexOf(currentStageKey);
  const targetStageIndex = stageOrder.indexOf(stage);

  if (targetStageIndex > currentStageIndex) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `You must complete ${stageNames[currentStageKey]} before updating ${stageNames[stage]}`
    );
  }

  // Prevent updating already completed stage
  if (incident[stage].status === "COMPLETED") {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `${stageNames[stage]} is already completed`
    );
  }

  // Authorization check
  let responsibleUserId;
  switch (stage) {
    case "stage1":
      responsibleUserId =
        incident.stage1?.assignedTo?.userId ||
        updateData.acknowledgedBy?.userId;
      break;
    case "stage2":
      responsibleUserId =
        incident.stage2?.investigatedBy?.userId ||
        updateData.investigatedBy?.userId;
      break;
    case "stage3":
      responsibleUserId =
        incident.stage3?.resolvedBy?.userId || updateData.resolvedBy?.userId;
      break;
    case "stage4":
      responsibleUserId =
        incident.stage4?.closedBy?.userId || updateData.closedBy?.userId;
      break;
  }

  if (responsibleUserId && responsibleUserId !== userId) {
    throw new ApiError(
      httpStatus.FORBIDDEN,
      `You are not authorized to update ${stageNames[stage]}`
    );
  }

  Object.assign(incident[stage], updateData);

  if (updateData.status === "COMPLETED") {
    incident[stage].completedOn = new Date();

    if (targetStageIndex < stageOrder.length - 1) {
      const nextStageKey = stageOrder[targetStageIndex + 1];
      incident.currentStage = stageNames[nextStageKey];

      incident[nextStageKey].status = "IN_PROGRESS";

      // Update root-level status depending on next stage
      switch (nextStageKey) {
        case "stage1":
          incident.status = "OPENED";
          break;
        case "stage2":
          incident.status = "INVESTIGATING";
          break;
        case "stage3":
          incident.status = "INVESTIGATING";
          break;
        case "stage4":
          incident.status = "RESOLVED";
          break;
        default:
          break;
      }

      let nextResponsibleUser;
      switch (nextStageKey) {
        case "stage1":
          nextResponsibleUser = incident.stage1?.assignedTo;
          break;
        case "stage2":
          nextResponsibleUser = incident.stage2?.investigatedBy;
          break;
        case "stage3":
          nextResponsibleUser = incident.stage3?.resolvedBy;
          break;
        case "stage4":
          nextResponsibleUser = incident.stage4?.closedBy;
          break;
      }

      if (nextResponsibleUser) {
        incident.pendingWithId = nextResponsibleUser.userId;
        incident.pendingWithUserName = nextResponsibleUser.userName;
      } else {
        incident.pendingWithId = null;
        incident.pendingWithUserName = null;
      }
    } else {
      incident.currentStage = "Completed";
      incident.status = "CLOSED";

      incident.pendingWithId = null;
      incident.pendingWithUserName = null;
    }
  }

  await incident.save();

  res.status(httpStatus.OK).send({
    message: `${stageNames[stage]} updated successfully`,
    incident,
  });
});

const addComment = catchAsync(async (req, res) => {
  const { body, user, params } = req;
  body.orgId = user.orgId;
  body.incidentId = params.id;
  body.createdBy = user._id;
  const doc = await incidentService.addComment(body);
  res.send(doc);
});

const addAttachments = catchAsync(async (req, res) => {
  const { body, user, params } = req;
  body.orgId = user.orgId;
  body.incidentId = params.id;
  body.createdBy = user._id;
  const doc = await incidentService.addAttachments(body);
  res.send(doc);
});

module.exports = {
  create,
  list,
  get,
  update,
  remove,
  stats,
  videoUpload,
  camIncident,
  downloadIncidentReport,
  updateStage,
  addComment,
  addAttachments,
};
