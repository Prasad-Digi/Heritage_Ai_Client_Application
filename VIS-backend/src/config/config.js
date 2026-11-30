const dotenv = require("dotenv");
dotenv.config();

const parseBoolean = (value, fallback = false) => {
  if (value == null || String(value).trim() === "") return fallback;
  return ["1", "true", "yes", "on"].includes(
    String(value).trim().toLowerCase(),
  );
};

module.exports = {
  env: process.env.NODE_ENV || "development",
  port: process.env.PORT || 3000,
  mongoose: {
    url: process.env.MONGODB_URL || "mongodb://127.0.0.1:27017/ai-vision",
  },
  jwt: {
    secret: process.env.JWT_SECRET || "devsecret",
    accessExpirationMinutes: parseInt(
      process.env.JWT_EXPIRES_MINUTES || "60",
      10,
    ),
    refreshExpirationDays: parseInt(
      process.env.JWT_REFRESH_EXPIRES_DAYS || "30",
      10,
    ),
  },
  email: {
    smtp: {
      host: process.env.SMTP_HOST,
      port: process.env.SMTP_PORT,
      auth: {
        user: process.env.SMTP_USERNAME,
        pass: process.env.SMTP_PASSWORD,
      },
    },
    from: process.env.SMTP_FROM,
  },
  ENABLE_CRON: parseBoolean(process.env.ENABLE_CRON, false),
  AWS_REGION: process.env.AWS_REGION,
  AWS_ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID,
  AWS_SECRET_ACCESS_KEY: process.env.AWS_SECRET_ACCESS_KEY,
  AWS_BUCKET: process.env.AWS_BUCKET,
  PUBLIC_BASE_URL: process.env.PUBLIC_BASE_URL,
  PUSHER_APP_ID: process.env.PUSHER_APP_ID,
  PUSHER_KEY: process.env.PUSHER_KEY,
  PUSHER_SECRET: process.env.PUSHER_SECRET,
  PUSHER_CLUSTER: process.env.PUSHER_CLUSTER,
  FIRE_SMOKE_ALERT_EMAIL: process.env.FIRE_SMOKE_ALERT_EMAIL,
  FIRE_SMOKE_ALERT_ORG_ID: process.env.FIRE_SMOKE_ALERT_ORG_ID,
};
