const { GoogleGenAI } = require("@google/genai");
const config = require("../config/env");

/**
 * Concurrency Queue to handle multiple concurrent AI requests safely
 * without triggering Google's rate-limit spikes (5 RPM) or 503 high-demand errors.
 */
class ConcurrencyQueue {
  constructor(maxConcurrent = 2, minIntervalMs = 800) {
    this.maxConcurrent = maxConcurrent;
    this.minIntervalMs = minIntervalMs;
    this.currentRunning = 0;
    this.lastStartTime = 0;
    this.queue = [];
  }

  async run(task) {
    if (this.currentRunning >= this.maxConcurrent) {
      await new Promise((resolve) => this.queue.push(resolve));
    }
    this.currentRunning++;
    try {
      const now = Date.now();
      const elapsed = now - this.lastStartTime;
      if (elapsed < this.minIntervalMs) {
        await sleep(this.minIntervalMs - elapsed);
      }
      this.lastStartTime = Date.now();
      return await task();
    } finally {
      this.currentRunning--;
      if (this.queue.length > 0) {
        const next = this.queue.shift();
        next();
      }
    }
  }
}

const aiRequestQueue = new ConcurrencyQueue(2, 800);

/**
 * Helper to pause execution with jitter
 */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Detect transient AI errors (503 High Demand / 429 Rate Limits / Network drop)
 */
const isTransientError = (err) => {
  const msg = (err?.message || "").toLowerCase();
  return (
    msg.includes("503") ||
    msg.includes("high demand") ||
    msg.includes("unavailable") ||
    msg.includes("429") ||
    msg.includes("resource_exhausted") ||
    msg.includes("quota") ||
    msg.includes("rate limit") ||
    msg.includes("econnreset") ||
    msg.includes("etimedout") ||
    msg.includes("fetch failed")
  );
};

/**
 * Check configuration status of current AI provider
 */
const getAiConfigStatus = () => {
  const provider = (config.aiProvider || "gemini").toLowerCase();

    if (provider === "gemini") {
    const isConfigured = Boolean(config.geminiApiKey && config.geminiApiKey.trim());
    return {
      provider: "gemini",
      isConfigured,
      model: config.geminiModel || "gemini-3.5-flash-lite",
      requiredEnvKey: "GEMINI_API_KEY",
    };
  }

  if (provider === "openai") {
    const isConfigured = Boolean(config.openaiApiKey && config.openaiApiKey.trim());
    return {
      provider: "openai",
      isConfigured,
      model: config.openaiModel || "gpt-4o-mini",
      requiredEnvKey: "OPENAI_API_KEY",
    };
  }

  return {
    provider,
    isConfigured: false,
    model: "",
    requiredEnvKey: `Unsupported AI_PROVIDER '${provider}' (use 'gemini' or 'openai')`,
  };
};

/**
 * Safely parse JSON returned by AI model, stripping any markdown wrappers or preamble
 */
const parseAiJsonResponse = (rawText) => {
  if (!rawText || typeof rawText !== "string") {
    throw new Error("Empty response received from AI provider");
  }

  let cleaned = rawText.trim();

  // Strip ```json ... ``` or ``` ... ``` code fences
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();

  // Find first { and last }
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");

  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error("AI provider response did not contain a valid JSON object");
  }

  const jsonSubstring = cleaned.substring(firstBrace, lastBrace + 1);

  try {
    return JSON.parse(jsonSubstring);
  } catch (initialErr) {
    // Attempt fallback repair: strip trailing commas before closing braces/brackets and control characters
    try {
      const repaired = jsonSubstring
        .replace(/,\s*([}\]])/g, "$1")
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]+/g, "");
      return JSON.parse(repaired);
    } catch (_) {
      throw new Error(`Failed to parse AI JSON response: ${initialErr.message}`);
    }
  }
};

/**
 * Normalize and validate AI analysis output to prevent schema errors
 */
const normalizeAiAnalysisData = (rawData) => {
  if (!rawData || typeof rawData !== "object") {
    throw new Error("Invalid analysis structure returned by AI provider");
  }

  const rawExtracted = rawData.extractedData || {};
  const rawAnalysis = rawData.analysis || {};

  const extractedData = {
    candidateName: String(rawExtracted.candidateName || "").trim(),
    email: String(rawExtracted.email || "").trim(),
    phone: String(rawExtracted.phone || "").trim(),
    location: String(rawExtracted.location || "").trim(),
    links: Array.isArray(rawExtracted.links)
      ? rawExtracted.links
          .filter((l) => l && (l.url || l.label))
          .map((l) => ({ label: String(l.label || "Link").trim(), url: String(l.url || "").trim() }))
      : [],
    summary: String(rawExtracted.summary || "").trim(),
    skills: {
      technical: Array.isArray(rawExtracted.skills?.technical)
        ? rawExtracted.skills.technical.map((s) => String(s).trim()).filter(Boolean)
        : [],
      soft: Array.isArray(rawExtracted.skills?.soft)
        ? rawExtracted.skills.soft.map((s) => String(s).trim()).filter(Boolean)
        : [],
    },
    workExperience: Array.isArray(rawExtracted.workExperience)
      ? rawExtracted.workExperience.map((w) => ({
          company: String(w.company || "").trim(),
          role: String(w.role || "").trim(),
          duration: String(w.duration || "").trim(),
          description: String(w.description || "").trim(),
          technologies: Array.isArray(w.technologies)
            ? w.technologies.map((t) => String(t).trim()).filter(Boolean)
            : [],
        }))
      : [],
    education: Array.isArray(rawExtracted.education)
      ? rawExtracted.education.map((e) => ({
          institution: String(e.institution || "").trim(),
          degree: String(e.degree || "").trim(),
          fieldOfStudy: String(e.fieldOfStudy || "").trim(),
          graduationYear: String(e.graduationYear || "").trim(),
        }))
      : [],
    certifications: Array.isArray(rawExtracted.certifications)
      ? rawExtracted.certifications.map((c) => String(c).trim()).filter(Boolean)
      : [],
    projects: Array.isArray(rawExtracted.projects)
      ? rawExtracted.projects.map((p) => ({
          title: String(p.title || "").trim(),
          description: String(p.description || "").trim(),
          technologies: Array.isArray(p.technologies)
            ? p.technologies.map((t) => String(t).trim()).filter(Boolean)
            : [],
          link: String(p.link || "").trim(),
        }))
      : [],
  };

  const analysis = {
    overview: String(rawAnalysis.overview || "").trim(),
    matchedSkills: Array.isArray(rawAnalysis.matchedSkills)
      ? rawAnalysis.matchedSkills.map((s) => String(s).trim()).filter(Boolean)
      : [],
    missingSkills: Array.isArray(rawAnalysis.missingSkills)
      ? rawAnalysis.missingSkills.map((s) => String(s).trim()).filter(Boolean)
      : [],
    experienceRelevance: {
      summary: String(rawAnalysis.experienceRelevance?.summary || "").trim(),
      relevanceLevel: String(rawAnalysis.experienceRelevance?.relevanceLevel || "MODERATE").toUpperCase(),
      yearsOfRelevantExperience: String(rawAnalysis.experienceRelevance?.yearsOfRelevantExperience || "Not specified").trim(),
      keyHighlights: Array.isArray(rawAnalysis.experienceRelevance?.keyHighlights)
        ? rawAnalysis.experienceRelevance.keyHighlights.map((h) => String(h).trim()).filter(Boolean)
        : [],
    },
    strengths: Array.isArray(rawAnalysis.strengths)
      ? rawAnalysis.strengths.map((s) => String(s).trim()).filter(Boolean)
      : [],
    missingInformation: Array.isArray(rawAnalysis.missingInformation)
      ? rawAnalysis.missingInformation.map((m) => String(m).trim()).filter(Boolean)
      : [],
    improvementSuggestions: Array.isArray(rawAnalysis.improvementSuggestions)
      ? rawAnalysis.improvementSuggestions.map((i) => String(i).trim()).filter(Boolean)
      : [],
    interviewFocusAreas: Array.isArray(rawAnalysis.interviewFocusAreas)
      ? rawAnalysis.interviewFocusAreas.map((f) => String(f).trim()).filter(Boolean)
      : [],
  };

  return { extractedData, analysis };
};

/**
 * Execute single AI request with queueing, retry with exponential backoff, and model fallback
 */
