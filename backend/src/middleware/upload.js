const multer = require("multer");
const path = require("path");
const fs = require("fs");

const resumesDirectory = path.join(__dirname, "../../uploads/resumes");

// Ensure directory exists
if (!fs.existsSync(resumesDirectory)) {
  fs.mkdirSync(resumesDirectory, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, resumesDirectory);
  },
  filename: (req, file, cb) => {
    const timestamp = Date.now();
    const sanitizedName = file.originalname.replace(/[^a-zA-Z0-9.-]/g, "_");
    cb(null, `resume_${timestamp}_${sanitizedName}`);
  },
});

const fileFilter = (req, file, cb) => {
  const allowedExtensions = [".pdf", ".doc", ".docx"];
  const allowedMimeTypes = [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ];

  const ext = path.extname(file.originalname).toLowerCase();
  const mime = file.mimetype;

  if (allowedExtensions.includes(ext) && allowedMimeTypes.includes(mime)) {
    cb(null, true);
  } else {
    const error = new Error("Invalid file format. Only PDF, DOC, and DOCX resumes are allowed.");
    error.statusCode = 400;
    cb(error, false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
});

/**
 * Middleware wrapper for single resume upload that catches Multer errors
 */
const uploadResume = (req, res, next) => {
  upload.single("resume")(req, res, (err) => {
    if (err) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({
          success: false,
          message: "Resume file size exceeds the allowed 5MB limit",
        });
      }
      return res.status(err.statusCode || 400).json({
        success: false,
        message: err.message || "Failed to process resume upload",
      });
    }
    next();
  });
};

module.exports = {
  uploadResume,
  resumesDirectory,
};
