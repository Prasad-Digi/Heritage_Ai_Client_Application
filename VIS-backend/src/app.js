const cron = require("node-cron");
const path = require("path");
const moment = require("moment");
const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const mongoSanitize = require("express-mongo-sanitize");
const rateLimit = require("express-rate-limit");
const morgan = require("./config/morgan");
const routes = require("./routes/v1");
const pusher = require("./config/pusher");
const { errorConverter, errorHandler } = require("./middlewares/error");

const shiftService = require("./services/shift.service");
const userService = require("./services/user.service");
const attendanceLogService = require("./services/attendance-log.service");
const dailyAttendanceReportService = require("./services/daily-attendance-report.service");
const swaggerUi = require('swagger-ui-express');
const swaggerJSDoc = require('swagger-jsdoc');

const {
  Category,
  User,
  IncidentIdCounter,
  Incident,
  Organisation,
  Camera,
  ShiftInstance,
} = require("./models");
const config = require("./config/config");
const logger = require("./config/logger");
const { v4 } = require("uuid");
const { sendEmail } = require("./services/email.service");

const app = express();

const swaggerOptions = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "VIS AI API",
      version: "1.1.0",
      description: "API documentation for the VIS AI backend.",
    },
    servers: [{ url: "/", description: "Current server" }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
        },
      },
    },
  },
  apis: [path.join(__dirname, "routes/v1/*.js")],
};

const swaggerSpec = swaggerJSDoc(swaggerOptions);

app.use(helmet());
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cors());
app.options("*", cors());
app.use(mongoSanitize());

app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.use(
  "/local-evidence",
  (req, res, next) => {
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    next();
  },
  express.static(path.resolve(__dirname, "../uploads/incidents"))
);

app.use("/v1/auth", rateLimit({ windowMs: 15 * 60 * 1000, limit: 100 }));

if (process.env.NODE_ENV !== "test") {
  app.use(morgan.successHandler);
  app.use(morgan.errorHandler);
}

app.post("/v1/camera-update", async (req, res) => {
  const apiKey = req.body.apiKey;
  const num = req.body.num;
  const org = await Organisation.findOne({ apiKey });
  await Camera.updateMany({ orgId: org._id }, { $set: { status: "offline" } });

  if (num > 0) {
    const camerasToUpdate = await Camera.find({ orgId: org._id }).limit(
      Number(num)
    );

    const cameraIds = camerasToUpdate.map((cam) => cam._id);

    await Camera.updateMany(
      { _id: { $in: cameraIds } },
      { $set: { status: "online" } }
    );
  }

  res.send({ message: "Cameras updated successfully" });
});

app.use("/v1", routes);

