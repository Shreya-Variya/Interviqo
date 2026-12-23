const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const recordingsDirectory = path.join(__dirname, "../../storage/recordings");

// Ensure protected directory exists
if (!fs.existsSync(recordingsDirectory)) {
  fs.mkdirSync(recordingsDirectory, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, recordingsDirectory);
  },
  filename: (req, file, cb) => {
    const timestamp = Date.now();
    const randomHex = crypto.randomBytes(6).toString("hex");
    let ext = path.extname(file.originalname).toLowerCase();
    if (!ext || ext === ".") {
      ext = file.mimetype.includes("mp4") ? ".mp4" : ".webm";
    }
    cb(null, `recording_${timestamp}_${randomHex}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  const allowedExtensions = [".webm", ".mp4", ".mkv"];
  const allowedMimeTypes = [
    "video/webm",
    "video/mp4",
    "video/x-matroska",
    "application/octet-stream",
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=h264,opus",
  ];

  const ext = path.extname(file.originalname).toLowerCase();
  const mime = file.mimetype ? file.mimetype.toLowerCase() : "";

  const extMatch = allowedExtensions.includes(ext) || !ext;
  const mimeMatch = allowedMimeTypes.some((m) => mime.startsWith(m) || mime.includes("webm") || mime.includes("mp4"));

  if (extMatch && (mimeMatch || !mime)) {
    cb(null, true);
  } else {
    const error = new Error("Invalid recording format. Allowed formats: WebM, MP4, MKV.");
    error.statusCode = 400;
    cb(error, false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 250 * 1024 * 1024, // 250 MB
  },
});

/**
 * Middleware wrapper for recording upload catching Multer errors
 */
const uploadRecordingMiddleware = (req, res, next) => {
  upload.single("recording")(req, res, (err) => {
    if (err) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({
          success: false,
          message: "Recording file exceeds the maximum allowed size of 250MB",
        });
      }
      return res.status(err.statusCode || 400).json({
        success: false,
        message: err.message || "Failed to process interview recording upload",
      });
    }
    next();
  });
};

module.exports = {
  uploadRecording: uploadRecordingMiddleware,
  recordingsDirectory,
};
