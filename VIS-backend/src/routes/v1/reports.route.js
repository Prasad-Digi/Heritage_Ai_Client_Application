const express = require("express");
const auth = require("../../middlewares/auth");
const validate = require("../../middlewares/validate");
const v = require("../../validations/reports.validation");
const c = require("../../controllers/reports.controller");
const { moduleNames, permissions } = require("../../utils/role-enums");

const router = express.Router();

router
  .route("/")
  .post(c.createReport)
  .get(auth(), validate(v.getReport), c.getReport);

router
  .route("/camera-wise-report")
  .post(
    auth(moduleNames.Reports, permissions.Read),
    validate(v.cameraWiseReport),
    c.cameraWiseReport
  );

router
  .route("/camera-set-wise-report/:id")
  .post(
    auth(moduleNames.Reports, permissions.Read),
    validate(v.cameraSetWiseReport),
    c.cameraSetWiseReport
  );

router
  .route("/incident-report-stats")
  .get(
    auth(moduleNames.Reports, permissions.Read),
    validate(v.incidentReport),
    c.incidentReport
  );

router
  .route("/attendance-report-stats")
  .get(auth(moduleNames.Reports, permissions.Read), c.attendanceReport);

router
  .route("/attendance-stats")
  .get(auth(), validate(v.attendanceStats), c.attendanceStats);

router
  .route("/download-attendance-report")
  .post(
    auth(moduleNames.Department, permissions.Read),
    validate(v.downloadAttendanceReport),
    c.downloadAttendanceReport
  );

router
  .route("/download-user-attendance-report")
  .post(
    auth(moduleNames.Department, permissions.Read),
    validate(v.downloadAttendanceReport),
    c.downloadUserAttendanceReport
  );

router
  .route("/summary-report")
  .post(
    auth(),
    validate(v.getDepartmentSummaryReport),
    c.getDepartmentSummaryReport
  );

router
  .route("/download-camera-tampering-report")
  .post(
    auth(),
    // validate(v.getCameraTamperingReport),
    c.getCameraTamperingReport
  );

router.route("/download-headcount-report").post(auth(), c.downloadHeadcountReport);
router.route("/download-smoke-fire-report").post(auth(), c.downloadSmokeFireReport);

module.exports = router;
