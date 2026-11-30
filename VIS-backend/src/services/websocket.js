const WebSocket = require("ws");
const AttendanceLog = require("../models/attendance-log.model");
const Incident = require("../models/incident.model");
const User = require("../models/user.model");
const Camera = require("../models/camera.model");
const pusher = require("../config/pusher");
const logger = require("../config/logger");
const {
  IncidentIdCounter,
  Category,
  UnAuthorizedAccess,
  UnAuthorizedAccessIdCounter,
  HeadCount,
  Organisation,
} = require("../models");
const { sendEmail } = require("./email.service");
const config = require("../config/config");

const FIRE_SMOKE_ALERT_ORG_ID = config.FIRE_SMOKE_ALERT_ORG_ID;
const FIRE_SMOKE_ALERT_EMAIL = config.FIRE_SMOKE_ALERT_EMAIL;
const IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp"];

function isImageEvidence(url) {
  const path = (url || "").split(/[?#]/)[0].toLowerCase();
  return IMAGE_EXTENSIONS.some((ext) => path.endsWith(ext));
}

async function sendFireSmokeEvidenceEmail(incident, evidence) {
  const isImage = isImageEvidence(evidence);
  const subject = `${incident.type.toUpperCase()} Incident Detected — ${
    incident._id
  }`;
  const html = `
    <html>
      <body>
        <h2>${incident.type.toUpperCase()} incident detected</h2>
        <p><b>Incident Id:</b> ${incident._id}</p>
        <p><b>Location:</b> ${incident.location || "N/A"}</p>
        <p><b>Occurred At:</b> ${new Date(incident.occurredAt).toString()}</p>
        ${
          isImage
            ? `<p><b>Evidence:</b></p><img src="${evidence}" style="max-width:600px;" />`
            : `<p><b>Evidence:</b> <a href="${evidence}">View evidence video</a></p>`
        }
      </body>
    </html>
  `;
  await sendEmail(FIRE_SMOKE_ALERT_EMAIL, subject, html, true);
}

function startWebSocketServer(server) {
  const wss = new WebSocket.Server({ server });

  wss.on("connection", (ws) => {
    logger.info("Camera connected");

    ws.on("message", async (message) => {
      try {
        const { type, data } = JSON.parse(message);
        const camera = await Camera.findById(data.cameraId);
        logger.info(`Event type received: ${type}`);
        switch (type) {
          case "attendance":
            let user;
            if (!camera) {
              logger.warn(
                `Attendance received but camera not found: ${data.cameraId}`
              );
              break;
            }
            user = await User.findOne({
              code: data.userId,
              orgId: camera.orgId,
            });
            if (!user) {
              user = await User.findOne({
                _id: data.userId,
                orgId: camera.orgId,
              });
            }
            if (!user) {
              logger.warn(
                `Attendance received but user not found: ${data.code}`
              );
              break;
            }
            // const camera = await Camera.findById(data.cameraId);
            logger.info(`Attendance received Log Time: ${data.logTime}`);
            const log = await AttendanceLog.create({
              orgId: camera.orgId,
              userId: user._id,
              cameraId: data.cameraId,
              location: camera.location,
              logTimeStamp: data.logTime,
              logTime: new Date(data.logTime * 1000),
              logType: data.logType,
              evidenceImage: data.evidenceImage,
            });
            if (!log) {
              logger.warn("Failed to create attendance log");
              break;
            }
            const createdLog = await AttendanceLog.findOne({
              _id: log._id,
            }).populate("cameraId userId");
            logger.info(`Attendance processed: ${log._id}`);
            log.userId = user;
            pusher.trigger(`${camera.orgId}`, "new-log", createdLog.toJSON());
            logger.info("Pusher Triggered");
            break;

          case "incident":
            try {
              const {
                cameraId,
                kind,
                categoryId,
                score,
                startedAt,
                title,
                eventId,
              } = data;

              const severity =
                kind &&
                (kind.toLowerCase() === "smoke" ||
                  kind.toLowerCase() === "fire")
                  ? "high"
                  : "low";

              // Fetch camera details
              const cameraDetails = await Camera.findById(cameraId);
              if (!cameraDetails) {
                logger.warn(
                  `Incident received but camera not found: ${cameraId}`
                );
                break;
              }
              const org = await Organisation.findById(cameraDetails.orgId);
              // Fetch the category to get stage assignees
              const categoryDetails = await Category.findOne({
                _id: categoryId,
                orgId: cameraDetails.orgId,
                archive: false,
              });
              if (!categoryDetails) {
                logger.warn(`Category not found: ${categoryId}`);
                break;
              }

              // Fetch usernames for stage users
              const stageUserIds = [
                categoryDetails.stageOne,
                categoryDetails.stageTwo,
                categoryDetails.stageThree,
                categoryDetails.stageFour,
              ];

              const users = await User.find({
                _id: { $in: stageUserIds },
              }).select("name");

              const userMap = {};
              users.forEach((user) => {
                userMap[user._id.toString()] = user;
              });

              const incidentPayload = {
                eventId,
                orgId: cameraDetails.orgId,
                title,
                type: kind,
                category: categoryId,
                parent: categoryDetails.parent || null,
                score,
                severity,
                location: cameraDetails.location,
                status: "OPENED",
                relatedCamera: cameraId,
                evidenceVideos: [],
                occurredAt: startedAt ? new Date(startedAt * 1000) : new Date(),
                currentStage: "Assignment and Acknowledgement",
                pendingWithId: categoryDetails.stageOne,
                pendingWithUserName:
                  userMap[categoryDetails.stageOne]?.name || "",
                stage1: {
                  assignedTo: {
                    userId: categoryDetails.stageOne,
                    userName: userMap[categoryDetails.stageOne]?.name || "",
                  },
                },
                stage2: {
                  investigatedBy: {
                    userId: categoryDetails.stageTwo,
                    userName: userMap[categoryDetails.stageTwo]?.name || "",
                  },
                },
                stage3: {
                  resolvedBy: {
                    userId: categoryDetails.stageThree,
                    userName: userMap[categoryDetails.stageThree]?.name || "",
                  },
                },
                stage4: {
                  closedBy: {
                    userId: categoryDetails.stageFour,
                    userName: userMap[categoryDetails.stageFour]?.name || "",
                  },
                },
              };
              // const fifteenMinutesAgo = new Date(
              //   startedAt * 1000 - 15 * 60 * 1000
              // );
              // const existingIncident = await Incident.findOne({
              //   orgId: cameraDetails.orgId,
              //   category: categoryId,
              //   relatedCamera: cameraId,
              //   occurredAt: {
              //     $gte: fifteenMinutesAgo,
              //   },
              // });
              // if (existingIncident) {
              //   logger.info(`Incident already exists: ${existingIncident._id}`);
              //   break;
              // }
              const d = new Date();
              const ntcr = await IncidentIdCounter.findOne({
                year: d.getFullYear(),
                orgId: cameraDetails.orgId,
              });
              if (!ntcr) {
                await IncidentIdCounter.create({
                  year: d.getFullYear(),
                  orgId: cameraDetails.orgId,
                  seq: 0,
                });
              }
              const ntc = await IncidentIdCounter.findOneAndUpdate(
                { year: d.getFullYear(), orgId: cameraDetails.orgId },
                { $inc: { seq: 1 } },
                { new: true }
              );
              incidentPayload._id = `INC-${org.prefix}-${ntc.year}-${ntc.seq
                .toString()
                .padStart(3, "0")}`;
              const incident = await Incident.create(incidentPayload);

              pusher.trigger(
                `${cameraDetails.orgId}`,
                "new-incident",
                incident
              );

              logger.info(`Incident processed: ${incident._id}`);
            } catch (err) {
              logger.error("Error handling incident event:", err);
            }
            break;

          case "unauthorized-access":
            if (!camera) {
              logger.warn(
                `Attendance received but camera not found: ${data.cameraId}`
              );
              break;
            }
            const org = await Organisation.findById(camera.orgId);
            const {
              cameraId,
              categoryId,
              score,
              startedAt,
              logTime,
              title,
              eventId,
            } = data;
            const severity = "high";
            const categoryDetails = await Category.findOne({
              _id: categoryId,
              orgId: camera.orgId,
              archive: false,
            });
            logger.info("Unauthorized access event received.");
            logger.info(`Event Id is: ${eventId}`);
            if (!categoryDetails) {
              logger.warn(`Category not found: ${categoryId}`);
              break;
            }
            const d = new Date();
            const uaCr = await UnAuthorizedAccessIdCounter.findOne({
              year: d.getFullYear(),
              orgId: camera.orgId,
            });
            if (!uaCr) {
              await UnAuthorizedAccessIdCounter.create({
                year: d.getFullYear(),
                orgId: camera.orgId,
                seq: 0,
              });
            }
            const uaC = await UnAuthorizedAccessIdCounter.findOneAndUpdate(
              { year: d.getFullYear(), orgId: camera.orgId },
              { $inc: { seq: 1 } },
              { new: true }
            );
            logger.info(`UA Counter is: ${uaC}`);
            const uaObj = {
              _id: `UA-${org.prefix}-${uaC.year}-${uaC.seq
                .toString()
                .padStart(3, "0")}`,
              orgId: camera.orgId,
              camera: cameraId,
              location: camera.location,
              logTime: new Date(logTime * 1000),
              evidenceVideos: [],
              category: categoryId,
              parent: categoryDetails.parent || null,
              eventId,
            };

            const ua = await UnAuthorizedAccess.create(uaObj);
            pusher.trigger(`${camera.orgId}`, "unauthorized-access", ua);
            logger.info(`UA processed: ${ua._id}`);

            if (!categoryDetails) {
              logger.warn(`Category not found: ${categoryId}`);
              break;
            }

            // Fetch usernames for stage users
            const stageUserIds = [
              categoryDetails.stageOne,
              categoryDetails.stageTwo,
              categoryDetails.stageThree,
              categoryDetails.stageFour,
            ];

            const users = await User.find({
              _id: { $in: stageUserIds },
            }).select("name");

            const userMap = {};
            users.forEach((user) => {
              userMap[user._id.toString()] = user;
            });

            const incidentPayload = {
              eventId,
              orgId: camera.orgId,
              title,
              type: "unauthorized-access",
              category: categoryId,
              parent: categoryDetails.parent || null,
              score,
              severity,
              location: camera.location,
              status: "OPENED",
              relatedCamera: cameraId,
              evidenceVideos: [],
              occurredAt: startedAt ? new Date(startedAt * 1000) : new Date(),
              currentStage: "Assignment and Acknowledgement",
              pendingWithId: categoryDetails.stageOne,
              pendingWithUserName:
                userMap[categoryDetails.stageOne]?.name || "",
              stage1: {
                assignedTo: {
                  userId: categoryDetails.stageOne,
                  userName: userMap[categoryDetails.stageOne]?.name || "",
                },
              },
              stage2: {
                investigatedBy: {
                  userId: categoryDetails.stageTwo,
                  userName: userMap[categoryDetails.stageTwo]?.name || "",
                },
              },
              stage3: {
                resolvedBy: {
                  userId: categoryDetails.stageThree,
                  userName: userMap[categoryDetails.stageThree]?.name || "",
                },
              },
              stage4: {
                closedBy: {
                  userId: categoryDetails.stageFour,
                  userName: userMap[categoryDetails.stageFour]?.name || "",
                },
              },
            };
            // const fifteenMinutesAgo = new Date(
            //   startedAt * 1000 - 15 * 60 * 1000
            // );
            // const existingIncident = await Incident.findOne({
            //   orgId: camera.orgId,
            //   relatedCamera: cameraId,
            //   category: categoryId,
            //   occurredAt: {
            //     $gte: fifteenMinutesAgo,
            //   },
            // });
            // if (existingIncident) {
            //   logger.info(`Incident already exists: ${existingIncident._id}`);
            //   break;
            // }
            const ntcr = await IncidentIdCounter.findOne({
              year: d.getFullYear(),
              orgId: camera.orgId,
            });
            if (!ntcr) {
              await IncidentIdCounter.create({
                year: d.getFullYear(),
                orgId: data.orgId,
                seq: 0,
              });
            }
            const ntc = await IncidentIdCounter.findOneAndUpdate(
              { year: d.getFullYear(), orgId: camera.orgId },
              { $inc: { seq: 1 } },
              { new: true }
            );
            incidentPayload._id = `INC-${org.prefix}-${ntc.year}-${ntc.seq
              .toString()
              .padStart(3, "0")}`;
            const incident = await Incident.create(incidentPayload);
            pusher.trigger(`${camera.orgId}`, "new-incident", incident);
            logger.info(`Unauthorized access processed: ${ua._id}`);
            break;

          case "headcount":
            try {
              const { cameraId, count, startTime, endTime } = data;
              if (!camera) {
                logger.warn(`Camera not found: ${cameraId}`);
                break;
              }
              const hc = {
                orgId: camera.orgId,
                camera: cameraId,
                location: camera.location,
                startTime: new Date(startTime * 1000),
                endTime: new Date(endTime * 1000),
                count,
              };
              const headCount = await HeadCount.create(hc);
              // const html = `
              //   <html><body>
              //     Headcount recorded at <b>${headCount.location}</b> (Camera: ${
              //   headCount.camera
              // }) from <b>${headCount.startTime.toISOString()}</b> to <b>${headCount.endTime.toISOString()}</b>. Total count: <b>${
              //   headCount.count
              // }</b>.
              //   </body></html>
              // `;
              // const subject = `Headcount Event Created: ${new Date().toLocaleString()}`;
              // await sendEmail(
              //   "engineering@bellcorpstudio.com",
              //   subject,
              //   html,
              //   true
              // );
              logger.info(`Head count processed: ${headCount._id}`);
            } catch (error) {
              logger.error("Error handling headcount event: ", error);
            }
            break;

          case "incident-evidence":
            try {
              const { eventId, evidence } = data;
              logger.info(`Incident evidence event: ${eventId}`);
              logger.info(`Incident evidence url received: ${evidence}`);
              const incident = await Incident.findOneAndUpdate(
                {
                  eventId,
                },
                {
                  $push: {
                    evidenceVideos: evidence,
                  },
                },
                {
                  new: true,
                }
              );
              logger.info(`Incident evidence processed: ${incident._id}`);

              if (
                incident &&
                incident.orgId === FIRE_SMOKE_ALERT_ORG_ID &&
                ["fire", "smoke"].includes((incident.type || "").toLowerCase())
              ) {
                if (!FIRE_SMOKE_ALERT_EMAIL) {
                  logger.warn(
                    "FIRE_SMOKE_ALERT_EMAIL is not configured; skipping fire/smoke evidence email"
                  );
                } else {
                  const claimed = await Incident.findOneAndUpdate(
                    { eventId, evidenceMailSent: { $ne: true } },
                    { $set: { evidenceMailSent: true } }
                  );
                  if (claimed) {
                    try {
                      await sendFireSmokeEvidenceEmail(incident, evidence);
                      logger.info(
                        `Fire/smoke evidence email sent for incident: ${incident._id}`
                      );
                    } catch (mailErr) {
                      logger.error(
                        "Error sending fire/smoke evidence email:",
                        mailErr
                      );
                    }
                  }
                }
              }

              const ua = await UnAuthorizedAccess.findOneAndUpdate(
                {
                  eventId,
                },
                {
                  $push: {
                    evidenceVideos: evidence,
                  },
                },
                {
                  new: true,
                }
              );
              if (ua) {
                logger.info(`Unauthorized evidence processed: ${ua._id}`);
                pusher.trigger(
                  `${incident.orgId}`,
                  "unauthorized-evidence",
                  ua
                );
              }
            } catch (error) {
              logger.error("Error handling incident evidence event: ", error);
            }
            break;

          default:
            logger.warn("Unknown message type:", type);
        }
      } catch (err) {
        logger.error("Error handling WebSocket message:", err);
      }
    });

    ws.on("close", () => logger.info("Camera disconnected"));
  });

  return wss;
}

module.exports = startWebSocketServer;