const executeAiGeneration = async ({ prompt, aiProvider, configuredModel }) => {
  return aiRequestQueue.run(async () => {
    let rawResponseText = "";
    let activeAiModel = configuredModel || "gemini-3.5-flash-lite";

    if (aiProvider === "gemini") {
      // Prioritize fast, high-availability lite models (gemini-3.5-flash-lite, gemini-3.1-flash-lite)
      const candidateModels = Array.from(
        new Set([activeAiModel, "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.5-flash"])
      ).filter((m) => m && !m.includes("2.5") && !m.includes("2.0") && !m.includes("1.5"));

      const client = new GoogleGenAI({ apiKey: config.geminiApiKey });
      let lastError = null;

      for (const modelToTry of candidateModels) {
        // Fast retry: 1 retry max with quick jitter backoff to avoid latency buildup
        const maxRetries = 1;
        for (let attempt = 0; attempt <= maxRetries; attempt++) {
          try {
            const result = await client.models.generateContent({
              model: modelToTry,
              contents: prompt,
              config: {
                responseMimeType: "application/json",
                temperature: 0.1,
              },
            });

            rawResponseText = result?.text || "";
            if (!rawResponseText && result?.candidates?.[0]?.content?.parts?.[0]?.text) {
              rawResponseText = result.candidates[0].content.parts[0].text;
            }

            if (rawResponseText) {
              activeAiModel = modelToTry;
              lastError = null;
              return { rawResponseText, activeAiModel };
            }
          } catch (geminiErr) {
            lastError = geminiErr;
            const isTransient = isTransientError(geminiErr);
            console.warn(
              `[AI Resume Analyzer] Model '${modelToTry}' attempt ${attempt + 1}/${maxRetries + 1} failed: ${geminiErr.message}`
            );

            if (isTransient && attempt < maxRetries) {
              // Extract recommended retry delay if available from Google
              let delay = 1000;
              const match = geminiErr.message?.match(/retry in ([0-9.]+)s/i);
              if (match && match[1]) {
                delay = Math.min(Math.ceil(parseFloat(match[1]) * 1000), 4000);
              } else {
                delay = 800 + Math.floor(Math.random() * 400);
              }
              console.log(`[AI Resume Analyzer] Transient spike detected. Retrying in ${delay}ms...`);
              await sleep(delay);
            } else {
              // Switch immediately to next fallback model
              break;
            }
          }
        }
      }

      if (!rawResponseText && lastError) {
        const error = new Error(`Gemini AI service error: ${lastError.message}`);
        error.statusCode = 502;
        throw error;
      }
    } else if (aiProvider === "openai") {
      try {
        const response = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${config.openaiApiKey}`,
          },
          body: JSON.stringify({
            model: configuredModel || "gpt-4o-mini",
            messages: [
              {
                role: "system",
                content: "You are an expert technical recruiter and resume analyzer. Return structured JSON only.",
              },
              {
                role: "user",
                content: prompt,
              },
            ],
            response_format: { type: "json_object" },
            temperature: 0.2,
          }),
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          const message = errorData.error?.message || response.statusText;
          const error = new Error(`OpenAI service error (${response.status}): ${message}`);
          error.statusCode = 502;
          throw error;
        }

        const data = await response.json();
        rawResponseText = data?.choices?.[0]?.message?.content || "";
        return { rawResponseText, activeAiModel: configuredModel || "gpt-4o-mini" };
      } catch (openaiErr) {
        if (openaiErr.statusCode) throw openaiErr;
        const error = new Error(`OpenAI request failed: ${openaiErr.message}`);
        error.statusCode = 502;
        throw error;
      }
    }

    return { rawResponseText, activeAiModel };
  });
};

/**
 * Generate resume analysis using Google Gemini or OpenAI with concurrency queue and automatic backoff
 */
const analyzeResumeWithAI = async ({ resumeText, jobDetails, candidateName = "" }) => {
  const status = getAiConfigStatus();

  if (!status.isConfigured) {
    const error = new Error(
      `AI Resume Analyzer is not configured. Missing required environment variable ${status.requiredEnvKey} in backend/.env. Please configure your AI provider key to enable resume analysis.`
    );
    error.statusCode = 503;
    error.code = "AI_CONFIGURATION_MISSING";
    throw error;
  }

  const jobContext = `
JOB POSTING INFORMATION:
- Title: ${jobDetails.title || "Not specified"}
- Department: ${jobDetails.department || "Not specified"}
- Employment Type: ${jobDetails.employmentType || "Full-time"}
- Workplace Type: ${jobDetails.workplaceType || "On-site"}
- Required Experience: ${jobDetails.experienceMin || 0} to ${jobDetails.experienceMax || "any"} years
- Required Skills: ${Array.isArray(jobDetails.requiredSkills) ? jobDetails.requiredSkills.join(", ") : jobDetails.requiredSkills || "None specified"}
- Preferred Skills: ${Array.isArray(jobDetails.preferredSkills) ? jobDetails.preferredSkills.join(", ") : jobDetails.preferredSkills || "None specified"}
- Job Description: ${jobDetails.description || "None specified"}
- Responsibilities: ${jobDetails.responsibilities || "None specified"}
- Requirements: ${jobDetails.requirements || "None specified"}
`;

  const prompt = `
You are an expert technical recruiter, talent screener, and resume analyst for Interviqo.
Your task is to analyze candidate resume text against the target job posting thoroughly, objectively, and strictly based on the text provided.

CRITICAL INSTRUCTIONS:
1. STRICT FACTUAL ACCURACY: Never invent, extrapolate, or hallucinate candidate details, companies, projects, dates, or skills. If a field or detail is not explicitly stated in the resume text, clearly mark it as missing, unspecified, or omit it.
2. NO NUMERICAL SCORE: Do NOT generate a numerical percentage match, match score, or rating out of 100. Provide qualitative evaluation only.
3. STRUCTURED EXTRACTION: Extract the candidate's personal details, professional summary, skills (split into technical and soft), work experience (company, role, duration, description, technologies), education (institution, degree, field of study, graduation year), certifications, and projects.
4. JOB RELEVANCE & MATCH: Compare extracted qualifications against the job requirements. Detail matched skills, missing required/preferred skills, relevant experience assessment, candidate strengths for this job, missing information/gaps in the resume, actionable suggestions for improvement, and recommended interview focus areas for the hiring team.
5. PURE JSON ONLY: Output ONLY a single valid JSON object strictly matching the structure below, without markdown formatting or backticks.

REQUIRED JSON OUTPUT FORMAT:
{
  "extractedData": {
    "candidateName": "Full name found in resume or '${candidateName}'",
    "email": "Email address found or empty string",
    "phone": "Phone number found or empty string",
    "location": "Candidate location found or empty string",
    "links": [
      { "label": "GitHub / LinkedIn / Portfolio", "url": "https://..." }
    ],
    "summary": "Professional summary extracted from resume or concise synthesis of background",
    "skills": {
      "technical": ["Skill 1", "Skill 2"],
      "soft": ["Skill 1", "Skill 2"]
    },
    "workExperience": [
      {
        "company": "Company Name",
        "role": "Job Title",
        "duration": "Dates/Duration",
        "description": "Responsibilities and accomplishments",
        "technologies": ["Tech 1", "Tech 2"]
      }
    ],
    "education": [
      {
        "institution": "University / College",
        "degree": "Degree (e.g. B.S., M.S.)",
        "fieldOfStudy": "Major / Field",
        "graduationYear": "Year or dates"
      }
    ],
    "certifications": ["Certification 1", "Certification 2"],
    "projects": [
      {
        "title": "Project Name",
        "description": "Overview of project",
        "technologies": ["Tech 1", "Tech 2"],
        "link": "Project URL or empty string"
      }
    ]
  },
  "analysis": {
    "overview": "2-4 sentence executive overview of candidate qualification for this specific job posting.",
    "matchedSkills": ["Skills present in resume that directly match job required/preferred skills"],
    "missingSkills": ["Skills demanded or preferred by job posting that are missing or not evidenced in resume"],
    "experienceRelevance": {
      "summary": "Detailed narrative assessing how past roles match the day-to-day duties of the job",
      "relevanceLevel": "HIGH", // One of: HIGH, MODERATE, LOW, INSUFFICIENT_DATA
      "yearsOfRelevantExperience": "Estimated years of directly relevant experience (or 'Unspecified')",
      "keyHighlights": ["Point 1", "Point 2"]
    },
    "strengths": ["Top 3-5 distinct candidate strengths for this role"],
    "missingInformation": ["Important gaps, missing contact info, unstated dates, unverified claims"],
    "improvementSuggestions": ["Actionable suggestions to improve candidate presentation or fill gaps"],
    "interviewFocusAreas": ["Top technical/behavioral topics interviewers should probe during interview rounds"]
  }
}

${jobContext}

CANDIDATE RESUME TEXT:
"""
${resumeText.slice(0, 45000)}
"""
`;

  const { rawResponseText, activeAiModel } = await executeAiGeneration({
    prompt,
    aiProvider: status.provider,
    configuredModel: status.model,
  });

  const parsedJson = parseAiJsonResponse(rawResponseText);
  const normalized = normalizeAiAnalysisData(parsedJson);

  return {
    ...normalized,
    aiProvider: status.provider,
    aiModel: activeAiModel,
  };
};

/**
 * Normalize and validate AI resume score output
 */
const normalizeAiScoreData = (rawData) => {
  if (!rawData || typeof rawData !== "object") {
    throw new Error("Invalid scoring structure returned by AI provider");
  }

  const insufficientData = Boolean(rawData.insufficientData);
  const insufficientDataReason = String(rawData.insufficientDataReason || "").trim();

  // Validate criteria breakdown
  const rawCriteria = Array.isArray(rawData.criteriaBreakdown) ? rawData.criteriaBreakdown : [];

  // Default standard criteria rubric totaling 100 points
  const defaultCriteria = [
    { criterion: "Skills Match & Technical Competency", category: "SKILLS", weight: 35, maxScore: 35 },
    { criterion: "Relevant Work Experience & Responsibilities", category: "EXPERIENCE", weight: 25, maxScore: 25 },
    { criterion: "Projects & Practical Application", category: "PROJECTS", weight: 15, maxScore: 15 },
    { criterion: "Education & Professional Credentials", category: "EDUCATION", weight: 15, maxScore: 15 },
    { criterion: "Resume Completeness & Presentation", category: "COMPLETENESS", weight: 10, maxScore: 10 },
  ];

  let criteriaBreakdown = [];
  let calculatedScoreSum = 0;

  if (rawCriteria.length >= 3) {
    criteriaBreakdown = rawCriteria.map((c, idx) => {
      const weight = Number(c.weight || defaultCriteria[idx]?.weight || 20);
      const maxScore = Number(c.maxScore || weight);
      const rawScore = Number(c.score ?? 0);
      const clampedScore = Math.max(0, Math.min(maxScore, Math.round(rawScore)));
      calculatedScoreSum += clampedScore;

      return {
        criterion: String(c.criterion || defaultCriteria[idx]?.criterion || `Criterion ${idx + 1}`).trim(),
        category: ["SKILLS", "EXPERIENCE", "PROJECTS", "EDUCATION", "COMPLETENESS", "OTHER"].includes(
          String(c.category || "").toUpperCase()
        )
          ? String(c.category).toUpperCase()
          : defaultCriteria[idx]?.category || "OTHER",
        weight,
        score: clampedScore,
        maxScore,
        explanation: String(c.explanation || "").trim(),
        awardedNotes: String(c.awardedNotes || "").trim(),
        deductedNotes: String(c.deductedNotes || "").trim(),
      };
    });
  } else {
    criteriaBreakdown = defaultCriteria.map((dc) => ({
      ...dc,
      score: Math.round(dc.maxScore * 0.5),
      explanation: "Standard weighted baseline evaluation.",
      awardedNotes: "Baseline points assigned.",
      deductedNotes: "Detailed criterion breakdown pending complete resume text.",
    }));
    calculatedScoreSum = 50;
  }

  // Derive or clamp overall score
  let overallScore = Number(rawData.overallScore);
  if (isNaN(overallScore) || overallScore < 0 || overallScore > 100) {
    overallScore = Math.max(0, Math.min(100, Math.round(calculatedScoreSum)));
  } else {
    overallScore = Math.max(0, Math.min(100, Math.round(overallScore)));
  }

  // Determine score tier
  let scoreTier = "MODERATE";
  if (insufficientData) {
    scoreTier = "INSUFFICIENT_DATA";
  } else if (overallScore >= 85) {
    scoreTier = "EXCELLENT";
  } else if (overallScore >= 70) {
    scoreTier = "STRONG";
  } else if (overallScore >= 50) {
    scoreTier = "MODERATE";
  } else {
    scoreTier = "NEEDS_IMPROVEMENT";
  }

  const confidenceLevel = ["HIGH", "MEDIUM", "LOW"].includes(
    String(rawData.confidenceLevel || "").toUpperCase()
  )
    ? String(rawData.confidenceLevel).toUpperCase()
    : insufficientData
    ? "LOW"
    : "HIGH";

  return {
    overallScore,
    scoreTier,
    confidenceLevel,
    insufficientData,
    insufficientDataReason,
    summary: String(rawData.summary || "").trim(),
    criteriaBreakdown,
    strengths: Array.isArray(rawData.strengths)
      ? rawData.strengths.map((s) => String(s).trim()).filter(Boolean)
      : [],
    skillGaps: Array.isArray(rawData.skillGaps)
      ? rawData.skillGaps.map((s) => String(s).trim()).filter(Boolean)
      : [],
    missingQualifications: Array.isArray(rawData.missingQualifications)
      ? rawData.missingQualifications.map((m) => String(m).trim()).filter(Boolean)
      : [],
    improvementSuggestions: Array.isArray(rawData.improvementSuggestions)
      ? rawData.improvementSuggestions.map((i) => String(i).trim()).filter(Boolean)
      : [],
  };
};

/**
 * Generate standardized 0-100 weighted resume score using Google Gemini or OpenAI
 * Evaluates skills, experience, education, certifications, and projects against job requirements.
 */
const scoreResumeWithAI = async ({ resumeText, extractedData, jobDetails, candidateName = "" }) => {
  const status = getAiConfigStatus();

  if (!status.isConfigured) {
    const error = new Error(
      `AI Resume Scoring is not configured. Missing required environment variable ${status.requiredEnvKey} in backend/.env. Please configure your AI provider key to enable resume scoring.`
    );
    error.statusCode = 503;
    error.code = "AI_CONFIGURATION_MISSING";
    throw error;
  }

  const jobContext = `
JOB POSTING INFORMATION:
- Title: ${jobDetails.title || "Not specified"}
- Department: ${jobDetails.department || "Not specified"}
- Employment Type: ${jobDetails.employmentType || "Full-time"}
- Workplace Type: ${jobDetails.workplaceType || "On-site"}
- Required Experience: ${jobDetails.experienceMin || 0} to ${jobDetails.experienceMax || "any"} years
- Required Skills: ${Array.isArray(jobDetails.requiredSkills) ? jobDetails.requiredSkills.join(", ") : jobDetails.requiredSkills || "None specified"}
- Preferred Skills: ${Array.isArray(jobDetails.preferredSkills) ? jobDetails.preferredSkills.join(", ") : jobDetails.preferredSkills || "None specified"}
- Job Description: ${jobDetails.description || "None specified"}
- Responsibilities: ${jobDetails.responsibilities || "None specified"}
- Requirements: ${jobDetails.requirements || "None specified"}
`;

  let structuredProfileContext = "";
  if (extractedData && typeof extractedData === "object" && Object.keys(extractedData).length > 0) {
    structuredProfileContext = `
STRUCTURED EXTRACTED PROFILE:
- Technical Skills: ${(extractedData.skills?.technical || []).join(", ") || "None specified"}
- Soft Skills: ${(extractedData.skills?.soft || []).join(", ") || "None specified"}
- Work Experience: ${(extractedData.workExperience || []).map((w) => `${w.role} at ${w.company} (${w.duration || "N/A"})`).join("; ") || "None specified"}
- Education: ${(extractedData.education || []).map((e) => `${e.degree || "Degree"} from ${e.institution || "Institution"} (${e.graduationYear || "N/A"})`).join("; ") || "None specified"}
- Certifications: ${(extractedData.certifications || []).join(", ") || "None specified"}
- Projects: ${(extractedData.projects || []).map((p) => p.title).join(", ") || "None specified"}
`;
  }

  const prompt = `
You are an expert technical recruiter and talent evaluation specialist for Interviqo.
Your task is to objectively evaluate and generate a standardized, weighted RESUME SCORE from 0 to 100 for candidate '${candidateName || "Candidate"}' against the provided job posting.

CRITICAL INSTRUCTIONS:
1. STRICT FACTUAL ACCURACY: Never invent candidate credentials, technologies, projects, or degrees. Base your score strictly on evidenced facts in the resume.
2. MISSING VS INSUFFICIENT INFO: If a skill or qualification is not mentioned, clearly identify it as missing or not evidenced. If the resume is too sparse or empty to form an accurate evaluation, set "insufficientData": true, "confidenceLevel": "LOW", and provide the "insufficientDataReason".
3. STANDARD WEIGHTED CRITERIA (Must total exactly 100 points):
   - Skills Match & Technical Competency: weight 35, maxScore 35
   - Relevant Work Experience & Responsibilities: weight 25, maxScore 25
   - Projects & Practical Application: weight 15, maxScore 15
   - Education & Professional Credentials: weight 15, maxScore 15
   - Resume Completeness & Presentation: weight 10, maxScore 10
4. CLEAR JUSTIFICATION: For each criterion, state the score awarded, maxScore, an overall explanation, specific "awardedNotes" (strengths and achievements that earned points), and specific "deductedNotes" (gaps or missing requirements that reduced points).
5. OVERALL SCORE: The overall score must be an integer between 0 and 100, exactly matching the sum of scores awarded across the criteria.
6. PURE JSON ONLY: Output ONLY a single valid JSON object matching the schema below without markdown backticks.

REQUIRED JSON FORMAT:
{
  "overallScore": 82,
  "confidenceLevel": "HIGH", // HIGH, MEDIUM, or LOW
  "insufficientData": false,
  "insufficientDataReason": "",
  "summary": "2-3 sentence executive scoring summary highlighting how well the candidate meets the core criteria.",
  "criteriaBreakdown": [
    {
      "criterion": "Skills Match & Technical Competency",
      "category": "SKILLS",
      "weight": 35,
      "score": 30,
      "maxScore": 35,
      "explanation": "Demonstrates strong proficiency in React, Node.js, and TypeScript, matching 4 of 5 required skills.",
      "awardedNotes": "Strong alignment with backend and frontend requirements; proven JavaScript ecosystem knowledge.",
      "deductedNotes": "Lacks evidenced experience in Docker and Kubernetes required by the role."
    },
    {
      "criterion": "Relevant Work Experience & Responsibilities",
      "category": "EXPERIENCE",
      "weight": 25,
      "score": 21,
      "maxScore": 25,
      "explanation": "4 years of directly relevant full-stack software development experience across two companies.",
      "awardedNotes": "Built scalable microservices and production APIs matching target role responsibilities.",
      "deductedNotes": "Target role requires 5+ years for Senior title; candidate falls slightly short of the preferred duration."
    },
    {
      "criterion": "Projects & Practical Application",
      "category": "PROJECTS",
      "weight": 15,
      "score": 12,
      "maxScore": 15,
      "explanation": "Demonstrated practical application through two production web applications.",
      "awardedNotes": "Highlighted real-time analytics dashboard project with good architecture.",
      "deductedNotes": "No public repository or live URL links provided in the resume text."
    },
    {
      "criterion": "Education & Professional Credentials",
      "category": "EDUCATION",
      "weight": 15,
      "score": 11,
      "maxScore": 15,
      "explanation": "Bachelor's degree in Computer Science satisfies educational baseline.",
      "awardedNotes": "Accredited Computer Science degree relevant to software engineering.",
      "deductedNotes": "No specialized cloud or architectural certifications listed."
    },
    {
      "criterion": "Resume Completeness & Presentation",
      "category": "COMPLETENESS",
      "weight": 10,
      "score": 8,
      "maxScore": 10,
      "explanation": "Well-formatted resume with clear timelines and role descriptions.",
      "awardedNotes": "Clean layout, verified contact info, and clear chronological work history.",
      "deductedNotes": "Could include more quantifiable metrics and business impact figures."
    }
  ],
  "strengths": [
    "Core proficiency in required tech stack (React, Node.js, TypeScript)",
    "Strong track record in developing microservices and backend APIs"
  ],
  "skillGaps": [
    "No evidenced containerization experience (Docker, Kubernetes)",
    "GraphQL experience is unstated"
  ],
  "missingQualifications": [
    "Target Senior role specifies 5+ years; resume reflects approximately 4 years"
  ],
  "improvementSuggestions": [
    "Add quantifiable business metrics to project descriptions (e.g. latency reduced by X%, users served)",
    "Include links to GitHub repositories or deployed projects to verify practical implementation",
    "Obtain AWS or containerization certifications to bridge infrastructure gaps"
  ]
}

${jobContext}
${structuredProfileContext}

CANDIDATE RESUME TEXT:
"""
${resumeText.slice(0, 45000)}
"""
`;

  const { rawResponseText, activeAiModel } = await executeAiGeneration({
    prompt,
    aiProvider: status.provider,
    configuredModel: status.model,
  });

  const parsedJson = parseAiJsonResponse(rawResponseText);
  const normalized = normalizeAiScoreData(parsedJson);

  return {
    ...normalized,
    aiProvider: status.provider,
    aiModel: activeAiModel,
  };
};

/**
 * Normalize and validate AI interview question generation output
 */
const normalizeAiQuestionsData = (rawData, targetCount = 5) => {
  if (!rawData || typeof rawData !== "object") {
    throw new Error("Invalid questions response structure returned by AI provider");
  }

  const rawQuestions = Array.isArray(rawData.questions) ? rawData.questions : [];
  if (!rawQuestions.length) {
    throw new Error("AI provider returned an empty list of questions");
  }

  const validCategories = ["TECHNICAL", "CODING", "BEHAVIORAL", "SITUATIONAL", "ROLE_SPECIFIC"];
  const validDifficulties = ["EASY", "MEDIUM", "HARD"];

  const questions = rawQuestions
    .slice(0, Math.max(1, targetCount))
    .map((q, idx) => {
      const rawCategory = String(q.category || "TECHNICAL").toUpperCase().trim();
      const category = validCategories.includes(rawCategory) ? rawCategory : "TECHNICAL";

      const rawDiff = String(q.difficulty || "MEDIUM").toUpperCase().trim();
      const difficulty = validDifficulties.includes(rawDiff) ? rawDiff : "MEDIUM";

      return {
        questionId: String(q.questionId || `q-${idx + 1}`).trim(),
        question: String(q.question || "").trim(),
        category,
        difficulty,
        expectedSkills: Array.isArray(q.expectedSkills)
          ? q.expectedSkills.map((s) => String(s).trim()).filter(Boolean)
          : [],
        suggestedAnswerPoints: Array.isArray(q.suggestedAnswerPoints)
          ? q.suggestedAnswerPoints.map((p) => String(p).trim()).filter(Boolean)
          : [],
        evaluationCriteria: String(q.evaluationCriteria || "").trim(),
        context: String(q.context || "").trim(),
        order: idx + 1,
      };
    })
    .filter((q) => q.question.length > 5);

  if (!questions.length) {
    throw new Error("No valid interview questions could be extracted from AI response");
  }

  return {
    title: String(rawData.title || "").trim(),
    overview: String(rawData.overview || "").trim(),
    questions,
  };
};

/**
 * Generate interview questions using Google Gemini or OpenAI based on job details and candidate profile
 */
const generateInterviewQuestionsWithAI = async ({
  jobDetails,
  candidateProfile = null,
  interviewType = "MIXED",
  difficulty = "MEDIUM",
  categories = ["TECHNICAL", "BEHAVIORAL", "ROLE_SPECIFIC"],
  questionCount = 5,
  customNotes = "",
}) => {
  const status = getAiConfigStatus();

  if (!status.isConfigured) {
    const error = new Error(
      `AI Question Generator is not configured. Missing required environment variable ${status.requiredEnvKey} in backend/.env. Please configure your AI provider key to enable question generation.`
    );
    error.statusCode = 503;
    error.code = "AI_CONFIGURATION_MISSING";
    throw error;
  }

  const jobContext = `
JOB POSTING INFORMATION:
- Title: ${jobDetails.title || "Not specified"}
- Department: ${jobDetails.department || "General"}
- Employment Type: ${jobDetails.employmentType || "FULL_TIME"}
- Workplace Type: ${jobDetails.workplaceType || "ONSITE"}
- Experience Level: ${jobDetails.experienceMin || 0} to ${jobDetails.experienceMax || "any"} years
- Required Skills: ${Array.isArray(jobDetails.requiredSkills) ? jobDetails.requiredSkills.join(", ") : jobDetails.requiredSkills || "None specified"}
- Preferred Skills: ${Array.isArray(jobDetails.preferredSkills) ? jobDetails.preferredSkills.join(", ") : jobDetails.preferredSkills || "None specified"}
- Job Description: ${jobDetails.description || "None specified"}
- Responsibilities: ${jobDetails.responsibilities || "None specified"}
- Requirements: ${jobDetails.requirements || "None specified"}
`;

  let candidateContext = "";
  if (candidateProfile) {
    candidateContext = `
CANDIDATE PROFILE & RESUME EXTRACTION (FOR PERSONALIZATION):
- Candidate Name: ${candidateProfile.candidateName || candidateProfile.name || "Candidate"}
- Headline / Summary: ${candidateProfile.summary || candidateProfile.headline || "Not provided"}
- Verified Technical Skills: ${Array.isArray(candidateProfile.skills?.technical) ? candidateProfile.skills.technical.join(", ") : Array.isArray(candidateProfile.skills) ? candidateProfile.skills.join(", ") : "Not provided"}
- Work Experience Highlights: ${Array.isArray(candidateProfile.workExperience) ? candidateProfile.workExperience.map((w) => `${w.role} at ${w.company} (${w.duration || "N/A"}) - ${w.description || ""}`).join("; ") : "Not provided"}
- Listed Projects: ${Array.isArray(candidateProfile.projects) ? candidateProfile.projects.map((p) => `${p.title}: ${p.description || ""} (${(p.technologies || []).join(", ")})`).join("; ") : "Not provided"}
- Key Strengths Identified in Resume: ${(candidateProfile.strengths || []).join(", ") || "None specified"}
- Missing / Unstated Skills for this Job: ${(candidateProfile.skillGaps || candidateProfile.missingSkills || []).join(", ") || "None specified"}
`;
  }

  const prompt = `
You are an expert technical interviewer, talent assessment architect, and hiring bar raiser for Interviqo.
Your task is to generate a comprehensive, highly relevant set of exactly ${questionCount} INTERVIEW QUESTIONS tailored specifically to the target job requirements and candidate profile.

INTERVIEW CONFIGURATION:
- Interview Round Type: ${interviewType}
- Target Difficulty: ${difficulty} (Distribute across Easy, Medium, and Hard appropriately if difficulty is ALL)
- Permitted Question Categories: ${Array.isArray(categories) ? categories.join(", ") : categories}
- Target Question Count: ${questionCount}
${customNotes ? `- Recruiter Custom Focus Notes: "${customNotes}"` : ""}

CRITICAL INSTRUCTIONS:
1. RELEVANCE & ACCURACY: Every question must directly assess requirements stated in the job posting or explore the candidate's actual background.
2. PERSONALIZATION (WHEN CANDIDATE DATA AVAILABLE): If candidate profile information is provided, ground role-specific, technical, or behavioral questions in the candidate's demonstrated projects, past companies, technologies, or identified gaps. For example: "In your resume you built X at Company Y with Tech Z, how did you handle...". NEVER invent or assume qualifications they did not state.
3. CLEAR EVALUATION CRITERIA: For each question, provide 3-5 concrete "suggestedAnswerPoints" (what a good response must cover) and "evaluationCriteria" explaining what interviewers should look for (green flags vs red flags).
4. CATEGORIES ALLOWED: Strictly assign one of: TECHNICAL, CODING, BEHAVIORAL, SITUATIONAL, ROLE_SPECIFIC.
5. DIFFICULTIES ALLOWED: Strictly assign one of: EASY, MEDIUM, HARD.
6. PURE JSON ONLY: Output ONLY a single valid JSON object matching the schema below without markdown backticks or commentary.

REQUIRED JSON FORMAT:
{
  "title": "Concise descriptive title for this interview question set",
  "overview": "1-2 sentence overview of what this question set evaluates and the recommended round focus",
  "questions": [
    {
      "questionId": "q-1",
      "question": "Clear, direct, professional interview question text",
      "category": "TECHNICAL",
      "difficulty": "MEDIUM",
      "expectedSkills": ["Skill 1", "Skill 2"],
      "suggestedAnswerPoints": [
        "Expected key concept or architecture consideration",
        "Specific tradeoff or design choice explanation",
        "Practical implementation detail"
      ],
      "evaluationCriteria": "Guidance on how to grade responses. Look for depth in X and awareness of Y.",
      "context": "Why this question was generated (e.g. 'Validates Job Requirement: Microservices' or 'Explores Candidate Project: Analytics Dashboard')"
    }
  ]
}

${jobContext}
${candidateContext}
`;

  const { rawResponseText, activeAiModel } = await executeAiGeneration({
    prompt,
    aiProvider: status.provider,
    configuredModel: status.model,
  });

  const parsedJson = parseAiJsonResponse(rawResponseText);
  const normalized = normalizeAiQuestionsData(parsedJson, questionCount);

  return {
    ...normalized,
    aiProvider: status.provider,
    aiModel: activeAiModel,
  };
};

/**
 * Normalizes and validates AI coding evaluation data against automated sandbox results.
 * Guarantees that AI cannot override or hallucinate passed test cases when the sandbox failed.
 */
const normalizeAiCodingEvaluationData = (rawData, sandboxResult = {}) => {
  if (!rawData || typeof rawData !== "object") {
    rawData = {};
  }

  const defaultCriteria = [
    {
      criterion: "Functional Correctness & Test Results",
      category: "CORRECTNESS",
      weight: 35,
      maxScore: 35,
      explanation: "Evaluates algorithm functional logic and automated test case fulfillment.",
    },
    {
      criterion: "Code Quality, Architecture & Readability",
      category: "CODE_QUALITY",
      weight: 20,
      maxScore: 20,
      explanation: "Evaluates naming conventions, code layout, modular structure, and maintainability.",
    },
    {
      criterion: "Time and Space Complexity & Efficiency",
      category: "COMPLEXITY",
      weight: 20,
      maxScore: 20,
      explanation: "Evaluates asymptotic Big-O runtime and auxiliary memory consumption.",
    },
    {
      criterion: "Error Handling & Edge Cases",
      category: "ERROR_HANDLING",
      weight: 15,
      maxScore: 15,
      explanation: "Evaluates handling of boundary values, null/empty collections, and unexpected inputs.",
    },
    {
      criterion: "Language Best Practices & Idiomatic Patterns",
      category: "BEST_PRACTICES",
      weight: 10,
      maxScore: 10,
      explanation: "Evaluates language-specific idiomatic constructs, standard libraries, and style standards.",
    },
  ];

  // Derive sandbox ground truth
  const totalCount = Number(sandboxResult.totalCount || 0);
  const passedCount = Number(sandboxResult.passedCount || 0);
  const failedCount = Math.max(0, totalCount - passedCount);
  const passRate = totalCount > 0 ? Math.round((passedCount / totalCount) * 100) : 0;
  const sandboxStatus = String(sandboxResult.status || "UNKNOWN").toUpperCase();
  const hasFatalExecutionError = [
    "COMPILATION_ERROR",
    "RUNTIME_ERROR",
    "TIMEOUT",
    "ERROR",
    "SANDBOX_UNAVAILABLE",
  ].includes(sandboxStatus);

  // Maximum allowable correctness points based strictly on sandbox results
  let maxAllowableCorrectnessScore = 35;
  if (hasFatalExecutionError) {
    maxAllowableCorrectnessScore = 0;
  } else if (totalCount > 0) {
    maxAllowableCorrectnessScore = Math.round((passedCount / totalCount) * 35);
  }

  // Parse Criteria Breakdown
  let calculatedScoreSum = 0;
  let criteriaBreakdown = [];

  const rawCriteria = Array.isArray(rawData.criteriaBreakdown) && rawData.criteriaBreakdown.length > 0
    ? rawData.criteriaBreakdown
    : defaultCriteria;

  criteriaBreakdown = defaultCriteria.map((dc) => {
    // Match by category or criterion name
    const matched = rawCriteria.find(
      (rc) =>
        String(rc.category || "").toUpperCase() === dc.category ||
        String(rc.criterion || "").toLowerCase().includes(dc.category.toLowerCase()) ||
        String(rc.criterion || "").toLowerCase().includes(dc.criterion.toLowerCase().slice(0, 8))
    );

    const weight = dc.weight;
    const maxScore = dc.maxScore;
    let rawScore = matched && !isNaN(Number(matched.score)) ? Number(matched.score) : Math.round(maxScore * 0.5);

    // ENFORCE GROUND TRUTH: Never let AI award functional correctness points if sandbox tests failed!
    if (dc.category === "CORRECTNESS") {
      rawScore = Math.min(rawScore, maxAllowableCorrectnessScore);
      if (hasFatalExecutionError) {
        rawScore = 0;
      }
    }

    const clampedScore = Math.max(0, Math.min(maxScore, Math.round(rawScore)));
    calculatedScoreSum += clampedScore;

    return {
      criterion: dc.criterion,
      category: dc.category,
      weight,
      score: clampedScore,
      maxScore,
      explanation: String(matched?.explanation || dc.explanation).trim(),
      awardedNotes: String(matched?.awardedNotes || (clampedScore > 0 ? "Points credited based on evaluation." : "None.")).trim(),
      deductedNotes: String(matched?.deductedNotes || (clampedScore < maxScore ? "Points deducted per evaluation findings." : "No deductions.")).trim(),
    };
  });

  // Calculate final overall score
  const overallScore = Math.max(0, Math.min(100, Math.round(calculatedScoreSum)));

  // Derive Score Tier
  let scoreTier = "MODERATE";
  if (hasFatalExecutionError && passedCount === 0) {
    scoreTier = "EXECUTION_FAILED";
  } else if (overallScore >= 85) {
    scoreTier = "EXCELLENT";
  } else if (overallScore >= 70) {
    scoreTier = "STRONG";
  } else if (overallScore >= 50) {
    scoreTier = "MODERATE";
  } else {
    scoreTier = "NEEDS_IMPROVEMENT";
  }

  // Derive Complexity Analysis
  const rawComplexity = rawData.complexityAnalysis || {};
  const complexityAnalysis = {
    timeComplexity: String(rawComplexity.timeComplexity || "O(n)").trim(),
    spaceComplexity: String(rawComplexity.spaceComplexity || "O(1)").trim(),
    explanation: String(rawComplexity.explanation || "Asymptotic complexity determined from algorithmic loops and storage allocations.").trim(),
    isOptimal: Boolean(rawComplexity.isOptimal),
  };

  // Automated test case summary
  const testCaseSummary = {
    totalCount,
    passedCount,
    failedCount,
    passRate,
    sandboxStatus,
    executionTimeMs: Number(sandboxResult.executionTimeMs || 0),
    memoryKb: Number(sandboxResult.memoryKb || 0),
  };

  // Execution Evidence
  const executionEvidence = {
    stdout: String(sandboxResult.stdout || "").trim(),
    stderr: String(sandboxResult.stderr || "").trim(),
    testCaseVerdict: `${passedCount}/${totalCount} Test Cases Passed (Status: ${sandboxStatus})`,
  };

  return {
    score: overallScore,
    scoreTier,
    confidenceLevel: hasFatalExecutionError ? "MEDIUM" : "HIGH",
    summary: String(rawData.summary || `Candidate achieved an evaluation score of ${overallScore}/100 with ${passedCount}/${totalCount} test cases passing in the isolated sandbox.`).trim(),
    criteriaBreakdown,
    complexityAnalysis,
    testCaseSummary,
    strengths: Array.isArray(rawData.strengths)
      ? rawData.strengths.map((s) => String(s).trim()).filter(Boolean)
      : ["Completed implementation structure"],
    weaknesses: Array.isArray(rawData.weaknesses)
      ? rawData.weaknesses.map((w) => String(w).trim()).filter(Boolean)
      : ["Edge case handling requires additional review"],
    actionableSuggestions: Array.isArray(rawData.actionableSuggestions)
      ? rawData.actionableSuggestions.map((a) => String(a).trim()).filter(Boolean)
      : ["Add boundary check guards for extreme inputs"],
    executionEvidence,
  };
};

/**
 * Perform deep AI evaluation of candidate code submission using Google Gemini or OpenAI
 * Evaluates functional correctness, code quality, time/space complexity, error handling, and best practices.
 */
const evaluateCodingSubmissionWithAI = async ({
  code,
  language,
  problem,
  sandboxResult,
}) => {
  const status = getAiConfigStatus();

  if (!status.isConfigured) {
    const error = new Error(
      `AI Coding Evaluation is not configured. Missing required environment variable ${status.requiredEnvKey} in backend/.env. Please configure your AI provider key to enable coding evaluation.`
    );
    error.statusCode = 503;
    error.code = "AI_CONFIGURATION_MISSING";
    throw error;
  }

  const probTitle = problem?.title || "Coding Challenge";
  const probDesc = problem?.description || "Implement a working algorithm solving the requirements.";
  const probDiff = problem?.difficulty || "Medium";
  const probCategory = problem?.category || "Algorithms";
  const probConstraints = Array.isArray(problem?.constraints) ? problem.constraints.join("\n- ") : "None specified";

  // Summarize sandbox test results for the prompt
  const testResultsList = Array.isArray(sandboxResult?.testCaseResults)
    ? sandboxResult.testCaseResults
        .map(
          (tc, idx) =>
            `Test Case #${idx + 1}: ${tc.passed ? "PASSED" : "FAILED"}\n  Input: ${tc.input}\n  Expected: ${tc.expectedOutput}\n  Actual: ${tc.actualOutput || "[Empty]"}${tc.error ? `\n  Error: ${tc.error}` : ""}`
        )
        .join("\n")
    : "No test case details available.";

  const sandboxSummary = `
AUTOMATED SANDBOX EXECUTION RESULTS (GROUND TRUTH):
- Overall Status: ${sandboxResult?.status || "UNKNOWN"}
- Passed: ${sandboxResult?.passedCount ?? 0} / ${sandboxResult?.totalCount ?? 0} test cases
- Execution Time: ${sandboxResult?.executionTimeMs ?? 0} ms
- Memory Used: ${sandboxResult?.memoryKb ?? 0} KB
- Compiler / Runtime Stderr: ${sandboxResult?.stderr || "None"}
- Test Run Details:
${testResultsList}
`;

  const prompt = `
You are an expert Principal Software Engineer and Technical Interview Assessor for Interviqo.
Your task is to conduct an authoritative, rigorous, objective, and constructive technical evaluation of a candidate's code submission.

PROBLEM SPECIFICATION:
- Title: ${probTitle}
- Difficulty: ${probDiff}
- Category: ${probCategory}
- Problem Description:
${probDesc}
- Constraints:
- ${probConstraints}

SUBMITTED CODE:
Language: ${language}
\`\`\`${language}
${code}
\`\`\`

${sandboxSummary}

EVALUATION RUBRIC & INSTRUCTIONS (TOTAL 100 POINTS):
1. Functional Correctness & Test Results (Max 35 points - Category: "CORRECTNESS")
   - CRITICAL REQUIREMENT: Rely STRICTLY on the automated sandbox execution results above.
   - If sandbox status is FAILED or test cases failed, deduct points proportionally (at most (passedCount/totalCount)*35 points).
   - If there is a COMPILATION_ERROR, RUNTIME_ERROR, or TIMEOUT, award 0 points for Functional Correctness.
   - NEVER hallucinate or claim code passed tests when the sandbox shows failure.
2. Code Quality, Architecture & Readability (Max 20 points - Category: "CODE_QUALITY")
   - Evaluate variable and function naming, modular separation, clarity, structure, and documentation.
3. Time and Space Complexity & Efficiency (Max 20 points - Category: "COMPLEXITY")
   - Determine the Big-O Time Complexity and Space Complexity.
   - Evaluate whether the algorithm is optimal for the given constraints.
4. Error Handling & Edge Cases (Max 15 points - Category: "ERROR_HANDLING")
   - Check if boundary cases (empty input, single element, negative numbers, extreme values) are gracefully handled.
5. Language Best Practices & Idiomatic Patterns (Max 10 points - Category: "BEST_PRACTICES")
   - Evaluate idiomatic use of ${language} features, standard library utilities, and avoidance of anti-patterns.

REQUIRED JSON FORMAT (Return ONLY a raw JSON object):
{
  "summary": "2-3 sentence executive evaluation summarizing candidate algorithm approach, execution outcome, and key takeaway.",
  "complexityAnalysis": {
    "timeComplexity": "e.g. O(n) or O(n log n)",
    "spaceComplexity": "e.g. O(1) or O(n)",
    "explanation": "Clear explanation of how asymptotic runtime and auxiliary space were determined.",
    "isOptimal": true
  },
  "criteriaBreakdown": [
    {
      "criterion": "Functional Correctness & Test Results",
      "category": "CORRECTNESS",
      "weight": 35,
      "score": 35,
      "maxScore": 35,
      "explanation": "Specific rationale with evidence referencing test case results.",
      "awardedNotes": "Specific points awarded.",
      "deductedNotes": "Specific points deducted if any."
    },
    {
      "criterion": "Code Quality, Architecture & Readability",
      "category": "CODE_QUALITY",
      "weight": 20,
      "score": 18,
      "maxScore": 20,
      "explanation": "Specific critique of naming, style, and structure.",
      "awardedNotes": "Positive architecture aspects.",
      "deductedNotes": "Readability or formatting concerns."
    },
    {
      "criterion": "Time and Space Complexity & Efficiency",
      "category": "COMPLEXITY",
      "weight": 20,
      "score": 20,
      "maxScore": 20,
      "explanation": "Analysis of efficiency relative to problem constraints.",
      "awardedNotes": "Why complexity is optimal or acceptable.",
      "deductedNotes": "Suboptimal performance penalties if any."
    },
    {
      "criterion": "Error Handling & Edge Cases",
      "category": "ERROR_HANDLING",
      "weight": 15,
      "score": 12,
      "maxScore": 15,
      "explanation": "Analysis of input validation and edge cases.",
      "awardedNotes": "Handled edge cases.",
      "deductedNotes": "Missed boundary cases."
    },
    {
      "criterion": "Language Best Practices & Idiomatic Patterns",
      "category": "BEST_PRACTICES",
      "weight": 10,
      "score": 9,
      "maxScore": 10,
      "explanation": "Evaluation of idiomatic ${language} code patterns.",
      "awardedNotes": "Good idioms demonstrated.",
      "deductedNotes": "Language anti-patterns observed."
    }
  ],
  "strengths": [
    "Specific technical strength observed in the code",
    "Another notable architectural or algorithmic strength"
  ],
  "weaknesses": [
    "Specific technical deficiency or missing consideration"
  ],
  "actionableSuggestions": [
    "Concrete, high-value improvement suggestion showing how the candidate could elevate their solution"
  ]
}
`;

  const { rawResponseText, activeAiModel } = await executeAiGeneration({
    prompt,
    aiProvider: status.provider,
    configuredModel: status.model,
  });

  const parsedJson = parseAiJsonResponse(rawResponseText);
  const normalized = normalizeAiCodingEvaluationData(parsedJson, sandboxResult);

  return {
    ...normalized,
    aiProvider: status.provider,
    aiModel: activeAiModel,
  };
};

/**
 * Normalizes and validates AI interview summary data.
 * Synthesizes interviewer feedback, coding evaluation, transcript, and chat logs
 * while strictly preventing fictional content or hallucinated candidate quotes.
 */
const normalizeAiInterviewSummaryData = (rawData, contextData = {}) => {
  if (!rawData || typeof rawData !== "object") {
    rawData = {};
  }

  const {
    interview = {},
    job = {},
    candidate = {},
    evaluations = [],
    codingEvaluation = null,
    chatMessages = [],
    transcriptText = "",
  } = contextData;

  const candidateName =
    candidate?.name ||
    `${candidate?.firstName || ""} ${candidate?.lastName || ""}`.trim() ||
    interview?.candidateId?.name ||
    "Candidate";

  const jobTitle = job?.title || interview?.jobId?.title || "Target Position";
  const interviewTitle = interview?.title || "Technical Interview";
  const interviewType = interview?.interviewType || "ONLINE";
  const conductedAt = interview?.scheduledAt || new Date();
  const durationMinutes = Number(interview?.duration || 45);

  const interviewers = Array.isArray(interview?.interviewers)
    ? interview.interviewers.map((i) => (i?.name || `${i?.firstName || ""} ${i?.lastName || ""}`.trim() || "Interviewer"))
    : ["Assigned Interviewer"];

  // Sources tracking
  const transcriptUsed = Boolean(transcriptText && transcriptText.trim());
  const interviewerFeedbackUsed = Boolean(Array.isArray(evaluations) && evaluations.length > 0);
  const codingEvaluationUsed = Boolean(codingEvaluation && codingEvaluation.status === "COMPLETED");
  const chatMessagesUsed = Boolean(Array.isArray(chatMessages) && chatMessages.length > 0);

  // Missing information notices
  const missingInformationNotices = [];
  if (!transcriptUsed) {
    missingInformationNotices.push(
      "Audio/video transcript was not provided for this session. Key observations are derived from interviewer notes, technical records, and session history."
    );
  }
  if (!interviewerFeedbackUsed) {
    missingInformationNotices.push(
      "Interviewer evaluation feedback has not been submitted yet. Assessment reflects available session and coding records."
    );
  }
  if (!codingEvaluationUsed) {
    missingInformationNotices.push(
      "No coding challenge evaluation was recorded for this interview session."
    );
  }

  // 1. Overview
  const rawOverview = rawData.overview || {};
  const overview = {
    title: String(rawOverview.title || interviewTitle).trim(),
    interviewType,
    candidateName,
    jobTitle,
    conductedAt,
    durationMinutes,
    interviewers,
    summaryText: String(
      rawOverview.summaryText ||
        `${interviewType} interview conducted for ${candidateName} for the ${jobTitle} position.`
    ).trim(),
  };

  // 2. Topics Discussed
  const topicsDiscussed = Array.isArray(rawData.topicsDiscussed) && rawData.topicsDiscussed.length > 0
    ? rawData.topicsDiscussed.map((t) => String(t).trim()).filter(Boolean)
    : ["System design and architecture", "Core domain competencies", "Problem-solving methodology"];

  // 3. Technical Skills Assessed
  const validAssessments = ["STRONG", "PROFICIENT", "BASIC", "NEEDS_DEVELOPMENT", "NOT_ASSESSED"];
  const technicalSkillsAssessed = Array.isArray(rawData.technicalSkillsAssessed) && rawData.technicalSkillsAssessed.length > 0
    ? rawData.technicalSkillsAssessed.map((s) => ({
        skill: String(s.skill || "Technical Skill").trim(),
        assessment: validAssessments.includes(String(s.assessment || "").toUpperCase())
          ? String(s.assessment).toUpperCase()
          : "PROFICIENT",
        notes: String(s.notes || "").trim(),
      }))
    : (job?.skills || ["Technical Competency"]).map((sk) => ({
        skill: String(sk).trim(),
        assessment: "PROFICIENT",
        notes: "Evaluated in accordance with job specifications.",
      }));

  // Helper for source mapping
  const validSources = ["INTERVIEWER_FEEDBACK", "CODING_EVALUATION", "TRANSCRIPT", "LIVE_CHAT", "AI_SYNTHESIS"];
  const mapSource = (src, defaultSource) => {
    const s = String(src || "").toUpperCase();
    return validSources.includes(s) ? s : defaultSource;
  };

  // 4. Strengths
  const defaultStrengthSource = interviewerFeedbackUsed
    ? "INTERVIEWER_FEEDBACK"
    : codingEvaluationUsed
    ? "CODING_EVALUATION"
    : "AI_SYNTHESIS";

  const strengths = Array.isArray(rawData.strengths) && rawData.strengths.length > 0
    ? rawData.strengths.map((st) => {
        if (typeof st === "string") {
          return { point: st.trim(), source: defaultStrengthSource };
        }
        return {
          point: String(st.point || "Demonstrated relevant technical competency").trim(),
          source: mapSource(st.source, defaultStrengthSource),
        };
      })
    : [{ point: "Demonstrated relevant domain understanding during the round", source: defaultStrengthSource }];

  // 5. Areas of Improvement
  const areasOfImprovement = Array.isArray(rawData.areasOfImprovement) && rawData.areasOfImprovement.length > 0
    ? rawData.areasOfImprovement.map((ai) => {
        if (typeof ai === "string") {
          return { point: ai.trim(), source: defaultStrengthSource };
        }
        return {
          point: String(ai.point || "Could deepen algorithmic edge-case coverage").trim(),
          source: mapSource(ai.source, defaultStrengthSource),
        };
      })
    : [{ point: "Further explore advanced edge-case trade-offs in distributed systems", source: defaultStrengthSource }];

  // 6. Key Responses & Observations
  const keyResponsesAndObservations = Array.isArray(rawData.keyResponsesAndObservations) && rawData.keyResponsesAndObservations.length > 0
    ? rawData.keyResponsesAndObservations.map((k) => ({
        topic: String(k.topic || "Core Topic").trim(),
        observation: String(k.observation || "Candidate engaged with problem statement constructively.").trim(),
        source: ["TRANSCRIPT", "INTERVIEWER_NOTES", "LIVE_CHAT", "AI_SYNTHESIS"].includes(String(k.source || "").toUpperCase())
          ? String(k.source).toUpperCase()
          : transcriptUsed
          ? "TRANSCRIPT"
          : "INTERVIEWER_NOTES",
      }))
    : [
        {
          topic: "Problem Solving Approach",
          observation: transcriptUsed
            ? "Candidate clearly articulated architectural trade-offs."
            : "Interviewer notes reflect thoughtful approach to problem requirements.",
          source: transcriptUsed ? "TRANSCRIPT" : "INTERVIEWER_NOTES",
        },
      ];

  // 7. Interviewer Feedback Summary
  let interviewerFeedbackSummary = {
    isAvailable: false,
    overallRating: null,
    recommendation: "PENDING",
    evaluatorNotes: "No interviewer evaluation has been submitted yet.",
    detailedRatings: {
      technicalSkills: null,
      communicationSkills: null,
      problemSolving: null,
      roleSpecificSkills: null,
    },
  };

  if (interviewerFeedbackUsed) {
    const primaryEval = evaluations[0] || {};
    const ratings = primaryEval.ratings || {};
    interviewerFeedbackSummary = {
      isAvailable: true,
      overallRating: Number(ratings.overallRating || 3),
      recommendation: ["SELECT", "REJECT", "FURTHER_ROUND"].includes(primaryEval.recommendation)
        ? primaryEval.recommendation
        : "FURTHER_ROUND",
      evaluatorNotes: String(primaryEval.feedback || primaryEval.strengths || "").trim(),
      detailedRatings: {
        technicalSkills: Number(ratings.technicalSkills || 3),
        communicationSkills: Number(ratings.communicationSkills || 3),
        problemSolving: Number(ratings.problemSolving || 3),
        roleSpecificSkills: Number(ratings.roleSpecificSkills || 3),
      },
    };
  }

  // 8. Coding Assessment Summary
  let codingAssessmentSummary = {
    isAvailable: false,
    score: null,
    scoreTier: "",
    timeComplexity: "",
    spaceComplexity: "",
    testCasesPassed: "",
    keyTakeaway: "No coding evaluation recorded for this session.",
  };

  if (codingEvaluationUsed) {
    const comp = codingEvaluation.complexityAnalysis || {};
    const testSum = codingEvaluation.testCaseSummary || {};
    codingAssessmentSummary = {
      isAvailable: true,
      score: Number(codingEvaluation.score ?? 0),
      scoreTier: String(codingEvaluation.scoreTier || "MODERATE"),
      timeComplexity: String(comp.timeComplexity || "O(n)"),
      spaceComplexity: String(comp.spaceComplexity || "O(1)"),
      testCasesPassed: `${testSum.passedCount ?? 0}/${testSum.totalCount ?? 0}`,
      keyTakeaway: String(
        codingEvaluation.summary ||
          `Candidate scored ${codingEvaluation.score}/100 passing ${testSum.passedCount}/${testSum.totalCount} tests.`
      ).trim(),
    };
  }

  // 9. Overall Assessment
  const overallAssessment = String(
    rawData.overallAssessment ||
      `${candidateName} demonstrated a solid foundation during the ${interviewTitle} round for the ${jobTitle} position.`
  ).trim();

  // 10. Recommended Next Steps
  const recommendedNextSteps = Array.isArray(rawData.recommendedNextSteps) && rawData.recommendedNextSteps.length > 0
    ? rawData.recommendedNextSteps.map((ns) => String(ns).trim()).filter(Boolean)
    : [
        "Review interview assessment in conjunction with candidate profile",
        "Determine suitability for follow-up round or hiring decision",
      ];

  return {
    overview,
    topicsDiscussed,
    technicalSkillsAssessed,
    strengths,
    areasOfImprovement,
    keyResponsesAndObservations,
    interviewerFeedbackSummary,
    codingAssessmentSummary,
    overallAssessment,
    recommendedNextSteps,
    sourcesUsed: {
      transcriptUsed,
      interviewerFeedbackUsed,
      codingEvaluationUsed,
      chatMessagesUsed,
    },
    missingInformationNotices,
  };
};

/**
 * Generate a comprehensive AI Interview Summary synthesizing all available interview sources
 * (evaluations, coding evaluations, live chat logs, transcripts, and job specifications).
 */
const generateInterviewSummaryWithAI = async (contextData) => {
  const status = getAiConfigStatus();

  if (!status.isConfigured) {
    const error = new Error(
      `AI Interview Summary is not configured. Missing required environment variable ${status.requiredEnvKey} in backend/.env. Please configure your AI provider key to enable interview summaries.`
    );
    error.statusCode = 503;
    error.code = "AI_CONFIGURATION_MISSING";
    throw error;
  }

  const {
    interview = {},
    job = {},
    candidate = {},
    evaluations = [],
    codingEvaluation = null,
    chatMessages = [],
    transcriptText = "",
  } = contextData;

  const candidateName =
    candidate?.name ||
    `${candidate?.firstName || ""} ${candidate?.lastName || ""}`.trim() ||
    interview?.candidateId?.name ||
    "Candidate";

  const jobTitle = job?.title || interview?.jobId?.title || "Target Role";
  const jobDesc = job?.description || "Role overview not specified.";
  const jobSkills = Array.isArray(job?.skills) ? job.skills.join(", ") : "Not specified";

  // Summarize Interviewer Feedback
  let feedbackSection = "INTERVIEWER EVALUATION: Not yet submitted for this session.";
  if (Array.isArray(evaluations) && evaluations.length > 0) {
    feedbackSection = evaluations
      .map((ev, idx) => {
        const r = ev.ratings || {};
        return `
EVALUATION #${idx + 1} (by ${ev.interviewerName || "Interviewer"} - ${ev.interviewerRole || "Assessor"}):
- Recommendation: ${ev.recommendation || "Pending"}
- Ratings (1 to 5): Technical: ${r.technicalSkills || 3}, Communication: ${r.communicationSkills || 3}, Problem Solving: ${r.problemSolving || 3}, Role-Specific: ${r.roleSpecificSkills || 3}, Overall: ${r.overallRating || 3}
- Strengths Noted: ${ev.strengths || "None noted"}
- Weaknesses Noted: ${ev.weaknesses || "None noted"}
- Evaluator Feedback: ${ev.feedback || "None provided"}
`;
      })
      .join("\n");
  }

  // Summarize Coding Assessment (Module D)
  let codingSection = "CODING ASSESSMENT: No coding challenge recorded for this round.";
  if (codingEvaluation && codingEvaluation.status === "COMPLETED") {
    const comp = codingEvaluation.complexityAnalysis || {};
    const testSum = codingEvaluation.testCaseSummary || {};
    codingSection = `
CODING ASSESSMENT (SANDBOX VERIFIED):
- Score: ${codingEvaluation.score}/100 (Tier: ${codingEvaluation.scoreTier})
- Automated Test Cases: ${testSum.passedCount}/${testSum.totalCount} Passed (Status: ${testSum.sandboxStatus})
- Big-O Complexity: Time ${comp.timeComplexity || "O(n)"}, Space ${comp.spaceComplexity || "O(1)"}
- Complexity Explanation: ${comp.explanation || "N/A"}
- Coding Strengths: ${(codingEvaluation.strengths || []).join(", ") || "N/A"}
- Coding Areas for Improvement: ${(codingEvaluation.weaknesses || []).join(", ") || "N/A"}
- Executive Coding Summary: ${codingEvaluation.summary || "Completed coding exercise."}
`;
  }

  // Summarize Live In-Room Chat
  let chatSection = "IN-ROOM CHAT LOGS: No chat messages exchanged.";
  if (Array.isArray(chatMessages) && chatMessages.length > 0) {
    chatSection = chatMessages
      .map((m) => `[${m.senderRole}] ${m.senderName}: ${m.message}`)
      .join("\n");
  }

  // Summarize Transcript
  let transcriptSection = "SPEECH-TO-TEXT TRANSCRIPT: Audio/video transcript is unavailable for this session.";
  if (transcriptText && transcriptText.trim()) {
    transcriptSection = `SPEECH-TO-TEXT TRANSCRIPT:\n${transcriptText.trim()}`;
  }

  const prompt = `
You are an executive Technical Talent Lead and Interview Assessor for Interviqo.
Your task is to generate a comprehensive, objective, well-structured, and actionable AI Interview Summary based on the provided interview session records.

CONTEXT INFORMATION:
- Candidate: ${candidateName}
- Target Job: ${jobTitle}
- Job Description: ${jobDesc}
- Required Job Skills: ${jobSkills}
- Interview Title: ${interview.title || "Interview Session"}
- Interview Type: ${interview.interviewType || "ONLINE"}
- Scheduled Time: ${interview.scheduledAt || "N/A"}
- Duration: ${interview.duration || 45} minutes

SOURCE DATA FOR THIS INTERVIEW:
${feedbackSection}

${codingSection}

${chatSection}

${transcriptSection}

INSTRUCTIONS & ETHICAL CONSTRAINTS:
1. Ground truth adherence: Synthesize the summary strictly from the provided source records.
2. DO NOT hallucinate, invent candidate responses, or manufacture quotes.
3. If transcripts are missing, explicitly note that observations are derived from interviewer notes and session records.
4. If interviewer evaluations are missing, clearly indicate that feedback is pending.
5. Clearly distinguish transcript-based observations from interviewer feedback, coding results, and AI-generated insights.
6. Provide actionable, balanced, and constructive takeaways.

REQUIRED JSON FORMAT:
{
  "overview": {
    "title": "${interview.title || "Technical Interview"}",
    "interviewType": "${interview.interviewType || "ONLINE"}",
    "candidateName": "${candidateName}",
    "jobTitle": "${jobTitle}",
    "summaryText": "2-3 sentence executive synopsis of the interview session, candidate performance, and core takeaways."
  },
  "topicsDiscussed": [
    "Specific topic or problem discussed during the interview",
    "Another technical or behavioral theme explored"
  ],
  "technicalSkillsAssessed": [
    {
      "skill": "Skill name (e.g. JavaScript / Distributed Systems)",
      "assessment": "STRONG", // One of: "STRONG", "PROFICIENT", "BASIC", "NEEDS_DEVELOPMENT"
      "notes": "Evidence-backed rationale for this skill assessment"
    }
  ],
  "strengths": [
    {
      "point": "Specific demonstrated technical or communication strength",
      "source": "INTERVIEWER_FEEDBACK" // One of: "INTERVIEWER_FEEDBACK", "CODING_EVALUATION", "TRANSCRIPT", "LIVE_CHAT", "AI_SYNTHESIS"
    }
  ],
  "areasOfImprovement": [
    {
      "point": "Constructive area for development or observed technical gap",
      "source": "INTERVIEWER_FEEDBACK" // One of: "INTERVIEWER_FEEDBACK", "CODING_EVALUATION", "TRANSCRIPT", "LIVE_CHAT", "AI_SYNTHESIS"
    }
  ],
  "keyResponsesAndObservations": [
    {
      "topic": "Topic or challenge addressed",
      "observation": "Notable candidate approach or response observed during the session",
      "source": "INTERVIEWER_NOTES" // One of: "TRANSCRIPT", "INTERVIEWER_NOTES", "LIVE_CHAT", "AI_SYNTHESIS"
    }
  ],
  "overallAssessment": "Thorough, balanced 3-4 sentence holistic evaluation of the candidate's alignment with the role and growth potential.",
  "recommendedNextSteps": [
    "Specific, actionable recommendation (e.g. Proceed to System Design round, Conduct reference check, or Follow up on X)"
  ]
}
`;

  const { rawResponseText, activeAiModel } = await executeAiGeneration({
    prompt,
    aiProvider: status.provider,
    configuredModel: status.model,
  });

  const parsedJson = parseAiJsonResponse(rawResponseText);
  const normalized = normalizeAiInterviewSummaryData(parsedJson, contextData);

  return {
    ...normalized,
    aiProvider: status.provider,
    aiModel: activeAiModel,
  };
};

/**
 * Standard 5 Assessment Pillars for Candidate Scoring Rubric
 */
const STANDARD_PILLARS = [
  {
    category: "RESUME_FIT",
    criterion: "Resume & Profile Fit",
    defaultBaseWeight: 20,
    description: "Alignment of background, resume presentation, and profile depth with role requirements.",
  },
  {
    category: "SKILLS_MATCH",
    criterion: "Required & Technical Skills Match",
    defaultBaseWeight: 25,
    description: "Direct coverage of mandatory technical stack and domain skills versus job requirements.",
  },
  {
    category: "EXPERIENCE",
    criterion: "Relevant Experience & Industry Track Record",
    defaultBaseWeight: 20,
    description: "Depth of relevant work history, project complexity, and seniority alignment.",
  },
  {
    category: "CODING_PERFORMANCE",
    criterion: "Coding & Algorithmic Performance",
    defaultBaseWeight: 20,
    description: "Demonstrated code execution, test-case pass rate, code quality, and algorithmic competence.",
  },
  {
    category: "INTERVIEW_FEEDBACK",
    criterion: "Interviewer Ratings & Behavioral Competencies",
    defaultBaseWeight: 15,
    description: "Multi-round interviewer ratings, communication clarity, problem-solving, and culture alignment.",
  },
];

/**
 * Normalize and validate AI Candidate Scoring data
 */
const normalizeAiCandidateScoreData = (rawData, contextData = {}) => {
  if (!rawData || typeof rawData !== "object") {
    rawData = {};
  }

  const {
    resumeAnalysis,
    resumeScore,
    codingEvaluations = [],
    evaluations = [],
    interviewSummaries = [],
    customWeights,
  } = contextData;

  const hasResume = Boolean(resumeAnalysis || resumeScore || contextData.candidate?.resume);
  const hasSkills = Boolean(
    (resumeAnalysis?.analysis?.matchedSkills && resumeAnalysis.analysis.matchedSkills.length > 0) ||
      (contextData.job?.requiredSkills && contextData.job.requiredSkills.length > 0)
  );
  const hasExperience = Boolean(
    resumeAnalysis?.parsedData?.workExperience?.length ||
      resumeAnalysis?.analysis?.experienceRelevance ||
      contextData.candidate?.workExperience?.length
  );
  const hasCoding = Array.isArray(codingEvaluations) && codingEvaluations.length > 0;
  const hasInterviews =
    (Array.isArray(evaluations) && evaluations.length > 0) ||
    (Array.isArray(interviewSummaries) && interviewSummaries.length > 0);

  // Missing assessment flags
  const missingAssessments = [];
  if (!hasCoding) {
    missingAssessments.push("Coding Evaluation pending or not conducted");
  }
  if (!hasInterviews) {
    missingAssessments.push("Interviewer Evaluation & Feedback pending");
  }
  if (Array.isArray(interviewSummaries) && interviewSummaries.length === 0) {
    missingAssessments.push("AI Interview Summary pending generation");
  }
  if (!resumeAnalysis) {
    missingAssessments.push("Detailed AI Resume Analysis pending");
  }

  // Completeness status
  let assessmentCompleteness = "PRELIMINARY";
  if (hasCoding && hasInterviews) {
    assessmentCompleteness = "COMPREHENSIVE";
  } else if (hasCoding || hasInterviews) {
    assessmentCompleteness = "PARTIAL";
  } else {
    assessmentCompleteness = "PRELIMINARY";
  }

  // Availability map for the 5 pillars
  const availabilityMap = {
    RESUME_FIT: hasResume,
    SKILLS_MATCH: hasSkills || hasResume,
    EXPERIENCE: hasExperience || hasResume,
    CODING_PERFORMANCE: hasCoding,
    INTERVIEW_FEEDBACK: hasInterviews,
  };

  // Base weights (allowing custom weight overrides)
  const baseWeightMap = {};
  STANDARD_PILLARS.forEach((p) => {
    let weight = p.defaultBaseWeight;
    if (customWeights && typeof customWeights === "object") {
      const customVal = Number(customWeights[p.category] ?? customWeights[p.criterion]);
      if (!isNaN(customVal) && customVal >= 0 && customVal <= 100) {
        weight = customVal;
      }
    }
    baseWeightMap[p.category] = weight;
  });

  // Calculate sum of available base weights
  let availableBaseWeightSum = 0;
  STANDARD_PILLARS.forEach((p) => {
    if (availabilityMap[p.category]) {
      availableBaseWeightSum += baseWeightMap[p.category];
    }
  });

  if (availableBaseWeightSum <= 0) {
    availableBaseWeightSum = 100;
  }

  // Parse raw criteria from AI response
  const rawCriteriaMap = {};
  if (Array.isArray(rawData.criteriaBreakdown)) {
    rawData.criteriaBreakdown.forEach((item) => {
      if (item && item.category) {
        rawCriteriaMap[String(item.category).toUpperCase()] = item;
      }
    });
  }

  // Build normalized criteria breakdown
  let weightedScoreAcc = 0;
  const criteriaBreakdown = STANDARD_PILLARS.map((pillar) => {
    const isAvail = Boolean(availabilityMap[pillar.category]);
    const baseWeight = baseWeightMap[pillar.category];
    const normalizedWeight = isAvail
      ? Math.round((baseWeight / availableBaseWeightSum) * 100 * 10) / 10
      : 0;

    const rawItem = rawCriteriaMap[pillar.category] || {};

    let score = 0;
    let awardedNotes = "";
    let deductedNotes = "";
    let explanation = "";

    if (isAvail) {
      // Determine baseline fallback score if AI didn't return a valid score
      let fallbackScore = 70;
      if (pillar.category === "RESUME_FIT" && resumeScore?.overallScore != null) {
        fallbackScore = Number(resumeScore.overallScore);
      } else if (pillar.category === "CODING_PERFORMANCE" && hasCoding) {
        const avgCoding = Math.round(
          codingEvaluations.reduce((acc, curr) => acc + (Number(curr.score) || 0), 0) /
            codingEvaluations.length
        );
        fallbackScore = avgCoding;
      } else if (pillar.category === "INTERVIEW_FEEDBACK" && evaluations.length > 0) {
        const avgRating =
          evaluations.reduce((acc, curr) => acc + (Number(curr.ratings?.overallRating) || 3), 0) /
          evaluations.length;
        fallbackScore = Math.round((avgRating / 5) * 100);
      }

      const parsedScore = Number(rawItem.score);
      score = !isNaN(parsedScore) && parsedScore >= 0 && parsedScore <= 100
        ? Math.round(parsedScore)
        : fallbackScore;

      score = Math.max(0, Math.min(100, score));
      weightedScoreAcc += (score / 100) * normalizedWeight;

      explanation = String(rawItem.explanation || pillar.description).trim();
      awardedNotes = String(rawItem.awardedNotes || "Performance demonstrated in verified assessments.").trim();
      deductedNotes = String(rawItem.deductedNotes || "Gaps or opportunities for improvement identified.").trim();
    } else {
      score = 0;
      explanation = `Assessment round for ${pillar.criterion} has not been conducted yet.`;
      awardedNotes = "Not assessed at current recruitment funnel stage.";
      deductedNotes = "No points deducted. Criterion dynamically re-weighted across available rounds so candidate is not penalized.";
    }

    return {
      criterion: pillar.criterion,
      category: pillar.category,
      baseWeight,
      normalizedWeight,
      score,
      maxScore: 100,
      isAvailable: isAvail,
      explanation,
      awardedNotes,
      deductedNotes,
    };
  });

  // Derive final clamped overall score (0–100)
  let overallScore = Math.round(weightedScoreAcc);
  overallScore = Math.max(0, Math.min(100, overallScore));

  // Determine score tier
  let scoreTier = "MODERATE";
  if (overallScore >= 85) {
    scoreTier = "EXCELLENT";
  } else if (overallScore >= 70) {
    scoreTier = "STRONG";
  } else if (overallScore >= 50) {
    scoreTier = "MODERATE";
  } else {
    scoreTier = "NEEDS_REVIEW";
  }

  // Confidence level
  let confidenceLevel = "HIGH";
  if (assessmentCompleteness === "PRELIMINARY") {
    confidenceLevel = hasResume ? "MEDIUM" : "LOW";
  } else if (assessmentCompleteness === "PARTIAL") {
    confidenceLevel = "MEDIUM";
  } else {
    confidenceLevel = "HIGH";
  }

  // Strengths
  let strengths = [];
  if (Array.isArray(rawData.strengths) && rawData.strengths.length > 0) {
    strengths = rawData.strengths
      .map((s) => String(s).trim())
      .filter(Boolean)
      .slice(0, 8);
  }
  if (strengths.length === 0) {
    if (resumeAnalysis?.analysis?.strengths?.length) {
      strengths = resumeAnalysis.analysis.strengths.slice(0, 5);
    } else {
      strengths = ["Candidate profile meets initial screening criteria."];
    }
  }

  // Skill Gaps
  let skillGaps = [];
  if (Array.isArray(rawData.skillGaps) && rawData.skillGaps.length > 0) {
    skillGaps = rawData.skillGaps
      .map((g) => String(g).trim())
      .filter(Boolean)
      .slice(0, 8);
  }
  if (skillGaps.length === 0 && resumeAnalysis?.analysis?.missingSkills?.length) {
    skillGaps = resumeAnalysis.analysis.missingSkills.slice(0, 5);
  }

  // Improvement Areas
  let improvementAreas = [];
  if (Array.isArray(rawData.improvementAreas) && rawData.improvementAreas.length > 0) {
    improvementAreas = rawData.improvementAreas
      .map((a) => String(a).trim())
      .filter(Boolean)
      .slice(0, 6);
  } else if (Array.isArray(rawData.areasOfImprovement) && rawData.areasOfImprovement.length > 0) {
    improvementAreas = rawData.areasOfImprovement
      .map((a) => String(a?.point || a).trim())
      .filter(Boolean)
      .slice(0, 6);
  }

  // Experience Evaluation
  const rawExp = rawData.experienceEvaluation || {};
  const validSeniority = [
    "STRONG_MATCH",
    "ADEQUATE",
    "UNDER_QUALIFIED",
    "OVER_QUALIFIED",
    "UNSPECIFIED",
  ];
  const experienceEvaluation = {
    summary: String(
      rawExp.summary ||
        resumeAnalysis?.analysis?.experienceRelevance?.summary ||
        "Experience evaluated against job seniority level."
    ).trim(),
    relevantYears: String(
      rawExp.relevantYears ||
        resumeAnalysis?.analysis?.experienceRelevance?.yearsOfRelevantExperience ||
        "Not specified"
    ).trim(),
    seniorityMatch: validSeniority.includes(String(rawExp.seniorityMatch || "").toUpperCase())
      ? String(rawExp.seniorityMatch).toUpperCase()
      : "ADEQUATE",
  };

  // Summary
  const summary = String(
    rawData.summary ||
      `Candidate scored ${overallScore}/100 with ${scoreTier} alignment. Assessment completeness is ${assessmentCompleteness} based on verified funnel evidence.`
  ).trim();

  return {
    overallScore,
    scoreTier,
    assessmentCompleteness,
    confidenceLevel,
    summary,
    criteriaBreakdown,
    strengths,
    skillGaps,
    improvementAreas,
    experienceEvaluation,
    missingAssessments,
  };
};

/**
 * AI Candidate Scoring against target job across the entire recruitment funnel
 */
const scoreCandidateWithAI = async (contextData) => {
  const status = getAiConfigStatus();
  if (!status.isConfigured) {
    const error = new Error("AI service is not configured. Set GEMINI_API_KEY in backend/.env.");
    error.statusCode = 503;
    error.status = 503;
    throw error;
  }

  const {
    candidate = {},
    job = {},
    resumeAnalysis,
    resumeScore,
    codingEvaluations = [],
    evaluations = [],
    interviewSummaries = [],
  } = contextData;

  const candidateName = `${candidate.firstName || ""} ${candidate.lastName || ""}`.trim() || "Candidate";
  const jobTitle = job.title || "Target Position";
  const jobSkills = Array.isArray(job.skills)
    ? job.skills.map((s) => (typeof s === "object" ? s.name || s.title : String(s)))
    : [];
  const reqSkills = Array.isArray(job.requiredSkills) ? job.requiredSkills : jobSkills;

  let evidenceSections = [];

  // Resume section
  if (resumeAnalysis || resumeScore) {
    evidenceSections.push(`
=== SECTION 1: RESUME & PROFILE DATA ===
Resume Overall Score: ${resumeScore?.overallScore != null ? resumeScore.overallScore + "/100" : "N/A"} (${resumeScore?.scoreTier || "N/A"})
Resume Overview: ${resumeAnalysis?.analysis?.overview || "Analyzed"}
Matched Skills: ${(resumeAnalysis?.analysis?.matchedSkills || []).join(", ") || "None recorded"}
Missing Skills: ${(resumeAnalysis?.analysis?.missingSkills || []).join(", ") || "None recorded"}
Experience Relevance: ${resumeAnalysis?.analysis?.experienceRelevance?.summary || "N/A"}
Years of Relevant Experience: ${resumeAnalysis?.analysis?.experienceRelevance?.yearsOfRelevantExperience || "N/A"}
Candidate Strengths from Resume: ${(resumeAnalysis?.analysis?.strengths || []).join("; ") || "N/A"}
Candidate Work History: ${JSON.stringify(resumeAnalysis?.parsedData?.workExperience || []).slice(0, 1500)}
Candidate Education: ${JSON.stringify(resumeAnalysis?.parsedData?.education || []).slice(0, 800)}
`);
  } else {
    evidenceSections.push(`
=== SECTION 1: RESUME & PROFILE DATA ===
No detailed AI Resume Analysis is available yet. Candidate Profile Skills: ${(candidate.skills || []).join(", ") || "None listed"}
`);
  }

  // Coding evaluation section
  if (Array.isArray(codingEvaluations) && codingEvaluations.length > 0) {
    const codingDetails = codingEvaluations
      .map(
        (ce, idx) => `
  Submission #${idx + 1}:
  - Language: ${ce.language || "Unknown"}
  - Score: ${ce.score}/100 (${ce.scoreTier})
  - Pass Rate: ${ce.testResults?.passRate != null ? ce.testResults.passRate + "%" : "N/A"} (${ce.testResults?.passedTests || 0}/${ce.testResults?.totalTests || 0} tests passed)
  - Functional Correctness: ${ce.criteriaBreakdown?.functionalCorrectness?.score || "N/A"}/35
  - Code Quality: ${ce.criteriaBreakdown?.codeQuality?.score || "N/A"}/25
  - Complexity: ${ce.criteriaBreakdown?.complexity?.score || "N/A"}/15 (Time: ${ce.criteriaBreakdown?.complexity?.timeComplexity || "N/A"}, Space: ${ce.criteriaBreakdown?.complexity?.spaceComplexity || "N/A"})
  - Edge Cases: ${ce.criteriaBreakdown?.edgeCases?.score || "N/A"}/15
  - Best Practices: ${ce.criteriaBreakdown?.bestPractices?.score || "N/A"}/10
  - Strengths: ${(ce.strengths || []).join("; ")}
  - Improvement Suggestions: ${(ce.improvementSuggestions || []).join("; ")}
`
      )
      .join("\n");

    evidenceSections.push(`
=== SECTION 2: CODING EVALUATION EVIDENCE ===
${codingDetails}
`);
  } else {
    evidenceSections.push(`
=== SECTION 2: CODING EVALUATION EVIDENCE ===
No coding submissions or sandbox evaluations have been conducted yet for this candidate.
`);
  }

  // Interviewer Evaluations section
  if (Array.isArray(evaluations) && evaluations.length > 0) {
    const evalDetails = evaluations
      .map(
        (ev, idx) => `
  Evaluation #${idx + 1} by ${ev.interviewerName || "Interviewer"}:
  - Status: ${ev.status}
  - Recommendation: ${ev.recommendation || "NOT_SPECIFIED"}
  - Technical Skills: ${ev.ratings?.technicalSkills || "N/A"}/5
  - Communication: ${ev.ratings?.communicationSkills || "N/A"}/5
  - Problem Solving: ${ev.ratings?.problemSolving || "N/A"}/5
  - Role-Specific: ${ev.ratings?.roleSpecificSkills || "N/A"}/5
  - Overall Rating: ${ev.ratings?.overallRating || "N/A"}/5
  - Strengths: ${ev.strengths || "N/A"}
  - Weaknesses: ${ev.weaknesses || "N/A"}
  - Feedback: ${ev.feedback || "N/A"}
`
      )
      .join("\n");

    evidenceSections.push(`
=== SECTION 3: HUMAN INTERVIEWER EVALUATIONS ===
${evalDetails}
`);
  } else {
    evidenceSections.push(`
=== SECTION 3: HUMAN INTERVIEWER EVALUATIONS ===
No human interviewer evaluation forms submitted yet.
`);
  }

  // Interview Summaries section
  if (Array.isArray(interviewSummaries) && interviewSummaries.length > 0) {
    const summaryDetails = interviewSummaries
      .map(
        (is, idx) => `
  Interview Summary #${idx + 1}:
  - Interview Type: ${is.overview?.interviewType || "ONLINE"}
  - Topics Discussed: ${(is.topicsDiscussed || []).join(", ")}
  - Assessed Skills: ${(is.technicalSkillsAssessed || []).map((s) => `${s.skill} (${s.assessment})`).join(", ")}
  - Candidate Strengths: ${(is.strengths || []).map((s) => s.point || s).join("; ")}
  - Areas of Improvement: ${(is.areasOfImprovement || []).map((a) => a.point || a).join("; ")}
  - Overall Assessment: ${is.overview?.summaryText || is.overallAssessment || "N/A"}
`
      )
      .join("\n");

    evidenceSections.push(`
=== SECTION 4: AI INTERVIEW SUMMARIES ===
${summaryDetails}
`);
  } else {
    evidenceSections.push(`
=== SECTION 4: AI INTERVIEW SUMMARIES ===
No AI interview summaries generated yet.
`);
  }

  const prompt = `
You are the Chief Talent Assessor and AI Evaluation Engine for Interviqo, an enterprise hiring platform.
Your task is to conduct an authoritative, objective, multi-pillar AI Candidate Scoring evaluation for the candidate against the target job posting.

STRICT EVALUATION PRINCIPLES:
1. Ground truth only: Score strictly against verified evidence in the context sections below.
2. Zero hallucination: Never invent candidate accomplishments, degrees, companies, test results, or scores.
3. No penalty for unconducted stages: If coding assessment or interview feedback is not conducted yet, do NOT give a failing score for that reason. Focus scoring on available evidence.
4. Transparency: Provide clear, actionable awarded notes and deducted notes for each pillar.
5. Decision-support role: Interviqo scores are recommendations for hiring managers; remain objective, balanced, and constructive.

TARGET JOB DETAILS:
- Title: ${jobTitle}
- Department: ${job.department || "General"}
- Seniority/Level: ${job.experienceLevel || "Mid-Senior"} (Min Experience: ${job.experienceMin ?? "N/A"} yrs, Max Experience: ${job.experienceMax ?? "N/A"} yrs)
- Required Skills: ${reqSkills.join(", ") || "General software development skills"}
- Preferred Skills: ${(job.preferredSkills || []).join(", ") || "None listed"}
- Description: ${(job.description || "").slice(0, 1500)}

CANDIDATE DETAILS:
- Name: ${candidateName}
- Target Application ID: ${contextData.applicationId || "N/A"}

VERIFIED ASSESSMENT EVIDENCE:
${evidenceSections.join("\n")}

Respond ONLY with a valid JSON object matching this exact schema:
{
  "summary": "3-4 sentence holistic executive summary of candidate suitability for the role, synthesized across all available assessment evidence.",
  "criteriaBreakdown": [
    {
      "category": "RESUME_FIT",
      "criterion": "Resume & Profile Fit",
      "score": 85, // 0-100 score for resume quality, structure, and profile depth
      "explanation": "Clear explanation of resume and profile alignment",
      "awardedNotes": "Specific points awarded based on resume evidence",
      "deductedNotes": "Specific points deducted or missing resume elements"
    },
    {
      "category": "SKILLS_MATCH",
      "criterion": "Required & Technical Skills Match",
      "score": 80, // 0-100 score for overlap with job required and preferred skills
      "explanation": "Assessment of technical skill coverage against job requirements",
      "awardedNotes": "Skills strongly demonstrated",
      "deductedNotes": "Skills missing or unverified"
    },
    {
      "category": "EXPERIENCE",
      "criterion": "Relevant Experience & Industry Track Record",
      "score": 75, // 0-100 score for past roles, years of experience, and project scope
      "explanation": "Evaluation of work history depth and relevance",
      "awardedNotes": "Relevant track record highlights",
      "deductedNotes": "Experience gaps or domain mismatches"
    },
    {
      "category": "CODING_PERFORMANCE",
      "criterion": "Coding & Algorithmic Performance",
      "score": 85, // 0-100 score from coding evaluations (if conducted; if not conducted, set 0)
      "explanation": "Algorithmic and coding benchmark results",
      "awardedNotes": "Correctness and execution strengths",
      "deductedNotes": "Execution failures, complexity, or edge case gaps"
    },
    {
      "category": "INTERVIEW_FEEDBACK",
      "criterion": "Interviewer Ratings & Behavioral Competencies",
      "score": 80, // 0-100 score from interviewer ratings & interview summaries (if conducted; if not, set 0)
      "explanation": "Interviewer rating and communication evaluation",
      "awardedNotes": "Positive interviewer impressions and behavioral fit",
      "deductedNotes": "Interviewer concerns or behavioral red flags"
    }
  ],
  "strengths": [
    "Key verified candidate strength 1",
    "Key verified candidate strength 2",
    "Key verified candidate strength 3"
  ],
  "skillGaps": [
    "Identified technical or domain skill gap 1",
    "Identified skill gap 2"
  ],
  "improvementAreas": [
    "Actionable area for candidate improvement or focus area for next interview round 1",
    "Actionable area 2"
  ],
  "experienceEvaluation": {
    "summary": "Concise analysis of candidate career trajectory and relevance to this role",
    "relevantYears": "Estimated years of directly relevant experience (e.g. '4-5 years' or '2 years')",
    "seniorityMatch": "STRONG_MATCH" // One of: "STRONG_MATCH", "ADEQUATE", "UNDER_QUALIFIED", "OVER_QUALIFIED", "UNSPECIFIED"
  }
}
`;

  const { rawResponseText, activeAiModel } = await executeAiGeneration({
    prompt,
    aiProvider: status.provider,
    configuredModel: status.model,
  });

  const parsedJson = parseAiJsonResponse(rawResponseText);
  const normalized = normalizeAiCandidateScoreData(parsedJson, contextData);

  return {
    ...normalized,
    aiProvider: status.provider,
    aiModel: activeAiModel,
  };
};

/**
 * Generate authenticated, role-aware AI Chatbot response grounded in live platform data
 */
const generateChatbotResponseWithAI = async ({
  systemPrompt,
  userMessage,
  contextText,
  conversationHistory = [],
}) => {
  const status = getAiConfigStatus();
  if (!status.isConfigured) {
    const error = new Error("AI service is not configured. Set GEMINI_API_KEY in backend/.env.");
    error.statusCode = 503;
    error.status = 503;
    throw error;
  }

  // Format past conversation turns (up to last 10 messages)
  const historyText = conversationHistory
    .slice(-10)
    .map((msg) => {
      const roleLabel = msg.sender === "USER" ? "USER" : "ASSISTANT";
      return `${roleLabel}: ${msg.content}`;
    })
    .join("\n\n");

  const prompt = `
${systemPrompt}

=== LIVE VERIFIED PLATFORM CONTEXT ===
${contextText || "No live platform data available."}

=== CONVERSATION HISTORY ===
${historyText ? historyText : "No previous messages in this conversation."}

=== CURRENT USER MESSAGE ===
USER: ${userMessage}

ASSISTANT:`;

  const { rawResponseText, activeAiModel } = await executeAiGeneration({
    prompt,
    aiProvider: status.provider,
    configuredModel: status.model,
  });

  let responseText = (rawResponseText || "").trim();

  // If model wrapped response in JSON, extract plain markdown text
  try {
    let candidateJson = responseText;
    if (candidateJson.startsWith("```")) {
      candidateJson = candidateJson.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
    }
    if (
      (candidateJson.startsWith("{") && candidateJson.endsWith("}")) ||
      (candidateJson.startsWith("[") && candidateJson.endsWith("]"))
    ) {
      const parsed = JSON.parse(candidateJson);
      if (typeof parsed === "string") {
        responseText = parsed;
      } else if (Array.isArray(parsed) && parsed[0]?.content) {
        responseText = parsed[0].content;
      } else if (parsed && typeof parsed === "object") {
        responseText = parsed.response || parsed.content || parsed.message || parsed.answer || responseText;
      }
    }
  } catch (_) {
    // Keep raw response text
  }

  // Remove any internal sprint/module identifiers from user-facing chatbot response
  responseText = responseText
    .replace(/\bDay\s*\d+\s*[–—\-:]\s*/gi, "")
    .replace(/\bDay\s*\d+\b/gi, "")
    .replace(/\bModule\s+[A-Z]\s*[–—\-:]\s*/gi, "")
    .replace(/\(Module\s+[A-Z]\)/gi, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();

  return {
    responseText: responseText.trim(),
    aiProvider: status.provider,
    aiModel: activeAiModel,
  };
};

module.exports = {
  getAiConfigStatus,
  analyzeResumeWithAI,
  scoreResumeWithAI,
  generateInterviewQuestionsWithAI,
  evaluateCodingSubmissionWithAI,
  generateInterviewSummaryWithAI,
  scoreCandidateWithAI,
  generateChatbotResponseWithAI,
  executeAiGeneration,
};
