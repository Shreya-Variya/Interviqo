import { useState, useEffect, useRef } from "react";
import {
  getCompanies,
  createCompany,
  updateCompany,
  updateCompanyStatus,
} from "../../services/companyService";
import { useToast } from "../../hooks/useToast";
import usePageTitle from "../../hooks/usePageTitle";
import CompanyAdminModal from "./CompanyAdminModal";
import SubscriptionModal from "./SubscriptionModal";
import { getCompanySubscription } from "../../services/subscriptionService";


const COMPANY_SIZES = [
  "1-10",
  "11-50",
  "51-200",
  "201-500",
  "501-1000",
  "1000+",
];

const INITIAL_FORM_STATE = {
  name: "",
  email: "",
  phone: "",
  website: "",
  industry: "",
  companySize: "",
  description: "",
  address: "",
  logo: "",
  status: "PENDING",
};

function CompanyManagement({ embedded = false, onCompanyMutated = null }) {
  const { showToast } = useToast();   // FIX: toast notifications
  usePageTitle(embedded ? null : "Company Management"); // FIX: per-route tab title

  // Company listing states
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);

  // FIX: removed inline error/successMessage state — now uses toast

  // Server-side filter, search & pagination states
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState("desc");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  });

  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [companyForAdmins, setCompanyForAdmins] = useState(null);
  const [showSubscriptionModal, setShowSubscriptionModal] = useState(false);
  const [companyForSubscription, setCompanyForSubscription] = useState(null);
  const [viewSubscription, setViewSubscription] = useState(null);
  const [loadingViewSub, setLoadingViewSub] = useState(false);

  // Selected company & form states
  const [selectedCompany, setSelectedCompany] = useState(null);
  const [formData, setFormData] = useState(INITIAL_FORM_STATE);
  const [formErrors, setFormErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newStatus, setNewStatus] = useState("");

  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const triggerRefresh = () => {
    setRefreshTrigger((prev) => prev + 1);
    if (onCompanyMutated) {
      onCompanyMutated();
    }
  };

  // FIX: Auto-focus first field when a modal opens
  const firstFieldRef = useRef(null);

  useEffect(() => {
    if (showCreateModal || showEditModal) {
      // Small delay to let modal finish mounting
      const t = setTimeout(() => firstFieldRef.current?.focus(), 80);
      return () => clearTimeout(t);
    }
  }, [showCreateModal, showEditModal]);

  // Fetch companies from server
  useEffect(() => {
    let isMounted = true;

    const loadCompanies = async () => {
      try {
        const params = {
          page,
          limit,
          sortBy,
          sortOrder,
        };
        if (search.trim()) params.search = search.trim();
        if (statusFilter && statusFilter !== "ALL") params.status = statusFilter;

        const response = await getCompanies(params);
        if (isMounted && response.success) {
          setCompanies(response.data.companies || []);
          setPagination(
            response.data.pagination || {
              total: 0,
              page: 1,
              limit: 10,
              totalPages: 1,
              hasNextPage: false,
              hasPrevPage: false,
            },
          );
        }
      } catch (err) {
        if (isMounted) {
          showToast(
            err.response?.data?.message ||
              "Failed to fetch companies. Please check your connection.",
            "error"
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadCompanies();

    return () => {
      isMounted = false;
    };
  }, [page, limit, search, statusFilter, sortBy, sortOrder, refreshTrigger]);

  // Form input change handler
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (formErrors[name]) {
      setFormErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

  // Client-side manual form validation
  const validateForm = () => {
    const errors = {};
    const nameTrimmed = formData.name?.trim() || "";
    if (!nameTrimmed) {
      errors.name = "Company name is required";
    } else if (nameTrimmed.length < 2) {
      errors.name = "Company name must be at least 2 characters";
    } else if (nameTrimmed.length > 100) {
      errors.name = "Company name cannot exceed 100 characters";
    }

    const emailTrimmed = formData.email?.trim() || "";
    if (!emailTrimmed) {
      errors.email = "Company email is required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
      errors.email = "Please provide a valid company email address";
    }

    const websiteTrimmed = formData.website?.trim() || "";
    if (websiteTrimmed) {
      if (!/^https?:\/\//i.test(websiteTrimmed)) {
        errors.website = "Website must begin with http:// or https://";
      } else if (websiteTrimmed.length > 255) {
        errors.website = "Website cannot exceed 255 characters";
      }
    }

    const phoneTrimmed = formData.phone?.trim() || "";
    if (phoneTrimmed && phoneTrimmed.length > 25) {
      errors.phone = "Phone number cannot exceed 25 characters";
    }

    const industryTrimmed = formData.industry?.trim() || "";
    if (industryTrimmed && industryTrimmed.length > 100) {
      errors.industry = "Industry cannot exceed 100 characters";
    }

    const addressTrimmed = formData.address?.trim() || "";
    if (addressTrimmed && addressTrimmed.length > 500) {
      errors.address = "Address cannot exceed 500 characters";
    }

    const descTrimmed = formData.description?.trim() || "";
    if (descTrimmed && descTrimmed.length > 1000) {
      errors.description = "Description cannot exceed 1000 characters";
    }

    return errors;
  };

  // Open Create Modal
  const handleOpenCreate = () => {
    setFormData(INITIAL_FORM_STATE);
    setFormErrors({});
    setShowCreateModal(true);
  };

  // Submit Create Company
  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    const validationErrors = validateForm();
    if (Object.keys(validationErrors).length > 0) {
      setFormErrors(validationErrors);
      return;
    }
    setFormErrors({});

    setIsSubmitting(true);
    try {
      const payload = {
        name: formData.name.trim(),
        email: formData.email.trim(),
        phone: formData.phone?.trim() || null,
        website: formData.website?.trim() || null,
        industry: formData.industry?.trim() || null,
        companySize: formData.companySize || null,
        description: formData.description?.trim() || null,
        address: formData.address?.trim() || null,
        logo: formData.logo?.trim() || null,
        status: formData.status || "PENDING",
      };

      const res = await createCompany(payload);
      if (res.success) {
        showToast(`Company "${res.data.company.name}" created successfully.`, "success");
        setShowCreateModal(false);
        setLoading(true);
        triggerRefresh();
      }
    } catch (err) {
      if (err.response?.data?.errors) {
        const fieldErrors = {};
        err.response.data.errors.forEach((issue) => {
          fieldErrors[issue.field] = issue.message;
        });
        setFormErrors(fieldErrors);
      } else {
        showToast(err.response?.data?.message || "Failed to create company.", "error");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open Edit Modal
  const handleOpenEdit = (company) => {
    setSelectedCompany(company);
    setFormData({
      name: company.name || "",
      email: company.email || "",
      phone: company.phone || "",
      website: company.website || "",
      industry: company.industry || "",
      companySize: company.companySize || "",
      description: company.description || "",
      address: company.address || "",
      logo: company.logo || "",
    });
    setFormErrors({});
    setShowEditModal(true);
  };

  // Submit Edit Company
  const handleEditSubmit = async (e) => {
    e.preventDefault();
    const validationErrors = validateForm();
    if (Object.keys(validationErrors).length > 0) {
      setFormErrors(validationErrors);
      return;
    }
    setFormErrors({});

    setIsSubmitting(true);
    try {
      const payload = {
        name: formData.name.trim(),
        email: formData.email.trim(),
        phone: formData.phone?.trim() || null,
        website: formData.website?.trim() || null,
        industry: formData.industry?.trim() || null,
        companySize: formData.companySize || null,
        description: formData.description?.trim() || null,
        address: formData.address?.trim() || null,
        logo: formData.logo?.trim() || null,
      };

      const res = await updateCompany(selectedCompany._id, payload);
      if (res.success) {
        showToast(`Company "${res.data.company.name}" updated successfully.`, "success");
        setShowEditModal(false);
        setLoading(true);
        triggerRefresh();
      }
    } catch (err) {
      if (err.response?.data?.errors) {
        const fieldErrors = {};
        err.response.data.errors.forEach((issue) => {
          fieldErrors[issue.field] = issue.message;
        });
        setFormErrors(fieldErrors);
      } else {
        showToast(err.response?.data?.message || "Failed to update company.", "error");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open View Modal
  const handleOpenView = async (company) => {
    setSelectedCompany(company);
    setShowViewModal(true);
    setViewSubscription(null);
    setLoadingViewSub(true);
    try {
      const res = await getCompanySubscription(company._id);
      if (res.success) {
        setViewSubscription(res.data.subscription);
      }
    } catch (_) {
      // Non-blocking
    } finally {
      setLoadingViewSub(false);
    }
  };

  // Open Subscription Management Modal
  const handleOpenSubscription = (company) => {
    setCompanyForSubscription(company);
    setShowSubscriptionModal(true);
  };

  // Open Company Admins Management Modal
  const handleOpenAdmins = (company) => {
    setCompanyForAdmins(company);
    setShowAdminModal(true);
  };

  // Open Status Change Modal
  const handleOpenStatus = (company) => {
    setSelectedCompany(company);
    setNewStatus(company.status);
    setShowStatusModal(true);
  };

  // Submit Status Change
  const handleStatusSubmit = async () => {
    if (!newStatus || newStatus === selectedCompany.status) {
      setShowStatusModal(false);
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await updateCompanyStatus(selectedCompany._id, newStatus);
      if (res.success) {
        showToast(
          `Company "${selectedCompany.name}" status updated to ${newStatus}.`,
          "success"
        );
        setShowStatusModal(false);
        setLoading(true);
        triggerRefresh();
      }
    } catch (err) {
      showToast(err.response?.data?.message || "Failed to update company status.", "error");
    } finally {
      setIsSubmitting(false);
    }
  };


  // Helper for Status Badge (clean badge without icon in the status field)
  const renderStatusBadge = (status) => {
    switch (status) {
      case "ACTIVE":
        return (
          <span className="badge rounded-pill bg-success-subtle text-success border border-success-subtle px-2 py-1">
            ● Active
          </span>
        );
      case "SUSPENDED":
        return (
          <span className="badge rounded-pill bg-danger-subtle text-danger border border-danger-subtle px-2 py-1">
            ● Suspended
          </span>
        );
      case "INACTIVE":
        return (
          <span className="badge rounded-pill bg-secondary-subtle text-secondary border border-secondary-subtle px-2 py-1">
            ● Inactive
          </span>
        );
      case "PENDING":
      default:
        return (
          <span className="badge rounded-pill bg-warning-subtle text-warning-emphasis border border-warning-subtle px-2 py-1">
            ● Pending
          </span>
        );
    }
  };

  // Helper for Status Action Icon (displays current status icon on the status change action button)
  const renderStatusActionIcon = (status) => {
    switch (status) {
      case "ACTIVE":
        return <i className="bi bi-check-circle-fill text-success" />;
      case "PENDING":
        return <i className="bi bi-clock-history text-warning" />;
      case "SUSPENDED":
        return <i className="bi bi-pause-circle-fill text-danger" />;
      case "INACTIVE":
        return <i className="bi bi-dash-circle-fill text-secondary" />;
      default:
        return <i className="bi bi-gear-fill text-muted" />;
    }
  };

  return (
    <div className="iq-page-content" style={{ paddingBottom: "110px" }}>
      {/* Page Header */}
      {!embedded ? (
        <div className="iq-page-header d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
          <div>
            <h1 className="iq-page-title mb-1">Company Management</h1>
            <p className="iq-page-subtitle mb-0">
              Provision, monitor, and manage client companies on Interviqo.
            </p>
          </div>
          <div>
            <button
              type="button"
              className="iq-btn iq-btn-primary d-inline-flex align-items-center gap-2"
              onClick={handleOpenCreate}
            >
              <span>+</span>
              <span>Create Company</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
          <div>
            <h2 className="h4 fw-bold mb-1">Company Directory & Provisioning</h2>
            <p className="text-muted small mb-0">
              Manage client companies, view subscriptions, and control platform access.
            </p>
          </div>
          <div>
            <button
              type="button"
              className="iq-btn iq-btn-primary d-inline-flex align-items-center gap-2"
              onClick={handleOpenCreate}
            >
              <span>+</span>
              <span>Create Company</span>
            </button>
          </div>
        </div>
      )}

      {/* Filter and Search Bar Card — toasts handle all notifications */}

      <div className="iq-card mb-4">
        <div className="iq-card-body p-3">
          <div className="row g-2 align-items-center">
            {/* Search Input */}
            <div className="col-12 col-md-4">
              <div className="input-group">
                <span className="input-group-text border-end-0 text-muted">
                  <i className="bi bi-search" />
                </span>
                <input
                  type="text"
                  className="form-control border-start-0 ps-0"
                  placeholder="Search by company name or email..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
                {search && (
                  <button
                    className="btn btn-outline-secondary border-start-0"
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setPage(1);
                    }}
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            {/* Status Filter */}
            <div className="col-6 col-md-3">
              <select
                className="form-select"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="PENDING">Pending</option>
                <option value="SUSPENDED">Suspended</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>

            {/* Sort Dropdown */}
            <div className="col-6 col-md-3">
              <select
                className="form-select"
                value={`${sortBy}-${sortOrder}`}
                onChange={(e) => {
                  const [field, order] = e.target.value.split("-");
                  setSortBy(field);
                  setSortOrder(order);
                  setPage(1);
                }}
              >
                <option value="createdAt-desc">Newest First</option>
                <option value="createdAt-asc">Oldest First</option>
                <option value="name-asc">Name (A-Z)</option>
                <option value="name-desc">Name (Z-A)</option>
                <option value="status-asc">Status</option>
              </select>
            </div>

            {/* Per-Page Limit */}
            <div className="col-12 col-md-2">
              <select
                className="form-select"
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
              >
                <option value={10}>10 per page</option>
                <option value={25}>25 per page</option>
                <option value={50}>50 per page</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Companies Table Card */}
      <div className="iq-card">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr className="small text-uppercase text-muted">
                <th style={{ width: "30%" }}>Company</th>
                <th style={{ width: "20%" }}>Industry & Size</th>
                <th style={{ width: "20%" }}>Contact</th>
                <th style={{ width: "12%" }}>Status</th>
                <th style={{ width: "18%" }} className="text-end pe-3">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="5" className="text-center py-5">
                    <div className="spinner-border text-primary mb-2" role="status">
                      <span className="visually-hidden">Loading...</span>
                    </div>
                    <div className="text-muted small">Loading companies...</div>
                  </td>
                </tr>
              ) : companies.length === 0 ? (
                <tr>
                  <td colSpan="5" className="py-5 text-center">
                    <div className="iq-empty-box py-5 px-4 mx-auto text-center" style={{ maxWidth: "440px" }}>
                      <div
                        className="rounded-circle d-inline-flex align-items-center justify-content-center bg-light border mb-3 text-secondary"
                        style={{ width: "48px", height: "48px" }}
                      >
                        <i className="bi bi-buildings fs-4" />
                      </div>
                      <h3 className="h6 fw-bold mb-1 text-dark">No companies registered yet</h3>
                      <p className="text-muted small mb-4" style={{ maxWidth: "340px", margin: "0 auto" }}>
                        {search || statusFilter !== "ALL"
                          ? "No companies match your search or filter criteria."
                          : "Register your first client organization to start onboarding teams and managing subscriptions."}
                      </p>
                      {search || statusFilter !== "ALL" ? (
                        <button
                          type="button"
                          className="iq-btn iq-btn-secondary btn-sm"
                          onClick={() => {
                            setSearch("");
                            setStatusFilter("ALL");
                            setPage(1);
                          }}
                        >
                          Reset Filters
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="iq-btn iq-btn-primary btn-sm"
                          onClick={handleOpenCreate}
                        >
                          + Create First Company
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                companies.map((company) => (
                  <tr key={company._id}>
                    {/* Company Name & Website */}
                    <td>
                      <div className="d-flex align-items-center gap-3">
                        {company.logo ? (
                          <img
                            src={company.logo}
                            alt={company.name}
                            className="rounded-2 border"
                            style={{ width: "38px", height: "38px", objectFit: "cover" }}
                            onError={(e) => {
                              e.currentTarget.style.display = "none";
                            }}
                          />
                        ) : (
                          <div
                            className="rounded-2 d-flex align-items-center justify-content-center text-white fw-bold shadow-sm"
                            style={{
                              width: "38px",
                              height: "38px",
                              background: "linear-gradient(135deg, #635bff 0%, #8b85ff 100%)",
                              flexShrink: 0,
                              fontSize: "14px",
                            }}
                          >
                            {company.name ? company.name.charAt(0).toUpperCase() : "C"}
                          </div>
                        )}
                        <div>
                          <div className="fw-semibold text-dark">{company.name}</div>
                          {company.website ? (
                            <a
                              href={company.website}
                              target="_blank"
                              rel="noreferrer"
                              className="text-muted small text-decoration-none d-inline-flex align-items-center gap-1"
                            >
                              <span>{company.website.replace(/^https?:\/\//, "")}</span>
                              <i className="bi bi-box-arrow-up-right" style={{ fontSize: "10px" }} />
                            </a>
                          ) : (
                            <span className="text-muted small">—</span>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Industry & Size */}
                    <td>
                      <div className="small fw-medium text-dark">
                        {company.industry || "General"}
                      </div>
                      <div className="text-muted small">
                        {company.companySize ? `${company.companySize} employees` : "Size not set"}
                      </div>
                    </td>

                    {/* Contact */}
                    <td>
                      <div className="small text-dark">{company.email}</div>
                      <div className="text-muted small">{company.phone || "—"}</div>
                    </td>

                    {/* Status */}
                    <td>{renderStatusBadge(company.status)}</td>

                    {/* Actions */}
                    <td className="text-end pe-3">
                      <div className="d-inline-flex align-items-center gap-1">
                        <button
                          type="button"
                          className="iq-action-btn"
                          title="Manage Company Admins"
                          onClick={() => handleOpenAdmins(company)}
                        >
                          <i className="bi bi-people-fill text-info" />
                        </button>
                        <button
                          type="button"
                          className="iq-action-btn"
                          title="Manage Subscription Plan"
                          onClick={() => handleOpenSubscription(company)}
                        >
                          <i className="bi bi-credit-card-2-front-fill text-warning" />
                        </button>
                        <button
                          type="button"
                          className="iq-action-btn"
                          title="View Company Details"
                          onClick={() => handleOpenView(company)}
                        >
                          <i className="bi bi-eye-fill text-secondary" />
                        </button>
                        <button
                          type="button"
                          className="iq-action-btn"
                          title="Edit Company Details"
                          onClick={() => handleOpenEdit(company)}
                        >
                          <i className="bi bi-pencil-square text-primary" />
                        </button>
                        <button
                          type="button"
                          className="iq-action-btn"
                          title={`Current Status: ${company.status} (Click to change status)`}
                          onClick={() => handleOpenStatus(company)}
                        >
                          {renderStatusActionIcon(company.status)}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer - shifted with right margin & clear spacing away from AI Assistant */}
        {!loading && pagination.total > 0 && (
          <div className="p-3 border-top d-flex flex-wrap align-items-center justify-content-between gap-3">
            <div className="text-muted small">
              Showing{" "}
              <strong>
                {(pagination.page - 1) * pagination.limit + 1}
              </strong>{" "}
              to{" "}
              <strong>
                {Math.min(
                  pagination.page * pagination.limit,
                  pagination.total,
                )}
              </strong>{" "}
              of <strong>{pagination.total}</strong> companies
            </div>
            <div className="btn-group btn-group-sm shadow-sm me-md-5 pe-md-4">
              <button
                type="button"
                className="btn btn-outline-secondary"
                disabled={!pagination.hasPrevPage}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <i className="bi bi-chevron-left me-1"></i>Previous
              </button>
              <button type="button" className="btn btn-outline-secondary disabled fw-semibold">
                Page {pagination.page} of {pagination.totalPages}
              </button>
              <button
                type="button"
                className="btn btn-outline-secondary"
                disabled={!pagination.hasNextPage}
                onClick={() => setPage((p) => p + 1)}
              >
                Next<i className="bi bi-chevron-right ms-1"></i>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ===================== CREATE COMPANY MODAL ===================== */}
      {showCreateModal && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
        >
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header border-bottom">
                <h5 className="modal-title fw-bold">Create New Company</h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowCreateModal(false)}
                ></button>
              </div>
              <form onSubmit={handleCreateSubmit} noValidate>
                <div className="modal-body p-4">
                  <div className="row g-3">
                    <div className="col-12 col-md-6">
                      <label className="iq-form-label">
                        Company Name <span className="text-danger">*</span>
                      </label>
                      <input
                        type="text"
                        name="name"
                        className={`iq-form-control ${
                          formErrors.name ? "is-invalid" : ""
                        }`}
                        placeholder="e.g. Acme Corporation"
                        value={formData.name}
                        onChange={handleInputChange}
                        ref={firstFieldRef}
                      />
                      {formErrors.name && (
                        <div className="text-danger small mt-1 d-flex align-items-center gap-1">
                          <i className="bi bi-exclamation-circle" />
                          <span>{formErrors.name}</span>
                        </div>
                      )}
                    </div>

                    <div className="col-12 col-md-6">
                      <label className="iq-form-label">
                        Company Email <span className="text-danger">*</span>
                      </label>
                      <input
                        type="email"
                        name="email"
                        className={`iq-form-control ${
                          formErrors.email ? "is-invalid" : ""
                        }`}
                        placeholder="e.g. contact@acme.com"
                        value={formData.email}
                        onChange={handleInputChange}
                      />
                      {formErrors.email && (
                        <div className="text-danger small mt-1 d-flex align-items-center gap-1">
                          <i className="bi bi-exclamation-circle" />
                          <span>{formErrors.email}</span>
                        </div>
                      )}
                    </div>

                    <div className="col-12 col-md-6">
                      <label className="iq-form-label">Phone</label>
                      <input
                        type="text"
                        name="phone"
                        className={`iq-form-control ${
                          formErrors.phone ? "is-invalid" : ""
                        }`}
                        placeholder="e.g. +1 555-0199"
                        value={formData.phone}
                        onChange={handleInputChange}
                      />
                      {formErrors.phone && (
                        <div className="text-danger small mt-1 d-flex align-items-center gap-1">
                          <i className="bi bi-exclamation-circle" />
                          <span>{formErrors.phone}</span>
                        </div>
                      )}
                    </div>

                    <div className="col-12 col-md-6">
                      <label className="iq-form-label">Website</label>
                      <input
                        type="text"
                        name="website"
                        className={`iq-form-control ${
                          formErrors.website ? "is-invalid" : ""
                        }`}
                        placeholder="e.g. https://acme.com"
                        value={formData.website}
                        onChange={handleInputChange}
                      />
                      {formErrors.website && (
                        <div className="text-danger small mt-1 d-flex align-items-center gap-1">
                          <i className="bi bi-exclamation-circle" />
                          <span>{formErrors.website}</span>
                        </div>
                      )}
                    </div>

                    <div className="col-12 col-md-6">
                      <label className="iq-form-label">Industry</label>
                      <input
                        type="text"
                        name="industry"
                        className={`iq-form-control ${
                          formErrors.industry ? "is-invalid" : ""
                        }`}
                        placeholder="e.g. Fintech, Healthcare, SaaS"
                        value={formData.industry}
                        onChange={handleInputChange}
                      />
                      {formErrors.industry && (
                        <div className="text-danger small mt-1 d-flex align-items-center gap-1">
                          <i className="bi bi-exclamation-circle" />
                          <span>{formErrors.industry}</span>
                        </div>
                      )}
                    </div>

                    <div className="col-12 col-md-6">
                      <label className="iq-form-label">Company Size</label>
                      <select
                        name="companySize"
                        className="form-select"
                        value={formData.companySize}
                        onChange={handleInputChange}
                      >
                        <option value="">Select size...</option>
                        {COMPANY_SIZES.map((size) => (
                          <option key={size} value={size}>
                            {size} employees
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="col-12">
                      <label className="iq-form-label">Address</label>
                      <input
                        type="text"
                        name="address"
                        className={`iq-form-control ${
                          formErrors.address ? "is-invalid" : ""
                        }`}
                        placeholder="e.g. 100 Main St, Suite 200, New York, NY"
                        value={formData.address}
                        onChange={handleInputChange}
                      />
                      {formErrors.address && (
                        <div className="text-danger small mt-1 d-flex align-items-center gap-1">
                          <i className="bi bi-exclamation-circle" />
                          <span>{formErrors.address}</span>
                        </div>
                      )}
                    </div>

                    <div className="col-12">
                      <label className="iq-form-label">Description</label>
                      <textarea
                        name="description"
                        rows="3"
                        className={`iq-form-control ${
                          formErrors.description ? "is-invalid" : ""
                        }`}
                        placeholder="Brief overview of the company..."
                        value={formData.description}
                        onChange={handleInputChange}
                      ></textarea>
                      {formErrors.description && (
                        <div className="text-danger small mt-1 d-flex align-items-center gap-1">
                          <i className="bi bi-exclamation-circle" />
                          <span>{formErrors.description}</span>
                        </div>
                      )}
                    </div>

                    <div className="col-12 col-md-6">
                      <label className="iq-form-label">Initial Status</label>
                      <select
                        name="status"
                        className="form-select"
                        value={formData.status}
                        onChange={handleInputChange}
                      >
                        <option value="PENDING">Pending Verification</option>
                        <option value="ACTIVE">Active</option>
                        <option value="SUSPENDED">Suspended</option>
                        <option value="INACTIVE">Inactive</option>
                      </select>
                    </div>
                  </div>
                </div>
                <div className="modal-footer border-top bg-light">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setShowCreateModal(false)}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="iq-btn iq-btn-primary"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? "Creating..." : "Create Company"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ===================== EDIT COMPANY MODAL ===================== */}
      {showEditModal && selectedCompany && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
        >
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header border-bottom">
                <h5 className="modal-title fw-bold">
                  Edit Company: {selectedCompany.name}
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowEditModal(false)}
                ></button>
              </div>
              <form onSubmit={handleEditSubmit} noValidate>
                <div className="modal-body p-4">
                  <div className="row g-3">
                    <div className="col-12 col-md-6">
                      <label className="iq-form-label">
                        Company Name <span className="text-danger">*</span>
                      </label>
                      <input
                        type="text"
                        name="name"
                        className={`iq-form-control ${
                          formErrors.name ? "is-invalid" : ""
                        }`}
                        value={formData.name}
                        onChange={handleInputChange}
                      />
                      {formErrors.name && (
                        <div className="text-danger small mt-1 d-flex align-items-center gap-1">
                          <i className="bi bi-exclamation-circle" />
                          <span>{formErrors.name}</span>
                        </div>
                      )}
                    </div>

                    <div className="col-12 col-md-6">
                      <label className="iq-form-label">
                        Company Email <span className="text-danger">*</span>
                      </label>
                      <input
                        type="email"
                        name="email"
                        className={`iq-form-control ${
                          formErrors.email ? "is-invalid" : ""
                        }`}
                        value={formData.email}
                        onChange={handleInputChange}
                      />
                      {formErrors.email && (
                        <div className="text-danger small mt-1 d-flex align-items-center gap-1">
                          <i className="bi bi-exclamation-circle" />
                          <span>{formErrors.email}</span>
                        </div>
                      )}
                    </div>

                    <div className="col-12 col-md-6">
                      <label className="iq-form-label">Phone</label>
                      <input
                        type="text"
                        name="phone"
                        className={`iq-form-control ${
                          formErrors.phone ? "is-invalid" : ""
                        }`}
                        value={formData.phone}
                        onChange={handleInputChange}
                      />
                      {formErrors.phone && (
                        <div className="text-danger small mt-1 d-flex align-items-center gap-1">
                          <i className="bi bi-exclamation-circle" />
                          <span>{formErrors.phone}</span>
                        </div>
                      )}
                    </div>

                    <div className="col-12 col-md-6">
                      <label className="iq-form-label">Website</label>
                      <input
                        type="text"
                        name="website"
                        className={`iq-form-control ${
                          formErrors.website ? "is-invalid" : ""
                        }`}
                        value={formData.website}
                        onChange={handleInputChange}
                      />
                      {formErrors.website && (
                        <div className="text-danger small mt-1 d-flex align-items-center gap-1">
                          <i className="bi bi-exclamation-circle" />
                          <span>{formErrors.website}</span>
                        </div>
                      )}
                    </div>

                    <div className="col-12 col-md-6">
                      <label className="iq-form-label">Industry</label>
                      <input
                        type="text"
                        name="industry"
                        className={`iq-form-control ${
                          formErrors.industry ? "is-invalid" : ""
                        }`}
                        value={formData.industry}
                        onChange={handleInputChange}
                      />
                      {formErrors.industry && (
                        <div className="text-danger small mt-1 d-flex align-items-center gap-1">
                          <i className="bi bi-exclamation-circle" />
                          <span>{formErrors.industry}</span>
                        </div>
                      )}
                    </div>

                    <div className="col-12 col-md-6">
                      <label className="iq-form-label">Company Size</label>
                      <select
                        name="companySize"
                        className="form-select"
                        value={formData.companySize}
                        onChange={handleInputChange}
                      >
                        <option value="">Select size...</option>
                        {COMPANY_SIZES.map((size) => (
                          <option key={size} value={size}>
                            {size} employees
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="col-12">
                      <label className="iq-form-label">Address</label>
                      <input
                        type="text"
                        name="address"
                        className={`iq-form-control ${
                          formErrors.address ? "is-invalid" : ""
                        }`}
                        value={formData.address}
                        onChange={handleInputChange}
                      />
                      {formErrors.address && (
                        <div className="text-danger small mt-1 d-flex align-items-center gap-1">
                          <i className="bi bi-exclamation-circle" />
                          <span>{formErrors.address}</span>
                        </div>
                      )}
                    </div>

                    <div className="col-12">
                      <label className="iq-form-label">Description</label>
                      <textarea
                        name="description"
                        rows="3"
                        className={`iq-form-control ${
                          formErrors.description ? "is-invalid" : ""
                        }`}
                        value={formData.description}
                        onChange={handleInputChange}
                      ></textarea>
                      {formErrors.description && (
                        <div className="text-danger small mt-1 d-flex align-items-center gap-1">
                          <i className="bi bi-exclamation-circle" />
                          <span>{formErrors.description}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <div className="modal-footer border-top bg-light">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setShowEditModal(false)}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="iq-btn iq-btn-primary"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? "Saving Changes..." : "Save Changes"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ===================== VIEW COMPANY DETAILS MODAL ===================== */}
      {showViewModal && selectedCompany && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
        >
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header border-bottom">
                <div className="d-flex align-items-center gap-3">
                  <div
                    className="rounded-circle d-flex align-items-center justify-content-center text-white fw-bold"
                    style={{
                      width: "44px",
                      height: "44px",
                      backgroundColor: "#635bff",
                      fontSize: "18px",
                    }}
                  >
                    {selectedCompany.name?.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <h5 className="modal-title fw-bold mb-0">
                      {selectedCompany.name}
                    </h5>
                    <div className="text-muted small">
                      {selectedCompany.industry || "General Industry"}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowViewModal(false)}
                ></button>
              </div>
              <div className="modal-body p-4">
                <div className="row g-4">
                  {/* Status Banner */}
                  <div className="col-12">
                    <div className="p-3 bg-light rounded d-flex align-items-center justify-content-between">
                      <span className="text-muted small fw-medium">
                        Current Company Status:
                      </span>
                      <div>{renderStatusBadge(selectedCompany.status)}</div>
                    </div>
                  </div>

                  {/* General Info */}
                  <div className="col-12 col-md-6">
                    <h6 className="fw-bold text-dark border-bottom pb-2">
                      Contact Information
                    </h6>
                    <div className="mb-2">
                      <span className="text-muted small d-block">Email Address</span>
                      <span className="fw-medium text-dark">{selectedCompany.email}</span>
                    </div>
                    <div className="mb-2">
                      <span className="text-muted small d-block">Phone Number</span>
                      <span className="fw-medium text-dark">
                        {selectedCompany.phone || "—"}
                      </span>
                    </div>
                    <div className="mb-2">
                      <span className="text-muted small d-block">Website</span>
                      {selectedCompany.website ? (
                        <a
                          href={selectedCompany.website}
                          target="_blank"
                          rel="noreferrer"
                          className="text-primary text-decoration-none"
                        >
                          {selectedCompany.website} ↗
                        </a>
                      ) : (
                        "—"
                      )}
                    </div>
                    <div>
                      <span className="text-muted small d-block">Office Address</span>
                      <span className="fw-medium text-dark">
                        {selectedCompany.address || "—"}
                      </span>
                    </div>
                  </div>

                  {/* Operations & Metadata */}
                  <div className="col-12 col-md-6">
                    <h6 className="fw-bold text-dark border-bottom pb-2">
                      Company Overview
                    </h6>
                    <div className="mb-2">
                      <span className="text-muted small d-block">Company Size</span>
                      <span className="fw-medium text-dark">
                        {selectedCompany.companySize
                          ? `${selectedCompany.companySize} employees`
                          : "Not specified"}
                      </span>
                    </div>
                    <div className="mb-2">
                      <span className="text-muted small d-block">Registered By</span>
                      <span className="fw-medium text-dark">
                        {selectedCompany.createdBy
                          ? `${selectedCompany.createdBy.firstName} ${selectedCompany.createdBy.lastName} (${selectedCompany.createdBy.email})`
                          : "Super Admin"}
                      </span>
                    </div>
                    <div className="mb-2">
                      <span className="text-muted small d-block">Registration Date</span>
                      <span className="fw-medium text-dark">
                        {new Date(selectedCompany.createdAt).toLocaleDateString(
                          undefined,
                          {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          },
                        )}
                      </span>
                    </div>
                  </div>

                  {/* Subscription Overview */}
                  <div className="col-12">
                    <div className="p-3 bg-light rounded border d-flex flex-wrap align-items-center justify-content-between gap-3">
                      <div>
                        <h6 className="fw-bold text-dark mb-1">Subscription Plan</h6>
                        {loadingViewSub ? (
                          <span className="text-muted small">Loading subscription details...</span>
                        ) : viewSubscription ? (
                          <div className="d-flex flex-wrap align-items-center gap-2 mt-1">
                            <span className="badge bg-primary text-white">
                              {viewSubscription.plan}
                            </span>
                            <span
                              className={`badge rounded-pill ${
                                viewSubscription.status === "ACTIVE"
                                  ? "bg-success-subtle text-success border border-success-subtle"
                                  : "bg-warning-subtle text-warning-emphasis border border-warning-subtle"
                              }`}
                            >
                              ● {viewSubscription.status}
                            </span>
                            <span className="small text-muted">
                              ₹{viewSubscription.price?.toLocaleString("en-IN") || viewSubscription.price} / {viewSubscription.billingCycle?.toLowerCase()}
                            </span>
                            {viewSubscription.endDate && (
                              <span className="small text-secondary">
                                &bull; Valid until {new Date(viewSubscription.endDate).toLocaleDateString()}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-muted small">No subscription plan assigned yet.</span>
                        )}
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary"
                        onClick={() => {
                          setShowViewModal(false);
                          handleOpenSubscription(selectedCompany);
                        }}
                      >
                        💳 {viewSubscription ? "Manage Plan" : "+ Assign Plan"}
                      </button>
                    </div>
                  </div>

                  {/* Description */}
                  {selectedCompany.description && (
                    <div className="col-12">
                      <h6 className="fw-bold text-dark border-bottom pb-2">
                        About Company
                      </h6>
                      <p className="text-secondary small mb-0">
                        {selectedCompany.description}
                      </p>
                    </div>
                  )}
                </div>
              </div>
              <div className="modal-footer border-top bg-light">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowViewModal(false)}
                >
                  Close
                </button>
                <button
                  type="button"
                  className="iq-btn iq-btn-primary"
                  onClick={() => {
                    setShowViewModal(false);
                    handleOpenEdit(selectedCompany);
                  }}
                >
                  Edit Company
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================== STATUS CHANGE CONFIRMATION MODAL ===================== */}
      {showStatusModal && selectedCompany && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header border-bottom">
                <h5 className="modal-title fw-bold">
                  Status Management: {selectedCompany.name}
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowStatusModal(false)}
                ></button>
              </div>
              <div className="modal-body p-4">
                {/* Current Status Banner */}
                <div className="p-3 bg-light rounded d-flex align-items-center justify-content-between mb-3 border">
                  <span className="text-muted small fw-medium">
                    Current Company Status:
                  </span>
                  <div>{renderStatusBadge(selectedCompany.status)}</div>
                </div>

                <p className="text-muted small mb-3">
                  Select a new operational status for <strong>{selectedCompany.name}</strong>:
                </p>

                {/* 4 Status Option Cards with 4 Distinct Icons */}
                <div className="row g-2 mb-3">
                  {[
                    {
                      value: "ACTIVE",
                      label: "Active",
                      desc: "Fully operational & permitted",
                      icon: "bi bi-check-circle-fill",
                      color: "text-success",
                      activeBorder: "border-success bg-success-subtle",
                    },
                    {
                      value: "PENDING",
                      label: "Pending",
                      desc: "Awaiting approval or setup",
                      icon: "bi bi-clock-history",
                      color: "text-warning",
                      activeBorder: "border-warning bg-warning-subtle",
                    },
                    {
                      value: "SUSPENDED",
                      label: "Suspended",
                      desc: "Restrict workspace access",
                      icon: "bi bi-pause-circle-fill",
                      color: "text-danger",
                      activeBorder: "border-danger bg-danger-subtle",
                    },
                    {
                      value: "INACTIVE",
                      label: "Inactive",
                      desc: "Deactivated & archived",
                      icon: "bi bi-dash-circle-fill",
                      color: "text-secondary",
                      activeBorder: "border-secondary bg-secondary-subtle",
                    },
                  ].map((opt) => {
                    const isSelected = newStatus === opt.value;
                    const isCurrent = selectedCompany.status === opt.value;
                    return (
                      <div key={opt.value} className="col-12 col-md-6">
                        <div
                          className={`p-3 rounded border transition d-flex align-items-center gap-2 cursor-pointer ${
                            isSelected
                              ? `${opt.activeBorder} shadow-sm`
                              : "bg-light hover-bg"
                          }`}
                          style={{ cursor: "pointer" }}
                          onClick={() => setNewStatus(opt.value)}
                        >
                          <div className={`fs-5 ${opt.color} d-flex align-items-center`}>
                            <i className={opt.icon} />
                          </div>
                          <div className="flex-grow-1">
                            <div className="d-flex align-items-center gap-1">
                              <span className="fw-bold small text-dark">{opt.label}</span>
                              {isCurrent && (
                                <span
                                  className="badge bg-secondary-subtle text-secondary py-0 px-1"
                                  style={{ fontSize: "10px" }}
                                >
                                  Current
                                </span>
                              )}
                            </div>
                            <div className="text-muted" style={{ fontSize: "11px" }}>
                              {opt.desc}
                            </div>
                          </div>
                          <input
                            type="radio"
                            name="companyStatusRadio"
                            checked={isSelected}
                            onChange={() => setNewStatus(opt.value)}
                            className="form-check-input mt-0"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {newStatus === "SUSPENDED" && (
                  <div className="alert alert-danger border-0 small mb-0 d-flex align-items-center gap-2">
                    <i className="bi bi-pause-circle-fill fs-5" />
                    <div>
                      ⚠️ <strong>Warning:</strong> Suspending a company blocks its
                      administrators, recruiters, and interviewers from accessing the
                      workspace and conducting interviews.
                    </div>
                  </div>
                )}

                {newStatus === "INACTIVE" && (
                  <div className="alert alert-secondary border-0 small mb-0 d-flex align-items-center gap-2">
                    <i className="bi bi-dash-circle-fill fs-5" />
                    <div>
                      ℹ️ <strong>Notice:</strong> Deactivating a company archives its
                      workspace until reactivated by a Super Admin.
                    </div>
                  </div>
                )}

                {newStatus === "ACTIVE" && selectedCompany.status !== "ACTIVE" && (
                  <div className="alert alert-success border-0 small mb-0 d-flex align-items-center gap-2">
                    <i className="bi bi-check-circle-fill fs-5" />
                    <div>
                      ✓ <strong>Ready:</strong> Activating this company will restore
                      full workspace permissions for all company users.
                    </div>
                  </div>
                )}
              </div>
              <div className="modal-footer border-top bg-light">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowStatusModal(false)}
                  disabled={isSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={`btn ${
                    newStatus === "SUSPENDED" || newStatus === "INACTIVE"
                      ? "btn-danger"
                      : "btn-success"
                  }`}
                  onClick={handleStatusSubmit}
                  disabled={isSubmitting || newStatus === selectedCompany.status}
                >
                  {isSubmitting
                    ? "Updating..."
                    : `Confirm ${newStatus}`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Module B: Company Admin Management Modal */}
      <CompanyAdminModal
        company={companyForAdmins}
        isOpen={showAdminModal}
        onClose={() => {
          setShowAdminModal(false);
          setCompanyForAdmins(null);
          triggerRefresh();
        }}
      />

      {/* Module C: Subscription Management Modal */}
      <SubscriptionModal
        company={companyForSubscription}
        isOpen={showSubscriptionModal}
        onClose={() => {
          setShowSubscriptionModal(false);
          setCompanyForSubscription(null);
        }}
        onSubscriptionUpdated={() => {
          triggerRefresh();
        }}
      />
    </div>
  );
}

export default CompanyManagement;
