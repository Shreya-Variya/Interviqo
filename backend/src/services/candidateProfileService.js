const path = require("path");
const fs = require("fs");
const mongoose = require("mongoose");
const User = require("../models/User");
const Application = require("../models/Application");
const { resumesDirectory } = require("../middleware/upload");

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

/**
 * Get candidate profile details by ID
 */
const getCandidateProfile = async ({ candidateId }) => {
  if (!isValidObjectId(candidateId)) {
    const error = new Error("Invalid candidate ID");
    error.statusCode = 400;
    throw error;
  }

  const user = await User.findById(candidateId).select("-password").lean();
  if (!user || user.role !== "CANDIDATE") {
    const error = new Error("Candidate profile not found");
    error.statusCode = 404;
    throw error;
  }

  return user;
};

/**
 * Update candidate profile fields
 */
const updateCandidateProfile = async ({ candidateId, updateData }) => {
  if (!isValidObjectId(candidateId)) {
    const error = new Error("Invalid candidate ID");
    error.statusCode = 400;
    throw error;
  }

  const user = await User.findById(candidateId);
  if (!user || user.role !== "CANDIDATE") {
    const error = new Error("Candidate not found");
    error.statusCode = 404;
    throw error;
  }

  // Update allowed fields
  if (updateData.firstName !== undefined) user.firstName = updateData.firstName.trim();
  if (updateData.lastName !== undefined) user.lastName = updateData.lastName.trim();
  if (updateData.phone !== undefined) user.phone = updateData.phone;
  if (updateData.location !== undefined) user.location = updateData.location;
  if (updateData.headline !== undefined) user.headline = updateData.headline;
  if (updateData.summary !== undefined) user.summary = updateData.summary;
  if (updateData.profileImage !== undefined) user.profileImage = updateData.profileImage;
  if (Array.isArray(updateData.skills)) user.skills = updateData.skills;
  if (Array.isArray(updateData.experience)) user.experience = updateData.experience;
  if (Array.isArray(updateData.education)) user.education = updateData.education;

  await user.save();

  return User.findById(candidateId).select("-password").lean();
};

/**
 * Get candidate's current resume metadata
 */
const getCandidateResume = async ({ candidateId }) => {
  if (!isValidObjectId(candidateId)) {
    const error = new Error("Invalid candidate ID");
    error.statusCode = 400;
    throw error;
  }

  const user = await User.findById(candidateId).select("role resume").lean();
  if (!user || user.role !== "CANDIDATE") {
    const error = new Error("Candidate not found");
    error.statusCode = 404;
    throw error;
  }

  const hasResume = Boolean(user.resume && user.resume.url);
  return {
    hasResume,
    resume: hasResume ? user.resume : null,
  };
};

/**
 * Upload or replace candidate's primary profile resume
 */
const uploadCandidateResume = async ({ candidateId, file }) => {
  if (!isValidObjectId(candidateId)) {
    const error = new Error("Invalid candidate ID");
    error.statusCode = 400;
    throw error;
  }

  if (!file) {
    const error = new Error("Please select a resume file to upload (PDF, DOC, or DOCX)");
    error.statusCode = 400;
    throw error;
  }

  const user = await User.findById(candidateId);
  if (!user || user.role !== "CANDIDATE") {
    const error = new Error("Candidate not found");
    error.statusCode = 404;
    throw error;
  }

  const oldResumeUrl = user.resume?.url;

  // Assign new resume
  user.resume = {
    url: `/uploads/resumes/${file.filename}`,
    originalName: file.originalname || "resume.pdf",
    mimeType: file.mimetype || "application/pdf",
    size: file.size || 0,
    uploadedAt: new Date(),
  };

  await user.save();

  // Safely clean up orphaned old file if not referenced by any job application
  if (oldResumeUrl && oldResumeUrl !== user.resume.url) {
    try {
      const isReferencedInApp = await Application.exists({ "resume.url": oldResumeUrl });
      if (!isReferencedInApp) {
        const oldFileName = path.basename(oldResumeUrl);
        const oldFilePath = path.join(resumesDirectory, oldFileName);
        if (fs.existsSync(oldFilePath)) {
          fs.unlinkSync(oldFilePath);
        }
      }
    } catch (cleanupErr) {
      console.warn("Could not clean up replaced resume file:", cleanupErr.message);
    }
  }

  return user.resume;
};

/**
 * Get candidate's own resume file path for secure downloading
 */
const getCandidateResumeFile = async ({ candidateId }) => {
  if (!isValidObjectId(candidateId)) {
    const error = new Error("Invalid candidate ID");
    error.statusCode = 400;
    throw error;
  }

  const user = await User.findById(candidateId).select("role resume").lean();
  if (!user || user.role !== "CANDIDATE") {
    const error = new Error("Candidate not found");
    error.statusCode = 404;
    throw error;
  }

  if (!user.resume || !user.resume.url) {
    const error = new Error("No resume has been uploaded yet");
    error.statusCode = 404;
    throw error;
  }

  const fileName = path.basename(user.resume.url);
  const filePath = path.join(resumesDirectory, fileName);

  if (!fs.existsSync(filePath)) {
    const error = new Error("Resume document file not found on server");
    error.statusCode = 404;
    throw error;
  }

  return {
    filePath,
    originalName: user.resume.originalName || "resume.pdf",
    mimeType: user.resume.mimeType || "application/pdf",
  };
};

/**
 * Get application resume file for authorized recruiter / admin downloading
 */
const getApplicationResumeFile = async ({ applicationId, companyId }) => {
  if (!isValidObjectId(applicationId)) {
    const error = new Error("Invalid application ID");
    error.statusCode = 400;
    throw error;
  }

  if (!isValidObjectId(companyId)) {
    const error = new Error("Invalid company ID");
    error.statusCode = 400;
    throw error;
  }

  const application = await Application.findOne({
    _id: applicationId,
    companyId: new mongoose.Types.ObjectId(companyId),
  })
    .select("resume")
    .lean();

  if (!application) {
    const error = new Error("Application not found");
    error.statusCode = 404;
    throw error;
  }

  if (!application.resume || !application.resume.url) {
    const error = new Error("No resume attached to this application");
    error.statusCode = 404;
    throw error;
  }

  const fileName = path.basename(application.resume.url);
  const filePath = path.join(resumesDirectory, fileName);

  if (!fs.existsSync(filePath)) {
    const error = new Error("Resume document file not found on server");
    error.statusCode = 404;
    throw error;
  }

  return {
    filePath,
    originalName: application.resume.originalName || "resume.pdf",
    mimeType: application.resume.mimeType || "application/pdf",
  };
};

module.exports = {
  getCandidateProfile,
  updateCandidateProfile,
  getCandidateResume,
  uploadCandidateResume,
  getCandidateResumeFile,
  getApplicationResumeFile,
};
