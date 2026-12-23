import { useState } from "react";

function CandidateAnalyticsCharts({
  analytics,
  loading,
  selectedRange,
  onRangeChange,
  customStartDate,
  customEndDate,
  onCustomDateSubmit,
}) {
  const [hoverIndex, setHoverIndex] = useState(null);
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [tempStart, setTempStart] = useState(customStartDate || "");
  const [tempEnd, setTempEnd] = useState(customEndDate || "");

  const appTrends = analytics?.applicationTrends || [];
  const interviewTrends = analytics?.interviewTrends || [];
  const summary = analytics?.summary || {};

  // Maximum value for SVG scaling
  const maxVal = Math.max(
    ...appTrends.map((d) => d.total || 0),
    ...interviewTrends.map((d) => d.total || 0),
    5
  );

  const chartHeight = 180;
  const chartWidth = 700;
  const paddingX = 40;
  const paddingY = 25;
  const usableWidth = chartWidth - paddingX * 2;
  const usableHeight = chartHeight - paddingY * 2;

  const pointsSubmitted = appTrends.map((d, i) => {
    const x = paddingX + (i / Math.max(1, appTrends.length - 1)) * usableWidth;
    const y = chartHeight - paddingY - ((d.submitted || 0) / maxVal) * usableHeight;
    return `${x},${y}`;
  }).join(" ");

  const pointsInterviews = interviewTrends.map((d, i) => {
    const x = paddingX + (i / Math.max(1, interviewTrends.length - 1)) * usableWidth;
    const y = chartHeight - paddingY - ((d.total || 0) / maxVal) * usableHeight;
    return `${x},${y}`;
  }).join(" ");

  const handleCustomSubmit = (e) => {
    e.preventDefault();
    if (tempStart && tempEnd) {
      onCustomDateSubmit(tempStart, tempEnd);
      setShowCustomModal(false);
    }
  };

  return (
    <div className="iq-card p-4 mb-4">
      {/* Header with Date Filter */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
        <div>
          <h2 className="h6 fw-bold mb-0 text-dark d-flex align-items-center gap-2">
            <i className="bi bi-graph-up text-primary" />
            <span>Application & Interview Activity Trends</span>
          </h2>
          <p className="text-secondary small mb-0">
            Daily activity volume across your job search timeline
          </p>
        </div>

        {/* Date Filter Pills */}
        <div className="d-flex align-items-center gap-1 bg-light p-1 rounded border iq-cand-mobile-pills">
          {["7d", "30d", "90d"].map((r) => (
            <button
              key={r}
              type="button"
              className={`btn btn-sm ${
                selectedRange === r ? "btn-primary text-white" : "btn-light border-0 text-secondary"
              }`}
              style={{ fontSize: "12px", padding: "3px 10px" }}
              onClick={() => onRangeChange(r)}
            >
              {r.toUpperCase()}
            </button>
          ))}
          <button
            type="button"
            className={`btn btn-sm ${
              selectedRange === "custom" ? "btn-primary text-white" : "btn-light border-0 text-secondary"
            }`}
            style={{ fontSize: "12px", padding: "3px 10px" }}
            onClick={() => setShowCustomModal(true)}
          >
            Custom
          </button>
        </div>
      </div>

      {/* Summary KPI Pills */}
      <div className="row g-2 mb-3 text-center iq-cand-mobile-kpi-summary">
        <div className="col-4">
          <div className="p-2 bg-light rounded border">
            <div className="text-secondary small" style={{ fontSize: "11px" }}>Applications in Range</div>
            <div className="fw-bold text-dark fs-5">{summary.totalApplicationsInRange ?? 0}</div>
          </div>
        </div>
        <div className="col-4">
          <div className="p-2 bg-light rounded border">
            <div className="text-secondary small" style={{ fontSize: "11px" }}>Interviews in Range</div>
            <div className="fw-bold text-primary fs-5">{summary.totalInterviewsInRange ?? 0}</div>
          </div>
        </div>
        <div className="col-4">
          <div className="p-2 bg-light rounded border">
            <div className="text-secondary small" style={{ fontSize: "11px" }}>Completed Rounds</div>
            <div className="fw-bold text-success fs-5">{summary.completedInterviewsInRange ?? 0}</div>
          </div>
        </div>
      </div>

      {/* SVG Time-Series Chart */}
      {loading ? (
        <div className="p-5 text-center">
          <div className="spinner-border spinner-border-sm text-primary mb-2" role="status" />
          <div className="text-secondary small">Calculating analytics trends...</div>
        </div>
      ) : appTrends.length === 0 ? (
        <div className="p-4 text-center text-secondary small bg-light rounded border border-dashed">
          No activity records found in this date window.
        </div>
      ) : (
        <div className="position-relative iq-cand-mobile-scroll" style={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
          <svg
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            className="w-100"
            style={{ overflow: "visible", maxHeight: "220px" }}
          >
            {/* Grid Lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((pct, idx) => {
              const y = chartHeight - paddingY - pct * usableHeight;
              const val = Math.round(pct * maxVal);
              return (
                <g key={idx}>
                  <line
                    x1={paddingX}
                    y1={y}
                    x2={chartWidth - paddingX}
                    y2={y}
                    stroke="#e2e8f0"
                    strokeDasharray="3,3"
                  />
                  <text
                    x={paddingX - 8}
                    y={y + 4}
                    fontSize="10"
                    fill="#94a3b8"
                    textAnchor="end"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {/* Application Submissions Line (Primary Blue) */}
            {pointsSubmitted && (
              <polyline
                fill="none"
                stroke="#3b82f6"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={pointsSubmitted}
              />
            )}

            {/* Interviews Line (Warning Orange/Amber) */}
            {pointsInterviews && (
              <polyline
                fill="none"
                stroke="#f59e0b"
                strokeWidth="2.5"
                strokeDasharray="4,3"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={pointsInterviews}
              />
            )}

            {/* Interactive Data Nodes */}
            {appTrends.map((d, i) => {
              const x = paddingX + (i / Math.max(1, appTrends.length - 1)) * usableWidth;
              const yApp = chartHeight - paddingY - ((d.submitted || 0) / maxVal) * usableHeight;
              const isHovered = hoverIndex === i;

              return (
                <g key={i}>
                  <circle
                    cx={x}
                    cy={yApp}
                    r={isHovered ? 5 : 3}
                    fill="#3b82f6"
                    stroke="#ffffff"
                    strokeWidth="1.5"
                    style={{ cursor: "pointer", transition: "r 0.2s" }}
                    onMouseEnter={() => setHoverIndex(i)}
                    onMouseLeave={() => setHoverIndex(null)}
                  />
                  {/* Invisible hit area */}
                  <rect
                    x={x - 10}
                    y={paddingY}
                    width={20}
                    height={usableHeight}
                    fill="transparent"
                    style={{ cursor: "pointer" }}
                    onMouseEnter={() => setHoverIndex(i)}
                    onMouseLeave={() => setHoverIndex(null)}
                  />
                </g>
              );
            })}

            {/* X-axis start & end labels */}
            {appTrends.length > 0 && (
              <>
                <text
                  x={paddingX}
                  y={chartHeight - 6}
                  fontSize="10"
                  fill="#64748b"
                  textAnchor="start"
                >
                  {appTrends[0].date}
                </text>
                <text
                  x={chartWidth - paddingX}
                  y={chartHeight - 6}
                  fontSize="10"
                  fill="#64748b"
                  textAnchor="end"
                >
                  {appTrends[appTrends.length - 1].date}
                </text>
              </>
            )}
          </svg>

          {/* Hover Tooltip */}
          {hoverIndex !== null && appTrends[hoverIndex] && (
            <div
              className="position-absolute bg-dark text-white p-2 rounded shadow-sm small"
              style={{
                top: "10px",
                right: "20px",
                fontSize: "11px",
                pointerEvents: "none",
                zIndex: 10,
              }}
            >
              <div className="fw-bold border-bottom pb-1 mb-1">{appTrends[hoverIndex].date}</div>
              <div className="text-info">Applications: {appTrends[hoverIndex].submitted || 0}</div>
              <div className="text-warning">
                Interviews: {interviewTrends[hoverIndex]?.total || 0}
              </div>
            </div>
          )}

          {/* Chart Legend */}
          <div className="d-flex align-items-center justify-content-center gap-4 mt-3 small text-secondary">
            <div className="d-flex align-items-center gap-1">
              <span
                style={{
                  width: "12px",
                  height: "3px",
                  backgroundColor: "#3b82f6",
                  display: "inline-block",
                }}
              />
              <span>Applications Submitted</span>
            </div>
            <div className="d-flex align-items-center gap-1">
              <span
                style={{
                  width: "12px",
                  height: "3px",
                  backgroundColor: "#f59e0b",
                  display: "inline-block",
                }}
              />
              <span>Interviews Scheduled</span>
            </div>
          </div>
        </div>
      )}

      {/* Custom Date Range Modal */}
      {showCustomModal && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
        >
          <div className="modal-dialog modal-dialog-centered modal-sm">
            <div className="modal-content">
              <form onSubmit={handleCustomSubmit}>
                <div className="modal-header">
                  <h6 className="modal-title fw-bold">Custom Date Range</h6>
                  <button
                    type="button"
                    className="btn-close"
                    onClick={() => setShowCustomModal(false)}
                  />
                </div>
                <div className="modal-body">
                  <div className="mb-2">
                    <label className="form-label small text-secondary">Start Date</label>
                    <input
                      type="date"
                      className="form-control form-control-sm"
                      value={tempStart}
                      onChange={(e) => setTempStart(e.target.value)}
                      required
                    />
                  </div>
                  <div className="mb-2">
                    <label className="form-label small text-secondary">End Date</label>
                    <input
                      type="date"
                      className="form-control form-control-sm"
                      value={tempEnd}
                      onChange={(e) => setTempEnd(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div className="modal-footer iq-cand-mobile-modal-footer">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setShowCustomModal(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm">
                    Apply Filter
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default CandidateAnalyticsCharts;