async function generateReports() {
  try {
    const now = moment();
    logger.info(
      `⏳ Running daily attendance report cron... now is: ${new Date().toISOString()}`
    );

    // Get all shift instances that ended at least 1 hour ago and are not reported yet
    const pendingInstances = await ShiftInstance.find({
      reportGenerated: false,
      endDateTime: { $lte: now.clone().subtract(1, "hour").toDate() },
    });

    logger.info(
      `Pending shift instances: ${
        pendingInstances.length
      }, now is: ${new Date().toISOString()}`
    );

    for (const instance of pendingInstances) {
      logger.info(
        `Processing shift instance: ${instance._id},
        startTime: ${instance.startDateTime},
        endTime: ${instance.endDateTime},
        now is: ${new Date().toISOString()}`
      );
      const shift = await shiftService.getShiftById({
        id: instance.shiftId,
        orgId: instance.orgId,
      });
      if (!shift) continue;

      logger.info(
        `📊 Generating reports for shift: ${shift.name} (${shift._id}),
        startTime: ${shift.startTime},
        endTime: ${shift.endTime}, 
        now is: ${new Date().toISOString()}`
      );

      const users = await userService.getAllUsers({
        orgId: shift.orgId,
        shiftId: shift._id,
        archive: false,
      });
      logger.info(
        `Users are: ${users.length}, now is: ${new Date().toISOString()}`
      );

      for (const user of users) {
        // Attendance logs between start and end of this shift instance
        let logs = await attendanceLogService.getAttendance({
          orgId: shift.orgId,
          userId: user._id,
          logTime: { $gte: instance.startDateTime, $lte: instance.endDateTime },
        });

        logs = logs.sort((a, b) => new Date(a.logTime) - new Date(b.logTime));

        let checkInsAndOuts = [];
        let checkInTime = null;
        let checkOutTime = null;
        let status = "ABSENT";
        let onPremiseTime = null;

        if (logs.length > 0) {
          let onPremiseMinutes = 0;
          let lastEntry = null;

          for (const log of logs) {
            if (log.logType === "ENTRY") {
              lastEntry = moment(log.logTime);
              checkInsAndOuts.push({
                type: "CHECK_IN",
                time: lastEntry.toDate(),
                evidenceImage: log.evidenceImage,
              });
              if (!checkInTime) checkInTime = lastEntry.toDate();
            } else if (log.logType === "EXIT" && lastEntry) {
              let exitMoment = moment(log.logTime);
              if (exitMoment.isBefore(lastEntry)) exitMoment.add(1, "day");
              onPremiseMinutes += exitMoment.diff(lastEntry, "minutes");
              lastEntry = null;
              checkInsAndOuts.push({
                type: "CHECK_OUT",
                time: exitMoment.toDate(),
                evidenceImage: log.evidenceImage,
              });
              checkOutTime = exitMoment.toDate();
            }
          }

          if (onPremiseMinutes > 0) {
            // const hours = Math.floor(onPremiseMinutes / 60);
            // const minutes = onPremiseMinutes % 60;
            // onPremiseTime = `${hours.toString().padStart(2, "0")}:${minutes
            //   .toString()
            //   .padStart(2, "0")}`;
            onPremiseTime = onPremiseMinutes;
          }

          if (checkInTime) {
            const expectedCheckIn = moment(shift.startTime, "HH:mm");
            const graceCutoff = expectedCheckIn
              .clone()
              .add(shift.delayTimeInMinutes || 0, "minutes");
            const actualCheckIn = moment(checkInTime, "HH:mm");
            status = actualCheckIn.isAfter(graceCutoff) ? "LATE" : "PRESENT";
          }

          // If ENTRY but no EXIT -> create incident
          if (checkInTime && !checkOutTime) {
            try {
              const camera = "";
              const category = await Category.findOne({
                name: "OTHER",
                archive: false,
              });
              if (!category) continue;

              const stageUserIds = [
                category.stageOne,
                category.stageTwo,
                category.stageThree,
                category.stageFour,
              ];

              const stageUsers = await User.find({
                _id: { $in: stageUserIds },
              }).select("name");
              const userMap = {};
              stageUsers.forEach((u) => (userMap[u._id.toString()] = u));

              const d = new Date();
              const ntc = await IncidentIdCounter.findOneAndUpdate(
                { year: d.getFullYear(), orgId: user.orgId },
                { $inc: { seq: 1 } },
                { new: true, upsert: true }
              );

              const org = await Organisation.findOne({ _id: user.orgId });

              const incidentPayload = {
                _id: `INC-${org.prefix}-${ntc.year}-${ntc.seq
                  .toString()
                  .padStart(3, "0")}`,
                eventId: `INC-${org.prefix}-${ntc.year}-${ntc.seq
                  .toString()
                  .padStart(3, "0")}`,
                orgId: shift.orgId,
                title: `User ${user.name} has ENTRY but no EXIT for shift ${shift.name}`,
                type: "ATTENDANCE",
                category: category._id,
                severity: "high",
                location: camera?.location || "N/A",
                relatedCamera: camera?._id,
                evidenceVideos: [],
                occurredAt: new Date(),
                currentStage: "Assignment and Acknowledgement",
                stage1: {
                  assignedTo: {
                    userId: category.stageOne,
                    userName: userMap[category.stageOne]?.name || "",
                  },
                },
                stage2: {
                  investigatedBy: {
                    userId: category.stageTwo,
                    userName: userMap[category.stageTwo]?.name || "",
                  },
                },
                stage3: {
                  resolvedBy: {
                    userId: category.stageThree,
                    userName: userMap[category.stageThree]?.name || "",
                  },
                },
                stage4: {
                  closedBy: {
                    userId: category.stageFour,
                    userName: userMap[category.stageFour]?.name || "",
                  },
                },
              };

              const incident = await Incident.create(incidentPayload);
              pusher.trigger("incident-channel", "new-incident", incident);

              logger.info(
                `✅ Attendance incident created for user ${user.name}: ${incident._id}`
              );
            } catch (err) {
              console.error("❌ Error creating attendance incident:", err);
            }
          }
        }

        // Create daily attendance report
        await dailyAttendanceReportService.createDailyAttendanceReport({
          orgId: shift.orgId,
          userId: user._id,
          userName: user.name,
          department: user.department,
          shiftId: shift._id,
          shiftStartingTime: instance.startDateTime,
          expectedCheckIn: instance.startDateTime,
          expectedCheckOut: instance.endDateTime,
          checkInTime,
          checkOutTime,
          status,
          checkInsAndOuts,
          onPremiseTime,
        });
      }

      // Mark instance as reported
      instance.reportGenerated = true;
      await instance.save();
    }

    console.log("✅ Daily attendance reports generated successfully.");
  } catch (err) {
    console.error("❌ Error generating daily reports:", err);
  }
}

