import { useState, useEffect, useCallback } from "react";
import { getSuperAdminDashboardRecentCompanies } from "../../services/dashboardService";

/**
 * RecentCompaniesTable
 * Paginated table of recent company registrations with detailed metrics
 */
export default function RecentCompaniesTable({ initialCompanies = [], onSelectCompany }) {
  const [companies, setCompanies] = useState(initialCompanies);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [limit] = useState(5);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const fetchPage = useCallback(async (targetPage) => {
    setLoading(true);
    try {
      const res = await getSuperAdminDashboardRecentCompanies({
        page: targetPage,
        limit,
      });
      if (res.success) {
        setCompanies(res.data);
        if (res.pagination) {
          setTotalPages(res.pagination.totalPages || 1);
          setTotalCount(res.pagination.total || 0);
          setPage(res.pagination.page || targetPage);
        }
      }
    } catch (err) {
      console.error("Failed to load recent companies:", err);
    } finally {
      setLoading(false);
    }
  }, [limit]);

  useEffect(() => {
    fetchPage(page);
  }, [fetchPage, page]);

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

  const getStatusBadge = (status) => {
    switch (status) {
      case "ACTIVE":
        return <span className="badge bg-success">Active</span>;
      case "SUSPENDED":
        return <span className="badge bg-danger">Suspended</span>;
      case "PENDING":
        return <span className="badge bg-warning text-dark">Pending</span>;
      default:
        return <span className="badge bg-secondary">{status}</span>;
    }
  };

  return (
    <div className="iq-card p-3 p-md-4 mb-4">
      {/* Header */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
        <div>
          <h2 className="h6 fw-bold mb-1 text-dark d-flex align-items-center gap-2">
            <i className="bi bi-building-check text-primary" />
            Recent Company Registrations
          </h2>
          <p className="text-muted small mb-0">
            Total of {totalCount} registered companies across the platform
          </p>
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
                Subscription Plan
              </th>
              <th scope="col" className="small fw-semibold text-muted text-uppercase text-center" style={{ fontSize: "11px" }}>
                Jobs
              </th>
              <th scope="col" className="small fw-semibold text-muted text-uppercase text-center" style={{ fontSize: "11px" }}>
                Users
              </th>
              <th scope="col" className="small fw-semibold text-muted text-uppercase" style={{ fontSize: "11px" }}>
                Registered
              </th>
              <th scope="col" className="small fw-semibold text-muted text-uppercase text-end" style={{ fontSize: "11px" }}>
                Status
              </th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="6" className="text-center py-4 text-muted">
                  <div className="spinner-border spinner-border-sm text-primary mb-2" role="status" />
                  <div className="small">Loading companies...</div>
                </td>
              </tr>
            ) : companies.length === 0 ? (
              <tr>
                <td colSpan="6" className="text-center py-4 text-muted small">
                  No company records found.
                </td>
              </tr>
            ) : (
              companies.map((c) => {
                const planName = c.subscriptionId?.plan || "FREE";
                const regDate = c.createdAt
                  ? new Date(c.createdAt).toLocaleDateString("en-US", {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })
                  : "N/A";

                return (
                  <tr key={c._id}>
                    <td>
                      <div className="d-flex align-items-center gap-2">
                        <div
                          className="rounded d-flex align-items-center justify-content-center fw-bold text-white shadow-sm flex-shrink-0"
                          style={{
                            width: "36px",
                            height: "36px",
                            background: "linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%)",
                            fontSize: "14px",
                          }}
                        >
                          {c.name ? c.name.charAt(0).toUpperCase() : "C"}
                        </div>
                        <div>
                          <div className="fw-semibold text-dark small">{c.name}</div>
                          <div className="text-muted" style={{ fontSize: "11px" }}>
                            {c.email || c.website || "No contact"}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className={getPlanBadgeClass(planName)}>
                        {planName}
                      </span>
                      {c.subscriptionId?.price > 0 && (
                        <div className="text-muted mt-1" style={{ fontSize: "11px" }}>
                          ₹{c.subscriptionId.price.toLocaleString("en-IN")}/{c.subscriptionId.billingCycle || "mo"}
                        </div>
                      )}
                    </td>
                    <td className="text-center fw-semibold small text-dark">
                      {c.totalJobs ?? 0}
                    </td>
                    <td className="text-center fw-semibold small text-dark">
                      {c.totalUsers ?? 0}
                    </td>
                    <td className="small text-muted">
                      {regDate}
                    </td>
                    <td className="text-end">
                      {getStatusBadge(c.status)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="d-flex align-items-center justify-content-between pt-3 border-top mt-3 flex-wrap gap-2">
          <span className="small text-muted" style={{ fontSize: "12px" }}>
            Showing page {page} of {totalPages}
          </span>
          <div className="btn-group btn-group-sm me-md-5 pe-md-4 shadow-sm" role="group">
            <button
              type="button"
              className="btn btn-outline-secondary"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <i className="bi bi-chevron-left me-1" />
              Previous
            </button>
            <button
              type="button"
              className="btn btn-outline-secondary"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
              <i className="bi bi-chevron-right ms-1" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
