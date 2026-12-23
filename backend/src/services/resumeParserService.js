const fs = require("fs");
const path = require("path");
const pdfParse = require("pdf-parse");
const mammoth = require("mammoth");

/**
 * Extract raw readable text from uploaded resume documents (PDF, DOCX)
 * Gracefully handles missing, corrupted, empty, or unsupported files.
 */
const extractTextFromResumeFile = async (filePath, options = {}) => {
  if (!filePath || typeof filePath !== "string") {
    const error = new Error("Resume file path is required");
    error.statusCode = 400;
    throw error;
  }

  if (!fs.existsSync(filePath)) {
    const error = new Error("Resume document file not found on server");
    error.statusCode = 404;
    throw error;
  }

  const stats = await fs.promises.stat(filePath);
  if (stats.size === 0) {
    const error = new Error("Resume document is empty (0 bytes)");
    error.statusCode = 400;
    throw error;
  }

  // Maximum parsing size: 10 MB
  if (stats.size > 10 * 1024 * 1024) {
    const error = new Error("Resume document exceeds the 10MB analysis limit");
    error.statusCode = 400;
    throw error;
  }

  const ext = path.extname(filePath).toLowerCase();
  const mimeType = options.mimeType || "";
  let extractedText = "";
  let pageCount = null;

  try {
    const fileBuffer = await fs.promises.readFile(filePath);

    if (ext === ".pdf" || mimeType === "application/pdf") {
      try {
        const uint8Array = new Uint8Array(fileBuffer);
        if (pdfParse && pdfParse.PDFParse) {
          const parser = new pdfParse.PDFParse(uint8Array);
          await parser.load();
          const result = await parser.getText();
          extractedText = typeof result === "string" ? result : (result?.text || "");
        } else if (typeof pdfParse === "function") {
          const pdfData = await pdfParse(fileBuffer);
          extractedText = pdfData.text || "";
          pageCount = pdfData.numpages || 1;
        } else {
          throw new Error("Unsupported PDF parser format");
        }
      } catch (pdfErr) {
        const error = new Error(
          "Unable to extract text from PDF resume. The file may be password-protected, encrypted, or corrupted."
        );
        error.statusCode = 400;
        throw error;
      }
    } else if (
      ext === ".docx" ||
      mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ) {
      try {
        const docxResult = await mammoth.extractRawText({ buffer: fileBuffer });
        extractedText = docxResult.value || "";
      } catch (docxErr) {
        const error = new Error(
          "Unable to extract text from DOCX resume. The document may be corrupted or malformed."
        );
        error.statusCode = 400;
        throw error;
      }
    } else if (ext === ".doc" || mimeType === "application/msword") {
      // Legacy binary .doc format fallback
      try {
        const docxResult = await mammoth.extractRawText({ buffer: fileBuffer });
        extractedText = docxResult.value || "";
      } catch (_) {
        const error = new Error(
          "Legacy .doc binary format is not supported for text extraction. Please re-upload resume in PDF or DOCX format."
        );
        error.statusCode = 400;
        throw error;
      }
    } else {
      const error = new Error(
        `Unsupported resume file format '${ext || "unknown"}'. Only PDF and DOCX files are supported.`
      );
      error.statusCode = 400;
      throw error;
    }
  } catch (readErr) {
    if (readErr.statusCode) throw readErr;
    const error = new Error(`Failed to read resume document: ${readErr.message}`);
    error.statusCode = 400;
    throw error;
  }

  // Normalize whitespace
  const cleanedText = extractedText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!cleanedText || cleanedText.length < 20) {
    const error = new Error(
      "The resume document does not contain sufficient readable text. It may contain scanned image-only content or be blank."
    );
    error.statusCode = 400;
    throw error;
  }

  return {
    text: cleanedText,
    pageCount,
    characterCount: cleanedText.length,
    fileSize: stats.size,
  };
};

module.exports = {
  extractTextFromResumeFile,
};
