import { useState, useMemo } from "react";

/**
 * RecruiterAnalyticsCharts
 * Enterprise SVG time-series charts for recruiter applicant flow and interview trends.
 * Includes interactive tab switching, area gradients, and cursor hover tooltips.
 */
export default function RecruiterAnalyticsCharts({
  applicationTrends = [],
  interviewTrends = [],
  loading = false,
}) {
  const [activeTab, setActiveTab] = useState("applications");
  const [hoveredIndex, setHoveredIndex] = useState(null);

  const configs = {
    applications: {
      title: "Applicant Flow Trends",
      subtitle: "Daily submissions, shortlists, hires, and rejections",
      data: applicationTrends,
      series: [
        { key: "applied", label: "Applications", color: "#6366f1", gradientId: "recGradApps" },
        { key: "shortlisted", label: "Shortlisted", color: "#8b5cf6", gradientId: "recGradShort" },
        { key: "hired", label: "Hired", color: "#10b981", gradientId: "recGradHired" },
        { key: "rejected", label: "Rejected", color: "#ef4444", gradientId: "recGradRej" },
      ],
    },
    interviews: {
      title: "Interview Activity Trends",
      subtitle: "Scheduled rounds, completed evaluations, and cancellations",
      data: interviewTrends,
      series: [
        { key: "scheduled", label: "Scheduled", color: "#f59e0b", gradientId: "recGradSched" },
        { key: "completed", label: "Completed", color: "#10b981", gradientId: "recGradComp" },
        { key: "cancelled", label: "Cancelled", color: "#ef4444", gradientId: "recGradCanc" },
      ],
    },
  };

  const activeConfig = configs[activeTab] || configs.applications;
  const currentData = activeConfig.data || [];

  const width = 800;
  const height = 270;
  const padding = { top: 20, right: 30, bottom: 40, left: 45 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;

  const { maxVal, pointsBySeries } = useMemo(() => {
    if (!currentData || currentData.length === 0) {
      return { maxVal: 5, pointsBySeries: {} };
    }

    let max = 1;
    currentData.forEach((item) => {
      activeConfig.series.forEach((s) => {
        const val = item[s.key] || 0;
        if (val > max) max = val;
      });
    });

    const niceMax = Math.max(5, Math.ceil(max * 1.15));

    const points = {};
    activeConfig.series.forEach((s) => {
      points[s.key] = currentData.map((item, index) => {
        const x =
          currentData.length === 1
            ? padding.left + chartWidth / 2
            : padding.left + (index / (currentData.length - 1)) * chartWidth;
        const val = item[s.key] || 0;
        const y = padding.top + chartHeight - (val / niceMax) * chartHeight;
        return { x, y, val, date: item.date };
      });
    });

    return { maxVal: niceMax, pointsBySeries: points };
  }, [currentData, activeConfig, chartWidth, chartHeight, padding.left, padding.top]);

  const generateLinePath = (pts) => {
    if (!pts || pts.length === 0) return "";
    return pts.reduce((acc, p, idx) => `${acc} ${idx === 0 ? "M" : "L"} ${p.x} ${p.y}`, "");
  };

  const generateAreaPath = (pts) => {
    if (!pts || pts.length === 0) return "";
    const firstX = pts[0].x;
    const lastX = pts[pts.length - 1].x;
    const baseY = padding.top + chartHeight;
    const linePart = pts.reduce(
      (acc, p, idx) => `${acc} ${idx === 0 ? "M" : "L"} ${p.x} ${p.y}`,
      ""
    );
    return `${linePart} L ${lastX} ${baseY} L ${firstX} ${baseY} Z`;
  };

  const formatShortDate = (dateStr) => {
    if (!dateStr) return "";
    try {
      const parts = dateStr.split("-");
      if (parts.length === 3) {
        const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        return `${parseInt(parts[2], 10)} ${months[parseInt(parts[1], 10) - 1]}`;
      }
      return dateStr;
    } catch {
      return dateStr;
    }
  };

  const hoveredDataPoint =
    hoveredIndex !== null && currentData[hoveredIndex] ? currentData[hoveredIndex] : null;

  return (
    <div className="iq-card p-3 p-md-4 mb-4 shadow-sm border-0">
      {/* Header with Switcher Tabs */}
      <div className="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3 mb-3">
        <div>
          <h2 className="h6 fw-bold mb-1 text-dark d-flex align-items-center gap-2">
            <i className={`bi ${activeTab === "applications" ? "bi-graph-up text-primary" : "bi-calendar-week text-warning"}`} />
            {activeConfig.title}
          </h2>
          <p className="text-muted small mb-0">{activeConfig.subtitle}</p>
        </div>

        {/* Tab switch buttons */}
        <div className="btn-group btn-group-sm p-1 rounded-3 bg-light border iq-rec-mobile-chart-tabs" role="group">
          <button
            type="button"
            className={`btn px-3 rounded-2 fw-semibold border-0 ${activeTab === "applications" ? "bg-white shadow-sm text-primary" : "text-muted"}`}
            onClick={() => {
              setActiveTab("applications");
              setHoveredIndex(null);
            }}
          >
            <i className="bi bi-people-fill me-1" />
            Applications
          </button>
          <button
            type="button"
            className={`btn px-3 rounded-2 fw-semibold border-0 ${activeTab === "interviews" ? "bg-white shadow-sm text-warning" : "text-muted"}`}
            onClick={() => {
              setActiveTab("interviews");
              setHoveredIndex(null);
            }}
          >
            <i className="bi bi-camera-video-fill me-1" />
            Interviews
          </button>
        </div>
      </div>

      {/* Legend Pills */}
      <div className="d-flex flex-wrap align-items-center gap-3 mb-3 pb-2 border-bottom iq-rec-mobile-pills">
        {activeConfig.series.map((s) => (
          <div key={s.key} className="d-flex align-items-center gap-2">
            <span
              className="d-inline-block rounded-circle"
              style={{ width: "10px", height: "10px", backgroundColor: s.color }}
            />
            <span className="small text-muted fw-medium">{s.label}</span>
          </div>
        ))}
      </div>

      {/* Chart Box */}
      {loading ? (
        <div className="d-flex flex-column align-items-center justify-content-center py-5 text-muted">
          <div className="spinner-border spinner-border-sm text-primary mb-2" role="status" />
          <span className="small">Loading recruiter trend metrics...</span>
        </div>
      ) : currentData.length === 0 ? (
        <div className="text-center py-5 text-muted small">
          <i className="bi bi-bar-chart fs-3 d-block mb-2 opacity-50" />
          No recruitment activity recorded for this period.
        </div>
      ) : (
        <div className="position-relative w-100 iq-rec-mobile-scroll" style={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-100 h-auto"
            style={{ minWidth: "550px", overflow: "visible" }}
            onMouseLeave={() => setHoveredIndex(null)}
          >
            <defs>
              {activeConfig.series.map((s) => (
                <linearGradient key={s.gradientId} id={s.gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={s.color} stopOpacity="0.28" />
                  <stop offset="100%" stopColor={s.color} stopOpacity="0.01" />
                </linearGradient>
              ))}
            </defs>

            {/* Horizontal Grid lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((pct, i) => {
              const y = padding.top + chartHeight * (1 - pct);
              const val = Math.round(maxVal * pct);
              return (
                <g key={i}>
                  <line
                    x1={padding.left}
                    y1={y}
                    x2={width - padding.right}
                    y2={y}
                    stroke="var(--iq-border, #e2e8f0)"
                    strokeDasharray={pct === 0 ? "none" : "3,3"}
                    strokeWidth="1"
                  />
                  <text
                    x={padding.left - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="11"
                    fill="var(--iq-text-muted, #94a3b8)"
                    fontFamily="inherit"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {/* Area gradients & Line Paths */}
            {activeConfig.series.map((s) => {
              const pts = pointsBySeries[s.key] || [];
              return (
                <g key={s.key}>
                  <path d={generateAreaPath(pts)} fill={`url(#${s.gradientId})`} />
                  <path
                    d={generateLinePath(pts)}
                    fill="none"
                    stroke={s.color}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              );
            })}

            {/* Hover Guides & Dots */}
            {hoveredIndex !== null && (
              <g>
                <line
                  x1={
                    currentData.length === 1
                      ? padding.left + chartWidth / 2
                      : padding.left + (hoveredIndex / (currentData.length - 1)) * chartWidth
                  }
                  y1={padding.top}
                  x2={
                    currentData.length === 1
                      ? padding.left + chartWidth / 2
                      : padding.left + (hoveredIndex / (currentData.length - 1)) * chartWidth
                  }
                  y2={padding.top + chartHeight}
                  stroke="#94a3b8"
                  strokeDasharray="3,3"
                  strokeWidth="1.5"
                />
                {activeConfig.series.map((s) => {
                  const pts = pointsBySeries[s.key] || [];
                  const p = pts[hoveredIndex];
                  if (!p) return null;
                  return (
                    <circle
                      key={`hover-dot-${s.key}`}
                      cx={p.x}
                      cy={p.y}
                      r="5"
                      fill="#ffffff"
                      stroke={s.color}
                      strokeWidth="2.5"
                    />
                  );
                })}
              </g>
            )}

            {/* Invisible overlay rects for hover detection */}
            {currentData.map((item, idx) => {
              const colWidth = chartWidth / currentData.length;
              const x = padding.left + idx * colWidth;
              return (
                <rect
                  key={`hover-zone-${idx}`}
                  x={x}
                  y={padding.top}
                  width={colWidth}
                  height={chartHeight}
                  fill="transparent"
                  style={{ cursor: "pointer" }}
                  onMouseEnter={() => setHoveredIndex(idx)}
                />
              );
            })}

            {/* X-axis date labels */}
            {(() => {
              const total = currentData.length;
              const step = total <= 8 ? 1 : total <= 15 ? 2 : Math.ceil(total / 7);
              return currentData.map((item, idx) => {
                if (idx % step !== 0 && idx !== total - 1) return null;
                const x =
                  total === 1
                    ? padding.left + chartWidth / 2
                    : padding.left + (idx / (total - 1)) * chartWidth;
                return (
                  <text
                    key={`lbl-${idx}`}
                    x={x}
                    y={padding.top + chartHeight + 22}
                    textAnchor="middle"
                    fontSize="11"
                    fill="var(--iq-text-muted, #94a3b8)"
                    fontFamily="inherit"
                  >
                    {formatShortDate(item.date)}
                  </text>
                );
              });
            })()}
          </svg>

          {/* Interactive Floating Tooltip */}
          {hoveredDataPoint && (
            <div
              className="position-absolute bg-white shadow-lg border rounded-3 p-2 small pointer-events-none"
              style={{
                top: "15px",
                right: "20px",
                minWidth: "160px",
                zIndex: 10,
                pointerEvents: "none",
              }}
            >
              <div className="fw-bold text-dark border-bottom pb-1 mb-1">
                {formatShortDate(hoveredDataPoint.date)}
              </div>
              {activeConfig.series.map((s) => (
                <div key={s.key} className="d-flex align-items-center justify-content-between gap-2 py-0.5">
                  <div className="d-flex align-items-center gap-1.5">
                    <span
                      className="rounded-circle d-inline-block"
                      style={{ width: "8px", height: "8px", backgroundColor: s.color }}
                    />
                    <span className="text-muted">{s.label}:</span>
                  </div>
                  <span className="fw-bold text-dark">{hoveredDataPoint[s.key] || 0}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
