const multer = require("multer");
const multerS3 = require("multer-s3"); // or "multer-s3-v3"
const { S3Client } = require("@aws-sdk/client-s3");
const { v4: uuidv4 } = require("uuid");
const path = require("path");

const {
  AWS_REGION,
  AWS_BUCKET,
  AWS_ACCESS_KEY_ID,
  AWS_SECRET_ACCESS_KEY,
  PUBLIC_BASE_URL,
} = require("../config/config");

// if (
//   !AWS_REGION ||
//   !AWS_BUCKET ||
//   !AWS_ACCESS_KEY_ID ||
//   !AWS_SECRET_ACCESS_KEY ||
//   !PUBLIC_BASE_URL
// ) {
//   throw new Error("Missing required env vars. Check .env");
// }

const s3 = new S3Client({
  region: AWS_REGION,
  credentials: {
    accessKeyId: AWS_ACCESS_KEY_ID,
    secretAccessKey: AWS_SECRET_ACCESS_KEY,
  },
  // No endpoint here—this is *hardcoded to AWS S3*
});

const storage = multerS3({
  s3,
  bucket: AWS_BUCKET,
  // If your bucket uses Object Ownership "Bucket owner enforced", **remove** ACL:
  // acl: "public-read",
  contentType: multerS3.AUTO_CONTENT_TYPE,
  cacheControl: "public,max-age=31536000,immutable",
  key: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const now = new Date();
    const key = `${now.getUTCFullYear()}/${String(
      now.getUTCMonth() + 1
    ).padStart(2, "0")}/${String(now.getUTCDate()).padStart(
      2,
      "0"
    )}/${uuidv4()}${ext || ""}`;
    cb(null, key);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 1024 * 1024 * 500 }, // 500MB
});

module.exports = upload;







// const app = express();

// app.get("/health", (_, res) => res.json({ ok: true }));

// app.post("/upload", upload.single("file"), (req, res) => {
//   // multer-s3 adds file.key and file.location
//   const key = req.file.key;
//   const cleanUrl = `${PUBLIC_BASE_URL.replace(/\/+$/, "")}/${encodeURI(key)}`;
//   res.json({
//     ok: true,
//     bucket: AWS_BUCKET,
//     key,
//     url: cleanUrl, // store this in DB
//     // location: req.file.location, // raw S3 URL (optional to return)
//     contentType: req.file.mimetype,
//     size: req.file.size,
//   });
// });

// const PORT = process.env.PORT || 3000;
// app.listen(PORT, () =>
//   console.log(`Uploader listening on http://localhost:${PORT}`)
// );

// const multer = require("multer");
// const multerS3 = require("multer-s3");
// const { S3Client } = require("@aws-sdk/client-s3");
// const { v4: uuidv4 } = require("uuid");
// const path = require("path");
// const fs = require("fs");

// const {
//   AWS_REGION,
//   AWS_BUCKET,
//   AWS_ACCESS_KEY_ID,
//   AWS_SECRET_ACCESS_KEY,
//   PUBLIC_BASE_URL,
// } = require("../config/config");

// let upload;

// if (AWS_BUCKET) {
//   // =========================
//   // AWS S3 STORAGE
//   // =========================

//   const s3 = new S3Client({
//     region: AWS_REGION,
//     credentials: {
//       accessKeyId: AWS_ACCESS_KEY_ID,
//       secretAccessKey: AWS_SECRET_ACCESS_KEY,
//     },
//   });

//   const storage = multerS3({
//     s3,
//     bucket: AWS_BUCKET,
//     contentType: multerS3.AUTO_CONTENT_TYPE,
//     cacheControl: "public,max-age=31536000,immutable",

//     key: (req, file, cb) => {
//       const ext = path
//         .extname(file.originalname || "")
//         .toLowerCase();

//       const now = new Date();

//       const key = `${now.getUTCFullYear()}/${String(
//         now.getUTCMonth() + 1
//       ).padStart(2, "0")}/${String(now.getUTCDate()).padStart(
//         2,
//         "0"
//       )}/${uuidv4()}${ext || ""}`;

//       cb(null, key);
//     },
//   });

//   upload = multer({
//     storage,
//     limits: {
//       fileSize: 1024 * 1024 * 500,
//     },
//   });

//   console.log("📦 File storage: AWS S3");
// } else {
//   // =========================
//   // LOCAL STORAGE
//   // =========================

//   const uploadDir = path.join(process.cwd(), "uploads");

//   if (!fs.existsSync(uploadDir)) {
//     fs.mkdirSync(uploadDir, { recursive: true });
//   }

//   const storage = multer.diskStorage({
//     destination: (req, file, cb) => {
//       cb(null, uploadDir);
//     },

//     filename: (req, file, cb) => {
//       const ext = path
//         .extname(file.originalname || "")
//         .toLowerCase();

//       cb(null, `${uuidv4()}${ext}`);
//     },
//   });

//   upload = multer({
//     storage,
//     limits: {
//       fileSize: 1024 * 1024 * 500,
//     },
//   });

//   console.log("📁 File storage: Local uploads");
// }

// module.exports = upload;