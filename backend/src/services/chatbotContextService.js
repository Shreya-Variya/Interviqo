const mongoose = require("mongoose");
const Application = require("../models/Application");
const Interview = require("../models/Interview");
const Job = require("../models/Job");
const Evaluation = require("../models/Evaluation");
const Company = require("../models/Company");
const User = require("../models/User");
const Subscription = require("../models/Subscription");

/**
 * Retrieve authorized, live platform context for grounded AI Chatbot responses.
 * Strictly adheres to role-based access control and tenant isolation.
 *
 * @param {object} user - The authenticated user record (req.user)
 * @returns {Promise<{ contextText: string, contextSummary: string }>}
 */
const getChatbotContext = async (user) => {
  if (!user || !user.role) {
    return {
      contextText: "No user context available.",
      contextSummary: "Unauthenticated",
    };
  }

  const role = user.role;
  const userId = user._id || user.userId;
  const companyId = user.companyId;

  try {
    switch (role) {
      case "CANDIDATE": {
        // Fetch candidate's applications (strictly candidate-owned)
        const applications = await Application.find({ candidateId: userId })
          .populate("jobId", "title department location type")
          .populate("companyId", "name")
          .sort({ appliedAt: -1 })
          .limit(8)
          .lean();

        // Fetch candidate's interviews
        const interviews = await Interview.find({ candidateId: userId })
          .populate("jobId", "title")
          .populate("companyId", "name")
          .sort({ scheduledAt: 1 })
          .limit(8)
          .lean();

        const appDetails = applications.length > 0
          ? applications.map((app, idx) => {
              const jobTitle = app.jobId?.title || "Job Posting";
              const compName = app.companyId?.name || "Company";
              return `  ${idx + 1}. Role: ${jobTitle} at ${compName} | Status: ${app.applicationStatus} | Applied: ${app.appliedAt ? new Date(app.appliedAt).toLocaleDateString() : "Recent"}`;
            }).join("\n")
          : "  No applications submitted yet.";

        const intDetails = interviews.length > 0
          ? interviews.map((intv, idx) => {
              const jobTitle = intv.jobId?.title || "Role";
              const compName = intv.companyId?.name || "Company";
              const timeStr = intv.scheduledAt ? new Date(intv.scheduledAt).toLocaleString() : "Date TBD";
              return `  ${idx + 1}. ${intv.title} (${jobTitle} at ${compName}) | Type: ${intv.interviewType} | Scheduled: ${timeStr} | Status: ${intv.status}`;
            }).join("\n")
          : "  No interviews scheduled yet.";

        const contextText = `
AUTHENTICATED CANDIDATE PROFILE:
- Name: ${user.firstName} ${user.lastName}
- Email: ${user.email}

CANDIDATE'S ACTIVE APPLICATIONS:
${appDetails}

CANDIDATE'S SCHEDULED INTERVIEWS:
${intDetails}
`;
        const contextSummary = `Grounded with ${applications.length} applications and ${interviews.length} interviews`;
        return { contextText, contextSummary };
      }

      case "RECRUITER": {
        if (!companyId) {
          return { contextText: "Recruiter not associated with a company.", contextSummary: "No company" };
        }

        // Fetch active jobs for company
        const jobs = await Job.find({ companyId })
          .select("title department status experienceLevel createdAt")
          .sort({ createdAt: -1 })
          .limit(8)
          .lean();

        // Fetch recent applications for company
        const applications = await Application.find({ companyId })
          .populate("candidateId", "firstName lastName email")
          .populate("jobId", "title")
          .sort({ appliedAt: -1 })
          .limit(8)
          .lean();

        // Fetch upcoming interviews for company
        const interviews = await Interview.find({
          companyId,
          scheduledAt: { $gte: new Date(Date.now() - 24 * 3600 * 1000) },
        })
          .populate("candidateId", "firstName lastName")
          .populate("jobId", "title")
          .sort({ scheduledAt: 1 })
          .limit(8)
          .lean();

        const jobList = jobs.length > 0
          ? jobs.map((j, idx) => `  ${idx + 1}. ${j.title} (${j.department || "General"}) | Status: ${j.status} | Level: ${j.experienceLevel || "Mid"}`).join("\n")
          : "  No jobs posted yet.";

        const appList = applications.length > 0
          ? applications.map((a, idx) => {
              const cName = a.candidateId ? `${a.candidateId.firstName} ${a.candidateId.lastName}` : "Candidate";
              const jTitle = a.jobId?.title || "Job";
              return `  ${idx + 1}. Candidate: ${cName} | Role: ${jTitle} | Stage: ${a.applicationStatus}`;
            }).join("\n")
          : "  No applications received yet.";

        const intList = interviews.length > 0
          ? interviews.map((i, idx) => {
              const cName = i.candidateId ? `${i.candidateId.firstName} ${i.candidateId.lastName}` : "Candidate";
              const jTitle = i.jobId?.title || "Job";
              const timeStr = i.scheduledAt ? new Date(i.scheduledAt).toLocaleString() : "TBD";
              return `  ${idx + 1}. ${i.title} for ${cName} (${jTitle}) | When: ${timeStr} | Status: ${i.status}`;
            }).join("\n")
          : "  No upcoming interviews scheduled.";

        const contextText = `
AUTHENTICATED RECRUITER:
- Name: ${user.firstName} ${user.lastName}

COMPANY JOB POSTINGS (TOP 8):
${jobList}

RECENT CANDIDATE APPLICATIONS (TOP 8):
${appList}

UPCOMING INTERVIEWS (TOP 8):
${intList}
`;
        const contextSummary = `Grounded with ${jobs.length} jobs, ${applications.length} applications, and ${interviews.length} interviews`;
        return { contextText, contextSummary };
      }

      case "INTERVIEWER": {
        if (!companyId) {
          return { contextText: "Interviewer not associated with a company.", contextSummary: "No company" };
        }

        // Fetch assigned interviews
        const interviews = await Interview.find({
          companyId,
          interviewers: userId,
        })
          .populate("candidateId", "firstName lastName")
          .populate("jobId", "title")
          .sort({ scheduledAt: 1 })
          .limit(8)
          .lean();

        // Fetch evaluations submitted or pending by this interviewer
        const evaluations = await Evaluation.find({
          interviewerId: userId,
          companyId,
        })
          .select("interviewId status recommendation overallRating createdAt")
          .limit(8)
          .lean();

        const intList = interviews.length > 0
          ? interviews.map((i, idx) => {
              const cName = i.candidateId ? `${i.candidateId.firstName} ${i.candidateId.lastName}` : "Candidate";
              const jTitle = i.jobId?.title || "Job";
              const timeStr = i.scheduledAt ? new Date(i.scheduledAt).toLocaleString() : "TBD";
              return `  ${idx + 1}. ${i.title} | Candidate: ${cName} (${jTitle}) | Type: ${i.interviewType} | Scheduled: ${timeStr} | Status: ${i.status}`;
            }).join("\n")
          : "  No interviews assigned yet.";

        const evalList = evaluations.length > 0
          ? evaluations.map((e, idx) => `  ${idx + 1}. Evaluation #${idx + 1} | Status: ${e.status} | Recommendation: ${e.recommendation || "Pending"}`).join("\n")
          : "  No evaluations logged yet.";

        const contextText = `
AUTHENTICATED INTERVIEWER:
- Name: ${user.firstName} ${user.lastName}

ASSIGNED INTERVIEWS (TOP 8):
${intList}

INTERVIEWER EVALUATION WORKFLOW:
${evalList}
`;
        const contextSummary = `Grounded with ${interviews.length} assigned interviews and ${evaluations.length} evaluation records`;
        return { contextText, contextSummary };
      }

      case "COMPANY_ADMIN": {
        if (!companyId) {
          return { contextText: "Company Admin not associated with a company.", contextSummary: "No company" };
        }

        const [company, subscription, recruiterCount, interviewerCount, jobCount, applicationCount] = await Promise.all([
          Company.findById(companyId).select("name email website createdAt").lean(),
          Subscription.findOne({ companyId }).sort({ createdAt: -1 }).lean(),
          User.countDocuments({ companyId, role: "RECRUITER" }),
          User.countDocuments({ companyId, role: "INTERVIEWER" }),
          Job.countDocuments({ companyId }),
          Application.countDocuments({ companyId }),
        ]);

        const compName = company?.name || "Company Workspace";
        const planName = subscription?.plan || "FREE";
        const subStatus = subscription?.status || "ACTIVE";

        const contextText = `
AUTHENTICATED COMPANY ADMIN:
- Name: ${user.firstName} ${user.lastName}
- Company: ${compName} (${company?.email || ""})

ORGANIZATION & RECRUITMENT METRICS:
- Active Subscription Plan: ${planName} (Status: ${subStatus})
- Team Members: ${recruiterCount} Recruiters, ${interviewerCount} Interviewers
- Total Job Postings: ${jobCount}
- Total Candidate Applications: ${applicationCount}
`;
        const contextSummary = `Grounded with company metrics for ${compName} (${jobCount} jobs, ${applicationCount} applications)`;
        return { contextText, contextSummary };
      }

      case "SUPER_ADMIN": {
        const [totalCompanies, totalUsers, activeSubs, recentCompanies] = await Promise.all([
          Company.countDocuments(),
          User.countDocuments(),
          Subscription.countDocuments({ status: "ACTIVE" }),
          Company.find().select("name email createdAt").sort({ createdAt: -1 }).limit(5).lean(),
        ]);

        const compList = recentCompanies.length > 0
          ? recentCompanies.map((c, idx) => `  ${idx + 1}. ${c.name} (${c.email || "No email"})`).join("\n")
          : "  No companies registered.";

        const contextText = `
AUTHENTICATED SUPER ADMIN:
- Name: ${user.firstName} ${user.lastName}

PLATFORM-WIDE METRICS:
- Total Registered Companies: ${totalCompanies}
- Total Platform Users: ${totalUsers}
- Active Company Subscriptions: ${activeSubs}

RECENTLY ONBOARDED COMPANIES:
${compList}
`;
        const contextSummary = `Grounded with platform-wide metrics (${totalCompanies} companies, ${totalUsers} users)`;
        return { contextText, contextSummary };
      }

      default:
        return {
          contextText: `User role: ${role}`,
          contextSummary: "Role-generic",
        };
    }
  } catch (err) {
    console.error("Error retrieving chatbot context:", err);
    return {
      contextText: "Could not retrieve live platform context due to a temporary database lookup issue.",
      contextSummary: "Error retrieving live data",
    };
  }
};

module.exports = {
  getChatbotContext,
};
