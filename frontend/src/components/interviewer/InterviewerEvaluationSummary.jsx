/**
 * InterviewerEvaluationSummary
 * Displays recommendation distribution and skill rating averages.
 */
export default function InterviewerEvaluationSummary({
  evaluationBreakdown = {},
  loading = false,
}) {
  const recommendations = evaluationBreakdown.recommendations || {
    select: 0,
    reject: 0,
    furtherRound: 0,
    selectRate: 0,
  };

  const ratings = evaluationBreakdown.ratings || {
    technicalSkills: 0,
    communicationSkills: 0,
    problemSolving: 0,
    roleSpecificSkills: 0,
    overallRating: 0,
  };

  const skillsList = [
    { label: "Technical Skills", val: ratings.technicalSkills, max: 5, color: "#6366f1" },
    { label: "Communication", val: ratings.communicationSkills, max: 5, color: "#0ea5e9" },
    { label: "Problem Solving", val: ratings.problemSolving, max: 5, color: "#8b5cf6" },
    { label: "Role Specific", val: ratings.roleSpecificSkills, max: 5, color: "#f59e0b" },
    { label: "Overall Score", val: ratings.overallRating, max: 5, color: "#10b981" },
  ];

  return (
    <div className="iq-card p-3 p-md-4 mb-4 shadow-sm border-0">
      <div className="d-flex align-items-center justify-content-between mb-3 iq-int-mobile-card-header">
        <div>
          <h2 className="h6 fw-bold mb-1 text-dark d-flex align-items-center gap-2">
            <i className="bi bi-star-fill text-warning" />
            Evaluation Feedback & Scoring
          </h2>
          <p className="text-muted small mb-0">Candidate recommendation ratios and skill score averages</p>
        </div>
        <span className="badge bg-light text-muted border px-2 py-1 small">
          {evaluationBreakdown.totalSubmitted || 0} Submitted
        </span>
      </div>

      {loading ? (
        <div className="text-center py-4 text-muted">
          <div className="spinner-border spinner-border-sm text-primary mb-2" role="status" />
          <div className="small">Loading evaluation breakdown...</div>
        </div>
      ) : evaluationBreakdown.totalSubmitted === 0 ? (
        <div className="text-center py-4 text-muted small">
          <i className="bi bi-clipboard-x fs-3 d-block mb-2 opacity-50" />
          No submitted candidate evaluations recorded for this period.
        </div>
      ) : (
        <div className="row g-4">
          {/* Recommendation Ratios */}
          <div className="col-12 col-md-5">
            <h3 className="small fw-bold text-muted text-uppercase mb-3" style={{ fontSize: "11px" }}>
              Recommendation Breakdown
            </h3>
            <div className="d-flex flex-column gap-2.5">
              <div className="p-2.5 rounded-3 border bg-success bg-opacity-10 d-flex align-items-center justify-content-between">
                <span className="fw-semibold small text-success d-flex align-items-center gap-2">
                  <i className="bi bi-hand-thumbs-up-fill" /> Select
                </span>
                <span className="fw-bold text-dark fs-6">{recommendations.select}</span>
              </div>
              <div className="p-2.5 rounded-3 border bg-danger bg-opacity-10 d-flex align-items-center justify-content-between">
                <span className="fw-semibold small text-danger d-flex align-items-center gap-2">
                  <i className="bi bi-hand-thumbs-down-fill" /> Reject
                </span>
                <span className="fw-bold text-dark fs-6">{recommendations.reject}</span>
              </div>
              <div className="p-2.5 rounded-3 border bg-warning bg-opacity-10 d-flex align-items-center justify-content-between">
                <span className="fw-semibold small text-warning d-flex align-items-center gap-2">
                  <i className="bi bi-arrow-repeat" /> Further Round
                </span>
                <span className="fw-bold text-dark fs-6">{recommendations.furtherRound}</span>
              </div>
            </div>
          </div>

          {/* Average Skill Ratings */}
          <div className="col-12 col-md-7">
            <h3 className="small fw-bold text-muted text-uppercase mb-3" style={{ fontSize: "11px" }}>
              Average Competency Ratings (out of 5)
            </h3>
            <div className="d-flex flex-column gap-2.5">
              {skillsList.map((s) => {
                const pct = Math.min(100, Math.max(0, (s.val / s.max) * 100));
                return (
                  <div key={s.label}>
                    <div className="d-flex align-items-center justify-content-between mb-1">
                      <span className="small fw-medium text-dark">{s.label}</span>
                      <span className="fw-bold small text-dark">{s.val} / 5</span>
                    </div>
                    <div className="progress" style={{ height: "6px", backgroundColor: "#f1f5f9" }}>
                      <div
                        className="progress-bar rounded-pill"
                        role="progressbar"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: s.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
