const http = require("http");
const mongoose = require("mongoose");
const config = require("./config/config");
const logger = require("./config/logger");
const app = require("./app");
const startWebSocketServer = require("./services/websocket");
const shiftService = require("./services/shift.service");

let server;

mongoose
  .connect(config.mongoose.url)
  .then(async () => {
    logger.info("Connected to MongoDB");
    await shiftService.generateShiftInstance();
    const httpServer = http.createServer(app);
    startWebSocketServer(httpServer);
    server = httpServer.listen(config.port, () => {
      logger.info(`Listening on port ${config.port}`);
    });
  })
  .catch((err) => {
    logger.error(`MongoDB connection error: ${err.message}`);
    process.exit(1);
  });

const exitHandler = () => {
  if (server) {
    server.close(() => {
      logger.info("Server closed");
      process.exit(1);
    });
  } else {
    process.exit(1);
  }
};

const unexpectedErrorHandler = (error) => {
  logger.error(error);
  exitHandler();
};

process.on("uncaughtException", unexpectedErrorHandler);
process.on("unhandledRejection", unexpectedErrorHandler);
process.on("SIGTERM", () => {
  logger.info("SIGTERM received");
  if (server) server.close();
});
