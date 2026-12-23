const mongoose = require("mongoose");

const ANALYSIS_STATUSES = ["PENDING", "PROCESSING", "COMPLETED", "FAILED"];

const resumeAnalysisSchema = new mongoose.Schema(
  {
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Application",
      required: [true, "Application reference is required"],
      index: true,
      unique: true,
    },
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Job",
      required: [true, "Job reference is required"],
      index: true,
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: [true, "Company reference is required"],
      index: true,
    },
    candidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Candidate reference is required"],
      index: true,
    },
    status: {
      type: String,
      enum: {
        values: ANALYSIS_STATUSES,
        message: "Invalid analysis status",
      },
      default: "PENDING",
      index: true,
    },
    // Structured extraction from resume document
    extractedData: {
      candidateName: { type: String, default: "" },
      email: { type: String, default: "" },
      phone: { type: String, default: "" },
      location: { type: String, default: "" },
      links: [
        {
          label: { type: String, default: "" },
          url: { type: String, default: "" },
        },
      ],
      summary: { type: String, default: "" },
      skills: {
        technical: [{ type: String }],
        soft: [{ type: String }],
      },
      workExperience: [
        {
          company: { type: String, default: "" },
          role: { type: String, default: "" },
          duration: { type: String, default: "" },
          description: { type: String, default: "" },
          technologies: [{ type: String }],
        },
      ],
      education: [
        {
          institution: { type: String, default: "" },
          degree: { type: String, default: "" },
          fieldOfStudy: { type: String, default: "" },
          graduationYear: { type: String, default: "" },
        },
      ],
      certifications: [{ type: String }],
      projects: [
        {
          title: { type: String, default: "" },
          description: { type: String, default: "" },
          technologies: [{ type: String }],
          link: { type: String, default: "" },
        },
      ],
    },
    // In-depth AI Job-Match Analysis
    analysis: {
      overview: { type: String, default: "" },
      matchedSkills: [{ type: String }],
      missingSkills: [{ type: String }],
      experienceRelevance: {
        summary: { type: String, default: "" },
        relevanceLevel: {
          type: String,
          default: "",
        },
        yearsOfRelevantExperience: { type: String, default: "" },
        keyHighlights: [{ type: String }],
      },
      strengths: [{ type: String }],
      missingInformation: [{ type: String }],
      improvementSuggestions: [{ type: String }],
      interviewFocusAreas: [{ type: String }],
    },
    rawExtractedTextPreview: {
      type: String,
      default: "",
    },
    fileMetadata: {
      originalName: { type: String, default: "" },
      mimeType: { type: String, default: "" },
      size: { type: Number, default: 0 },
    },
    aiProvider: {
      type: String,
      default: "gemini",
    },
    aiModel: {
      type: String,
      default: "",
    },
    errorMessage: {
      type: String,
      default: null,
    },
    initiatedBy: {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      name: { type: String, default: "" },
      role: { type: String, default: "" },
    },
    startedAt: {
      type: Date,
      default: Date.now,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    failedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

resumeAnalysisSchema.index({ companyId: 1, status: 1 });
resumeAnalysisSchema.index({ jobId: 1, status: 1 });

module.exports = mongoose.model("ResumeAnalysis", resumeAnalysisSchema);
module.exports.ANALYSIS_STATUSES = ANALYSIS_STATUSES;
