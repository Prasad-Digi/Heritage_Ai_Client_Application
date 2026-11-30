const multer = require('multer');
const fs = require('fs');
const path = require('path');

const uploadDir = path.resolve(__dirname, '../../uploads/incidents');
fs.mkdirSync(uploadDir, { recursive: true });
const storage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, uploadDir);
  },
  filename(req, file, cb) {
    const safeName = path.basename(file.originalname || 'evidence').replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${safeName}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 100 * 1024 * 1024,
    fieldSize: 100 * 1024 * 1024,
  },
});

module.exports = upload;
