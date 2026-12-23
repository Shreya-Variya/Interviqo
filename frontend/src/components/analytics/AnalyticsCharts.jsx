import { useState, useMemo } from "react";

/**
 * AnalyticsCharts
 * High-performance, zero-dependency SVG multi-metric time-series chart
 * Supports hover tooltips, gradient fills, and multiple metric views
 */
export default function AnalyticsCharts({ timeSeries = [], loading = false }) {
  const [activeMetricTab, setActiveMetricTab] = useState("registrations");
  const [hoveredIndex, setHoveredIndex] = useState(null);

  // Configuration for each view
  const metricConfigs = {
    registrations: {
      title: "Platform Registrations",
      subtitle: "Daily inflow of new tenant companies and registered users",
      series: [
        { key: "users.new", label: "New Users", color: "#6366f1", gradientId: "gradUsers" },
        { key: "companies.new", label: "New Companies", color: "#06b6d4", gradientId: "gradCompanies" },
      ],
    },
    jobsAndApps: {
      title: "Recruitment Pipeline Activity",
      subtitle: "Job postings, candidate applications submitted, and candidate hires",
      series: [
        { key: "applications.submitted", label: "Applications", color: "#3b82f6", gradientId: "gradApps" },
        { key: "jobs.created", label: "Jobs Created", color: "#8b5cf6", gradientId: "gradJobs" },
        { key: "applications.hired", label: "Hired Candidates", color: "#10b981", gradientId: "gradHired" },
      ],
    },
    interviews: {
      title: "Interview Conduction Trends",
      subtitle: "Interviews scheduled, completed sessions, and online rooms",
      series: [
        { key: "interviews.scheduled", label: "Scheduled", color: "#f59e0b", gradientId: "gradIntSched" },
        { key: "interviews.completed", label: "Completed", color: "#10b981", gradientId: "gradIntComp" },
        { key: "interviews.online", label: "Online Rooms", color: "#ec4899", gradientId: "gradIntOnline" },
      ],
    },
    subscriptions: {
      title: "Subscription Growth",
      subtitle: "New paid and trial organization subscriptions started",
      series: [
        { key: "subscriptions.new", label: "New Subscriptions", color: "#14b8a6", gradientId: "gradSubs" },
      ],
    },
  };

  const activeConfig = metricConfigs[activeMetricTab] || metricConfigs.registrations;

  // Helper to extract nested values like "users.new"
  const getValue = (item, path) => {
    return path.split(".").reduce((acc, part) => (acc ? acc[part] : 0), item) || 0;
  };

  // Dimensions
  const width = 800;
  const height = 280;
  const padding = { top: 20, right: 30, bottom: 40, left: 45 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;

  // Compute maximum value across visible series
  const { maxVal, pointsBySeries, dateLabels } = useMemo(() => {
    if (!timeSeries || timeSeries.length === 0) {
      return { maxVal: 10, pointsBySeries: {}, dateLabels: [] };
    }

    let max = 1;
    timeSeries.forEach((item) => {
      activeConfig.series.forEach((s) => {
        const val = getValue(item, s.key);
        if (val > max) max = val;
      });
    });

    // Round up max for clean grid
    const niceMax = Math.max(5, Math.ceil(max * 1.15));

    // Calculate (x, y) coordinates for each point in each series
    const points = {};
    activeConfig.series.forEach((s) => {
      points[s.key] = timeSeries.map((item, index) => {
        const x =
          timeSeries.length === 1
            ? padding.left + chartWidth / 2
            : padding.left + (index / (timeSeries.length - 1)) * chartWidth;
        const val = getValue(item, s.key);
        const y = padding.top + chartHeight - (val / niceMax) * chartHeight;
        return { x, y, val, date: item.date };
      });
    });

    return { maxVal: niceMax, pointsBySeries: points, dateLabels: timeSeries.map((d) => d.date) };
  }, [timeSeries, activeConfig, chartWidth, chartHeight, padding.left, padding.top]);

  // Generate SVG path for a line and area
  const createPaths = (pts) => {
    if (!pts || pts.length === 0) return { line: "", area: "" };

    const line = pts.reduce((acc, p, i) => {
      return i === 0 ? `M ${p.x} ${p.y}` : `${acc} L ${p.x} ${p.y}`;
    }, "");

    const area = `${line} L ${pts[pts.length - 1].x} ${padding.top + chartHeight} L ${pts[0].x} ${
      padding.top + chartHeight
    } Z`;

    return { line, area };
  };

  // Grid steps (4 horizontal guide lines)
  const gridSteps = [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
    const val = Math.round(maxVal * ratio);
    const y = padding.top + chartHeight - ratio * chartHeight;
    return { val, y };
  });

  // Pick suitable x-axis labels to avoid crowding (at most 7 labels)
  const labelInterval = Math.max(1, Math.floor(timeSeries.length / 6));

  const hoveredData = hoveredIndex !== null && timeSeries[hoveredIndex] ? timeSeries[hoveredIndex] : null;

  return (
    <div className="iq-card p-3 p-md-4 mb-4">
      {/* Chart Top Header & Series Selector */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
        <div>
          <h2 className="h6 fw-bold mb-1 text-dark d-flex align-items-center gap-2">
            <i className="bi bi-graph-up text-primary" />
            {activeConfig.title}
          </h2>
          <p className="text-muted small mb-0">{activeConfig.subtitle}</p>
        </div>

        {/* Tab Pills */}
        <div className="btn-group btn-group-sm bg-light p-1 rounded-pill border iq-sa-mobile-pills" role="group">
          <button
            type="button"
            className={`btn btn-sm rounded-pill px-3 py-1 ${
              activeMetricTab === "registrations" ? "btn-primary shadow-sm" : "btn-light text-muted"
            }`}
            onClick={() => setActiveMetricTab("registrations")}
          >
            Registrations
          </button>
          <button
            type="button"
            className={`btn btn-sm rounded-pill px-3 py-1 ${
              activeMetricTab === "jobsAndApps" ? "btn-primary shadow-sm" : "btn-light text-muted"
            }`}
            onClick={() => setActiveMetricTab("jobsAndApps")}
          >
            Jobs & Apps
          </button>
          <button
            type="button"
            className={`btn btn-sm rounded-pill px-3 py-1 ${
              activeMetricTab === "interviews" ? "btn-primary shadow-sm" : "btn-light text-muted"
            }`}
            onClick={() => setActiveMetricTab("interviews")}
          >
            Interviews
          </button>
          <button
            type="button"
            className={`btn btn-sm rounded-pill px-3 py-1 ${
              activeMetricTab === "subscriptions" ? "btn-primary shadow-sm" : "btn-light text-muted"
            }`}
            onClick={() => setActiveMetricTab("subscriptions")}
          >
            Subscriptions
          </button>
        </div>
      </div>

      {/* Legend & Summary Metrics */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 pb-3 border-bottom mb-3">
        <div className="d-flex flex-wrap align-items-center gap-4">
          {activeConfig.series.map((s) => {
            const total = (timeSeries || []).reduce((acc, curr) => acc + getValue(curr, s.key), 0);
            return (
              <div key={s.key} className="d-flex align-items-center gap-2">
                <span
                  className="rounded-circle"
                  style={{ width: "10px", height: "10px", backgroundColor: s.color }}
                />
                <span className="small text-muted">{s.label}:</span>
                <span className="small fw-bold text-dark">{total.toLocaleString()}</span>
              </div>
            );
          })}
        </div>

        {hoveredData && (
          <div className="badge bg-light text-dark border px-3 py-2 small shadow-sm">
            <span className="text-muted me-2">Date: {hoveredData.date}</span>
            {activeConfig.series.map((s) => (
              <span key={s.key} className="ms-2" style={{ color: s.color }}>
                {s.label}: <strong>{getValue(hoveredData, s.key)}</strong>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Chart Canvas */}
      {loading ? (
        <div className="d-flex flex-column align-items-center justify-content-center py-5 text-muted">
          <div className="spinner-border spinner-border-sm text-primary mb-2" role="status" />
          <span className="small">Loading analytics data...</span>
        </div>
      ) : timeSeries.length === 0 ? (
        <div className="text-center py-5 text-muted">
          <i className="bi bi-calendar-x fs-1 d-block mb-2 opacity-50" />
          <p className="mb-0 small">No activity recorded for the selected time window.</p>
        </div>
      ) : (
        <div className="position-relative" style={{ width: "100%", overflowX: "auto" }}>
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-100"
            style={{ minWidth: "550px", height: "auto", userSelect: "none" }}
            onMouseLeave={() => setHoveredIndex(null)}
          >
            <defs>
              {activeConfig.series.map((s) => (
                <linearGradient key={s.gradientId} id={s.gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={s.color} stopOpacity="0.28" />
                  <stop offset="100%" stopColor={s.color} stopOpacity="0.0" />
                </linearGradient>
              ))}
            </defs>

            {/* Horizontal Grid Lines & Y-Axis Labels */}
            {gridSteps.map((step, idx) => (
              <g key={idx}>
                <line
                  x1={padding.left}
                  y1={step.y}
                  x2={width - padding.right}
                  y2={step.y}
                  stroke="#e2e8f0"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                <text
                  x={padding.left - 8}
                  y={step.y + 4}
                  textAnchor="end"
                  fontSize="11"
                  fill="#94a3b8"
                >
                  {step.val}
                </text>
              </g>
            ))}

            {/* Render Areas and Lines */}
            {activeConfig.series.map((s) => {
              const pts = pointsBySeries[s.key] || [];
              const { line, area } = createPaths(pts);
              return (
                <g key={s.key}>
                  <path d={area} fill={`url(#${s.gradientId})`} />
                  <path
                    d={line}
                    fill="none"
                    stroke={s.color}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {/* Point Dots */}
                  {pts.map((p, idx) => (
                    <circle
                      key={idx}
                      cx={p.x}
                      cy={p.y}
                      r={hoveredIndex === idx ? 5 : 2.5}
                      fill="#ffffff"
                      stroke={s.color}
                      strokeWidth={hoveredIndex === idx ? 3 : 1.5}
                      style={{ transition: "all 0.15s ease" }}
                    />
                  ))}
                </g>
              );
            })}

            {/* X-Axis Labels */}
            {timeSeries.map((item, idx) => {
              if (idx % labelInterval !== 0 && idx !== timeSeries.length - 1) return null;
              const x =
                timeSeries.length === 1
                  ? padding.left + chartWidth / 2
                  : padding.left + (idx / (timeSeries.length - 1)) * chartWidth;
              const formattedDate = item.date.slice(5); // MM-DD
              return (
                <text
                  key={idx}
                  x={x}
                  y={height - 12}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#94a3b8"
                >
                  {formattedDate}
                </text>
              );
            })}

            {/* Hover Interaction Guide Line & Hitboxes */}
            {hoveredIndex !== null && pointsBySeries[activeConfig.series[0].key] && (
              <line
                x1={pointsBySeries[activeConfig.series[0].key][hoveredIndex]?.x}
                y1={padding.top}
                x2={pointsBySeries[activeConfig.series[0].key][hoveredIndex]?.x}
                y2={padding.top + chartHeight}
                stroke="#64748b"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
            )}

            {/* Interactive Hitbox Columns for Smooth Hover */}
            {timeSeries.map((item, idx) => {
              const colWidth = chartWidth / timeSeries.length;
              const x = padding.left + idx * colWidth;
              return (
                <rect
                  key={idx}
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
          </svg>
        </div>
      )}
    </div>
  );
}