// app.post("/generate-reports", async (req, res) => {
//   const result = await generateReports();
//   res.json(result);
// });

if (config.ENABLE_CRON) {
  cron.schedule("*/5 * * * *", async () => {
    await generateReports();
  });
}

if (config.ENABLE_CRON) {
  cron.schedule("5 0 * * *", async () => {
    console.log("🕛 Generating daily shift instances...");
    await shiftService.generateShiftInstance();
  });
}

// if (config.ENABLE_CRON) {
//   cron.schedule("*/15 * * * * *", async () => {
//     try {
//       const fifteenSecondsAgo = new Date(Date.now() - 15 * 1000);
//       const recentHeartbeat = await Heartbeat.findOne({
//         orgId: "9070e572-682b-4adf-aa7a-32fdf1ede438",
//         createdAt: { $gte: fifteenSecondsAgo },
//       });
//       if (!recentHeartbeat) {
//         pusher.trigger(`9070e572-682b-4adf-aa7a-32fdf1ede438`, "heartbeat", {
//           message: "Hearbeat Skipped",
//         });
//       }
//       const recentInference = await InferenceTracking.findOne({
//         orgId: "9070e572-682b-4adf-aa7a-32fdf1ede438",
//         createdAt: { $gte: fifteenSecondsAgo },
//       });
//       if (!recentInference) {
//         pusher.trigger(`9070e572-682b-4adf-aa7a-32fdf1ede438`, "inference", {
//           message: "Inference Skipped",
//         });
//       }
//     } catch (err) {
//       logger.error(`Error fetching stats: ${err}`);
//     }
//   });
// }

if (config.ENABLE_CRON) {
  cron.schedule("*/5 * * * *", async () => {
    try {
      const thirtyMinutesAgo = new Date(Date.now() - 60 * 30 * 1000);
      await Camera.updateMany(
        {
          orgId: "9070e572-682b-4adf-aa7a-32fdf1ede438",
          lastHeartbeat: {
            $lte: thirtyMinutesAgo,
          },
        },
        { $set: { isResponsive: false } }
      );
    } catch (err) {
      logger.error(`Error fetching cams: ${err}`);
    }
  });
}

if (config.ENABLE_CRON) {
  // Run every hour => 10 mins
  cron.schedule("*/10 * * * *", async () => {
    try {
      const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000);
      // Get stale and unresponsive cameras
      const cams = await Camera.find({
        orgId: "9070e572-682b-4adf-aa7a-32fdf1ede438",
        lastHeartbeat: { $lte: thirtyMinutesAgo },
        isResponsive: false,
      });

      if (!cams.length) {
        logger.info("CRON MAIL: No stale cameras found.");
        return;
      }

      // build HTML table
      const rows = cams
        .map(
          (c) => `
          <tr>
            <td>${c._id}</td>
            <td>${c.orgId}</td>
            <td>${c.name || "N/A"}</td>
            <td>${c.location || "N/A"}</td>
            <td>${c.ipAddress || "N/A"}</td>
            <td>${c.lastHeartbeat.toLocaleString()}</td>
          </tr>
        `
        )
        .join("");

      const html = `
        <html>
          <body>
            <h3>The following cameras have not responded for over 30 mins:</h3>
            <table border="1" cellspacing="0" cellpadding="5">
              <tr>
                <th>Id</th>
                <th>OrgId</th>
                <th>Name</th>
                <th>Location</th>
                <th>IP</th>
                <th>Last Heartbeat</th>
              </tr>
              ${rows}
            </table>
          </body>
        </html>
      `;

      const subject = `Unresponsive Cameras Report — ${new Date().toLocaleString()}`;
      // engineering@bellcorpstudio.com,
      // await sendEmail(
      //   "varshith@bellcorpstudio.com,sidhant@bellcorpstudio.com",
      //   subject,
      //   html,
      //   true
      // );

      // logger.info(`CRON MAIL: ${cams.length} stale cameras reported by email.`);
    } catch (err) {
      logger.error(`Error in stale camera mail cron: ${err}`);
    }
  });
}

// app.get("/create-ins", async (req, res) => {
//   const result = await shiftService.generateShiftInstance();
//   res.json(result);
// });

// app.get("/create-report", async (req, res) => {
//   const result = await generateReports();
//   res.json(result);
// });

app.use((req, res) =>
  res.status(404).json({ code: 404, message: "Not found" })
);

app.use(errorConverter);
app.use(errorHandler);

module.exports = app;
