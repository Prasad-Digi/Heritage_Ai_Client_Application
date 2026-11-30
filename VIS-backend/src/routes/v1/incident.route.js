const express = require("express");
const auth = require("../../middlewares/auth");
const validate = require("../../middlewares/validate");
const v = require("../../validations/incident.validation");
const controller = require("../../controllers/incident.controller");
const { moduleNames, permissions } = require("../../utils/role-enums");

const S3 = require("../../middlewares/s3-upload");
const LocalUpload = require("../../middlewares/upload-in-server");

const router = express.Router();

router
  .route("/")
  .post(
    auth(moduleNames.Incidents, permissions.Write),
    validate(v.createIncident),
    controller.create
  )
  .put(auth(moduleNames.Incidents, permissions.Write), controller.camIncident)
  .get(
    auth(moduleNames.Incidents, permissions.Read),
    validate(v.getIncidents),
    controller.list
  );

router.route("/update-stage/:id").put(auth(), controller.updateStage);

router.get(
  "/stats",
  auth(moduleNames.Incidents, permissions.Read),
  validate(v.stats),
  controller.stats
);

router
  .route("/video/upload")
  .post(auth(), S3.single("upload"), controller.videoUpload);

router
  .route("/video/upload/cam")
  .post(LocalUpload.single("upload"), controller.videoUpload);

router.post(
  "/add-comment/:id",
  auth(moduleNames.Incidents, permissions.Read),
  validate(v.addComment),
  controller.addComment
);

router.post(
  "/add-attachments/:id",
  auth(moduleNames.Incidents, permissions.Write),
  validate(v.addAttachments),
  controller.addAttachments
);

router.route("/download-incident-report").get(
  auth(moduleNames.Incidents, permissions.Read),
  validate(v.downloadIncident),
  controller.downloadIncidentReport
);

router
  .route("/:id")
  .get(auth(moduleNames.Incidents, permissions.Read), controller.get)
  .put(
    auth(moduleNames.Incidents, permissions.Write),
    validate(v.updateIncident),
    controller.update
  )
  .delete(auth(moduleNames.Incidents, permissions.Admin), controller.remove);

module.exports = router;
