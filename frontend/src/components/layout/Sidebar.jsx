import { NavLink } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import BrandMark from "../common/BrandMark";

// CoreUI style section & item config with badges
const menuByRole = {
  SUPER_ADMIN: [
    {
      section: "CORE OPERATIONS",
      items: [
        { label: "Dashboard", path: "/super-admin/dashboard", icon: "⌂", ready: true, badge: "Main" },
        { label: "Companies", path: "/super-admin/companies", icon: "▦", ready: true, badge: "Tenants" },
      ],
    },
    {
      section: "PLATFORM & ANALYTICS",
      items: [
        { label: "Analytics", path: "/super-admin/analytics", icon: "◌", ready: true, badge: "Trends" },
        { label: "Live Activity", path: "/super-admin/activities", icon: "◷", ready: true, badge: "Feed" },
      ],
    },
  ],
  COMPANY_ADMIN: [
    {
      section: "WORKSPACE",
      items: [
        { label: "Dashboard", path: "/company-admin/dashboard", icon: "⌂", ready: true, badge: "Live" },
        { label: "Analytics", path: "/company-admin/analytics", icon: "◌", ready: true, badge: "Trends" },
        { label: "Recruiters", path: "/company-admin/recruiters", icon: "◉", ready: true, badge: "Team" },
        { label: "Interviewers", path: "/company-admin/interviewers", icon: "◌", ready: true, badge: "Panel" },
        { label: "Candidates", path: "/company-admin/candidates", icon: "◎", ready: true, badge: "Pool" },
      ],
    },
    {
      section: "MANAGEMENT",
      items: [
        { label: "Job Postings", path: "/company-admin/jobs", icon: "▤", ready: true, badge: "Jobs" },
        { label: "Applications", path: "/company-admin/applications", icon: "▣", ready: true, badge: "Review" },
        { label: "Interview Rounds", path: "/company-admin/interviews", icon: "◫", ready: true, badge: "Rounds" },
        { label: "AI Question Gen", path: "/company-admin/question-generator", icon: "✦", ready: true, badge: "AI" },
        { label: "Subscription", path: "/company-admin/subscription", icon: "◆", ready: true, badge: "Plan" },
      ],
    },
  ],
  RECRUITER: [
    {
      section: "PIPELINE",
      items: [
        { label: "Dashboard", path: "/recruiter/dashboard", icon: "⌂", ready: true },
        { label: "Analytics", path: "/recruiter/analytics", icon: "◐", ready: true, badge: "Trends" },
        { label: "Active Jobs", path: "/recruiter/jobs", icon: "▤", ready: true, badge: "Jobs" },
        { label: "Applications", path: "/recruiter/applications", icon: "▣", ready: true, badge: "Review" },
        { label: "Candidates", path: "/recruiter/candidates", icon: "◎", ready: true, badge: "Pool" },
        { label: "Interviewers", path: "/recruiter/interviewers", icon: "◌", ready: true, badge: "Panel" },
      ],
    },
    {
      section: "EVALUATIONS",
      items: [
        { label: "Interviews", path: "/recruiter/interviews", icon: "◫", ready: true, badge: "Live" },
        { label: "AI Question Gen", path: "/recruiter/question-generator", icon: "✦", ready: true, badge: "AI" },
      ],
    },
  ],
  INTERVIEWER: [
    {
      section: "INTERVIEW DESK",
      items: [
        { label: "Dashboard", path: "/interviewer/dashboard", icon: "⌂", ready: true },
        { label: "Analytics", path: "/interviewer/analytics", icon: "◐", ready: true, badge: "Trends" },
        { label: "Upcoming Rounds", path: "/interviewer/upcoming", icon: "◷", ready: true, badge: "Live" },
        { label: "Interview History", path: "/interviewer/interviews", icon: "◫", ready: true },
        { label: "AI Question Gen", path: "/interviewer/question-generator", icon: "✦", ready: true, badge: "AI" },
      ],
    },
  ],
  CANDIDATE: [
    {
      section: "MY PORTAL",
      items: [
        { label: "Dashboard", path: "/candidate/dashboard", icon: "⌂", ready: true },
        { label: "Analytics", path: "/candidate/analytics", icon: "◐", ready: true, badge: "Trends" },
        { label: "Find Jobs", path: "/candidate/jobs", icon: "▤", ready: true, badge: "Jobs" },
        { label: "My Applications", path: "/candidate/applications", icon: "▣", ready: true },
        { label: "Scheduled Rounds", path: "/candidate/interviews", icon: "◫", ready: true, badge: "Live" },
        { label: "Profile & Resume", path: "/candidate/profile", icon: "◉", ready: true, badge: "CV" },
      ],
    },
  ],
};

function Sidebar({ isOpen, onClose }) {
  const { user } = useAuth();
  const sections = menuByRole[user?.role] || menuByRole.CANDIDATE;

  return (
    <>
      {isOpen && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 bg-dark bg-opacity-50 d-lg-none"
          style={{ zIndex: 1035 }}
          onClick={onClose}
        />
      )}
      <aside className={`iq-sidebar ${isOpen ? "open" : ""}`}>
        {/* CoreUI Sidebar Brand */}
        <div className="iq-sidebar-brand d-flex align-items-center justify-content-between">
          <BrandMark />
        </div>

        {/* Navigation Section */}
        <div className="overflow-auto flex-grow-1 custom-scroll">
          {sections.map((section) => (
            <div key={section.section} className="mb-2">
              <div className="iq-sidebar-section">{section.section}</div>
              <nav className="iq-sidebar-nav">
                {section.items
                  .filter((item) => item.ready)
                  .map((item) => (
                    <NavLink
                      key={item.path}
                      to={item.path}
                      onClick={onClose}
                      className={({ isActive }) =>
                        `iq-sidebar-link ${isActive ? "active" : ""}`
                      }
                    >
                      <span className="iq-sidebar-icon">{item.icon}</span>
                      <span className="flex-grow-1 text-truncate">{item.label}</span>
                      {item.badge && (
                        <span className="iq-nav-badge">{item.badge}</span>
                      )}
                    </NavLink>
                  ))}
              </nav>
            </div>
          ))}
        </div>
      </aside>
    </>
  );
}

export default Sidebar;
