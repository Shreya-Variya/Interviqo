import { Link } from "react-router-dom";

function ProfileCompletionCard({ completion, loading, onRefresh }) {
  if (loading) {
    return (
      <div className="iq-card p-4 mb-4">
        <div className="placeholder-glow">
          <div className="placeholder col-6 mb-2" style={{ height: "20px" }} />
          <div className="placeholder col-12 mb-3" style={{ height: "12px" }} />
          <div className="placeholder col-8" style={{ height: "30px" }} />
        </div>
      </div>
    );
  }

  const percentage = completion?.percentage ?? 0;
  const breakdown = completion?.breakdown || {};
  const missing = completion?.missingFields || [];
  const nextAction = completion?.nextAction || "Complete your profile to stand out to employers";

  // Color theme based on percentage
  const getBadgeColor = (pct) => {
    if (pct >= 80) return "bg-success";
    if (pct >= 50) return "bg-primary";
    return "bg-warning text-dark";
  };

  return (
    <div className="iq-card p-4 mb-4">
      <div className="d-flex align-items-center justify-content-between mb-3 iq-cand-mobile-card-header">
        <div className="d-flex align-items-center gap-2">
          <div
            className="rounded-circle bg-primary bg-opacity-10 text-primary d-flex align-items-center justify-content-center"
            style={{ width: "36px", height: "36px" }}
          >
            <i className="bi bi-person-check fs-5" />
          </div>
          <div>
            <h3 className="h6 fw-bold mb-0">Profile Strength</h3>
            <p className="text-secondary small mb-0">Recruiter visibility score</p>
          </div>
        </div>
        <span className={`badge ${getBadgeColor(percentage)} rounded-pill px-3 py-2 fw-semibold`}>
          {percentage}% Complete
        </span>
      </div>

      {/* Progress Bar */}
      <div className="progress mb-3" style={{ height: "8px", borderRadius: "4px" }}>
        <div
          className={`progress-bar ${getBadgeColor(percentage)}`}
          role="progressbar"
          style={{
            width: `${percentage}%`,
            transition: "width 0.6s ease-in-out",
          }}
          aria-valuenow={percentage}
          aria-valuemin="0"
          aria-valuemax="100"
        />
      </div>

      {/* Next Recommended Action */}
      <div className="p-2 px-3 rounded bg-light border mb-3 d-flex align-items-center gap-2">
        <i className="bi bi-lightbulb text-warning fs-5" />
        <span className="small text-secondary flex-grow-1">{nextAction}</span>
      </div>

      {/* Breakdown Checklist */}
      <div className="row g-2 mb-3 small">
        <div className="col-6">
          <div className="d-flex align-items-center gap-2 text-secondary">
            <i
              className={`bi ${
                breakdown.basicInfo?.completed ? "bi-check-circle-fill text-success" : "bi-circle text-muted"
              }`}
            />
            <span>Basic Info</span>
          </div>
        </div>
        <div className="col-6">
          <div className="d-flex align-items-center gap-2 text-secondary">
            <i
              className={`bi ${
                breakdown.headlineSummary?.completed ? "bi-check-circle-fill text-success" : "bi-circle text-muted"
              }`}
            />
            <span>Headline & Bio</span>
          </div>
        </div>
        <div className="col-6">
          <div className="d-flex align-items-center gap-2 text-secondary">
            <i
              className={`bi ${
                breakdown.skills?.completed ? "bi-check-circle-fill text-success" : "bi-circle text-muted"
              }`}
            />
            <span>Skills ({breakdown.skills?.count || 0})</span>
          </div>
        </div>
        <div className="col-6">
          <div className="d-flex align-items-center gap-2 text-secondary">
            <i
              className={`bi ${
                breakdown.experience?.completed ? "bi-check-circle-fill text-success" : "bi-circle text-muted"
              }`}
            />
            <span>Experience</span>
          </div>
        </div>
        <div className="col-6">
          <div className="d-flex align-items-center gap-2 text-secondary">
            <i
              className={`bi ${
                breakdown.education?.completed ? "bi-check-circle-fill text-success" : "bi-circle text-muted"
              }`}
            />
            <span>Education</span>
          </div>
        </div>
        <div className="col-6">
          <div className="d-flex align-items-center gap-2 text-secondary">
            <i
              className={`bi ${
                breakdown.resume?.completed ? "bi-check-circle-fill text-success" : "bi-circle text-muted"
              }`}
            />
            <span>Resume / CV</span>
          </div>
        </div>
      </div>

      {/* Action Button */}
      <Link
        to="/candidate/profile"
        className="btn btn-outline-primary btn-sm w-100 d-flex align-items-center justify-content-center gap-2"
      >
        <i className="bi bi-pencil-square" />
        <span>Update Profile</span>
      </Link>
    </div>
  );
}

export default ProfileCompletionCard;
