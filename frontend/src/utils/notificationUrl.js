/**
 * Utility to resolve notification action URLs safely based on user role.
 * Prevents Unauthorized (403/redirect to /unauthorized) errors when users
 * (such as Company Admin) click on notifications generated with default or cross-role URLs.
 */

export const resolveNotificationUrl = (notifOrUrl, userRole) => {
  if (!notifOrUrl) return null;

  let rawUrl = typeof notifOrUrl === "string" ? notifOrUrl : notifOrUrl.actionUrl;
  const notif = typeof notifOrUrl === "object" ? notifOrUrl : null;

  // If no rawUrl exists, determine an appropriate destination from notification category/type
  if (!rawUrl && notif) {
    const category = String(notif.category || "").toUpperCase();
    const type = String(notif.type || "").toUpperCase();

    if (userRole === "COMPANY_ADMIN") {
      if (category === "APPLICATIONS" || type.includes("APPLICATION")) return "/company-admin/applications";
      if (category === "INTERVIEWS" || type.includes("INTERVIEW") || category === "EVALUATIONS" || type.includes("EVALUATION")) {
        return "/company-admin/interviews";
      }
      if (category === "JOBS" || type.includes("JOB")) return "/company-admin/jobs";
      if (category === "SUBSCRIPTIONS" || type.includes("SUBSCRIPTION")) return "/company-admin/subscription";
      return "/company-admin/dashboard";
    }

    if (userRole === "RECRUITER") {
      if (category === "APPLICATIONS" || type.includes("APPLICATION")) return "/recruiter/applications";
      if (category === "INTERVIEWS" || type.includes("INTERVIEW") || category === "EVALUATIONS" || type.includes("EVALUATION")) {
        return "/recruiter/interviews";
      }
      if (category === "JOBS" || type.includes("JOB")) return "/recruiter/jobs";
      return "/recruiter/dashboard";
    }

    if (userRole === "INTERVIEWER") {
      if (category === "INTERVIEWS" || type.includes("INTERVIEW")) return "/interviewer/interviews";
      return "/interviewer/dashboard";
    }

    if (userRole === "CANDIDATE") {
      if (category === "APPLICATIONS" || type.includes("APPLICATION")) return "/candidate/applications";
      if (category === "INTERVIEWS" || type.includes("INTERVIEW")) return "/candidate/interviews";
      return "/candidate/dashboard";
    }

    if (userRole === "SUPER_ADMIN") {
      if (type.includes("COMPANY") || category === "SYSTEM") return "/super-admin/companies";
      return "/super-admin/dashboard";
    }
  }

  if (!rawUrl || typeof rawUrl !== "string") return null;
  const cleanUrl = rawUrl.trim();

  // Role: COMPANY_ADMIN
  if (userRole === "COMPANY_ADMIN") {
    // Map /recruiter/* routes to /company-admin/*
    if (cleanUrl.startsWith("/recruiter/")) {
      return cleanUrl.replace(/^\/recruiter\//, "/company-admin/");
    }
    if (cleanUrl === "/recruiter") {
      return "/company-admin/dashboard";
    }
    // Cross-role mappings
    if (cleanUrl.startsWith("/candidate/applications")) {
      return "/company-admin/applications";
    }
    if (
      cleanUrl.startsWith("/candidate/interviews") ||
      cleanUrl.startsWith("/interviewer/interviews") ||
      cleanUrl.startsWith("/interviewer/schedule") ||
      cleanUrl.startsWith("/interviewer/dashboard")
    ) {
      return "/company-admin/interviews";
    }
    if (cleanUrl.startsWith("/candidate/jobs")) {
      return "/company-admin/jobs";
    }
    return cleanUrl;
  }

  // Role: RECRUITER
  if (userRole === "RECRUITER") {
    if (cleanUrl.startsWith("/company-admin/")) {
      const sub = cleanUrl.replace(/^\/company-admin\//, "");
      const baseSegment = sub.split("/")[0];
      const validRecruiterRoutes = [
        "dashboard",
        "analytics",
        "jobs",
        "applications",
        "interviews",
        "question-generator",
        "interviewers",
        "candidates",
      ];
      if (validRecruiterRoutes.includes(baseSegment)) {
        return `/recruiter/${sub}`;
      }
      return "/recruiter/dashboard";
    }
    if (cleanUrl.startsWith("/candidate/applications")) {
      return "/recruiter/applications";
    }
    if (cleanUrl.startsWith("/candidate/interviews") || cleanUrl.startsWith("/interviewer/interviews")) {
      return "/recruiter/interviews";
    }
    return cleanUrl;
  }

  // Role: INTERVIEWER
  if (userRole === "INTERVIEWER") {
    if (cleanUrl.startsWith("/candidate/interviews") || cleanUrl.startsWith("/recruiter/interviews") || cleanUrl.startsWith("/company-admin/interviews")) {
      return "/interviewer/interviews";
    }
    return cleanUrl;
  }

  // Role: CANDIDATE
  if (userRole === "CANDIDATE") {
    if (cleanUrl.startsWith("/recruiter/applications") || cleanUrl.startsWith("/company-admin/applications")) {
      return "/candidate/applications";
    }
    if (cleanUrl.startsWith("/recruiter/interviews") || cleanUrl.startsWith("/company-admin/interviews")) {
      return "/candidate/interviews";
    }
    return cleanUrl;
  }

  return cleanUrl;
};
