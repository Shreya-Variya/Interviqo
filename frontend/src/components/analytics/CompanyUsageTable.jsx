import { useState, useMemo } from "react";

/**
 * CompanyUsageTable
 * Top active tenant companies ranked by platform activity
 */
export default function CompanyUsageTable({ companies = [], loading = false }) {
  const [search, setSearch] = useState("");
  const [sortField, setSortField] = useState("activityScore");
  const [sortAsc, setSortAsc] = useState(false);

  const filteredAndSorted = useMemo(() => {
    let list = companies.filter((c) =>
      c.name?.toLowerCase().includes(search.toLowerCase()) ||
      c.industry?.toLowerCase().includes(search.toLowerCase())
    );

    list.sort((a, b) => {
      let valA = a[sortField] ?? 0;
      let valB = b[sortField] ?? 0;
      if (typeof valA === "string") {
        return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      return sortAsc ? valA - valB : valB - valA;
    });

    return list;
  }, [companies, search, sortField, sortAsc]);

  const handleSort = (field) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const getPlanBadgeClass = (plan) => {
    switch (plan?.toUpperCase()) {
      case "ENTERPRISE":
        return "badge bg-success-subtle text-success border border-success-subtle";
      case "PROFESSIONAL":
        return "badge bg-primary-subtle text-primary border border-primary-subtle";
      case "STARTER":
        return "badge bg-info-subtle text-info border border-info-subtle";
      default:
        return "badge bg-secondary-subtle text-secondary border border-secondary-subtle";
    }
  };

  const getStatusBadgeClass = (status) => {
    switch (status) {
      case "ACTIVE":
        return "badge bg-success text-white";
      case "SUSPENDED":
        return "badge bg-danger text-white";
      case "PENDING":
        return "badge bg-warning text-dark";
      default:
        return "badge bg-secondary text-white";
    }
  };

  const maxScore = useMemo(() => {
    return Math.max(...companies.map((c) => c.activityScore || 0), 1);
  }, [companies]);

  return (
    <div className="iq-card p-3 p-md-4 mb-4">
      {/* Header & Search */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
        <div>
          <h2 className="h6 fw-bold mb-1 text-dark d-flex align-items-center gap-2">
            <i className="bi bi-buildings text-primary" />
            Top Active Organizations
          </h2>
          <p className="text-muted small mb-0">
            Tenant usage ranking based on job creation, applicant flow, interviews, and team size
          </p>
        </div>

        <div className="d-flex align-items-center gap-2">
          <div className="input-group input-group-sm" style={{ width: "220px" }}>
            <span className="input-group-text bg-white border-end-0">
              <i className="bi bi-search text-muted" />
            </span>
            <input
              type="text"
              className="form-control border-start-0 ps-0"
              placeholder="Search organization..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="table-responsive">
        <table className="table table-hover align-middle mb-0">
          <thead className="table-light">
            <tr>
              <th scope="col" className="small fw-semibold text-muted text-uppercase" style={{ fontSize: "11px" }}>
                Company
              </th>
              <th scope="col" className="small fw-semibold text-muted text-uppercase" style={{ fontSize: "11px" }}>
                Plan
              </th>
              <th
                scope="col"
                className="small fw-semibold text-muted text-uppercase cursor-pointer text-center"
                style={{ fontSize: "11px", cursor: "pointer" }}
                onClick={() => handleSort("jobsCount")}
              >
                Jobs {sortField === "jobsCount" && (sortAsc ? "↑" : "↓")}
              </th>
              <th
                scope="col"
                className="small fw-semibold text-muted text-uppercase cursor-pointer text-center"
                style={{ fontSize: "11px", cursor: "pointer" }}
                onClick={() => handleSort("applicationsCount")}
              >
                Apps {sortField === "applicationsCount" && (sortAsc ? "↑" : "↓")}
              </th>
              <th
                scope="col"
                className="small fw-semibold text-muted text-uppercase cursor-pointer text-center"
                style={{ fontSize: "11px", cursor: "pointer" }}
                onClick={() => handleSort("interviewsCount")}
              >
                Interviews {sortField === "interviewsCount" && (sortAsc ? "↑" : "↓")}
              </th>
              <th
                scope="col"
                className="small fw-semibold text-muted text-uppercase cursor-pointer text-center"
                style={{ fontSize: "11px", cursor: "pointer" }}
                onClick={() => handleSort("usersCount")}
              >
                Users {sortField === "usersCount" && (sortAsc ? "↑" : "↓")}
              </th>
              <th
                scope="col"
                className="small fw-semibold text-muted text-uppercase cursor-pointer text-end"
                style={{ fontSize: "11px", cursor: "pointer", minWidth: "140px" }}
                onClick={() => handleSort("activityScore")}
              >
                Activity Score {sortField === "activityScore" && (sortAsc ? "↑" : "↓")}
              </th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="7" className="text-center py-4 text-muted">
                  <div className="spinner-border spinner-border-sm text-primary mb-2" role="status" />
                  <div className="small">Loading usage metrics...</div>
                </td>
              </tr>
            ) : filteredAndSorted.length === 0 ? (
              <tr>
                <td colSpan="7" className="text-center py-4 text-muted small">
                  No organization data found.
                </td>
              </tr>
            ) : (
              filteredAndSorted.map((c, index) => {
                const scorePercent = Math.min(100, Math.round(((c.activityScore || 0) / maxScore) * 100));
                return (
                  <tr key={c.companyId || index}>
                    <td>
                      <div className="d-flex align-items-center gap-2">
                        <div
                          className="rounded d-flex align-items-center justify-content-center fw-bold text-white shadow-sm flex-shrink-0"
                          style={{
                            width: "34px",
                            height: "34px",
                            background: "linear-gradient(135deg, #6366f1 0%, #4338ca 100%)",
                            fontSize: "13px",
                          }}
                        >
                          {c.name ? c.name.charAt(0).toUpperCase() : "C"}
                        </div>
                        <div>
                          <div className="fw-semibold text-dark small">{c.name}</div>
                          <div className="text-muted" style={{ fontSize: "11px" }}>
                            {c.industry || "General Industry"}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className={getPlanBadgeClass(c.plan)}>
                        {c.plan || "FREE"}
                      </span>
                    </td>
                    <td className="text-center fw-semibold small text-dark">
                      {c.jobsCount || 0}
                    </td>
                    <td className="text-center fw-semibold small text-dark">
                      {c.applicationsCount || 0}
                    </td>
                    <td className="text-center fw-semibold small text-dark">
                      {c.interviewsCount || 0}
                    </td>
                    <td className="text-center fw-semibold small text-dark">
                      {c.usersCount || 0}
                    </td>
                    <td className="text-end">
                      <div className="d-flex align-items-center justify-content-end gap-2">
                        <div className="progress flex-grow-1" style={{ height: "6px", maxWidth: "90px" }}>
                          <div
                            className="progress-bar bg-primary"
                            style={{ width: `${scorePercent}%` }}
                          />
                        </div>
                        <span className="fw-bold small text-dark" style={{ minWidth: "35px" }}>
                          {c.activityScore || 0}
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
