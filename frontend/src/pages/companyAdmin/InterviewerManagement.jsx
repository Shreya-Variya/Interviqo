import { useState, useEffect, useRef, useCallback } from "react";
import usePageTitle from "../../hooks/usePageTitle";
import { useToast } from "../../hooks/useToast";
import {
  getInterviewers,
  createInterviewer,
  updateInterviewer,
  updateInterviewerStatus,
  resendInterviewerSetupEmail,
} from "../../services/interviewerService";

const INITIAL_FORM_STATE = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
};

function InterviewerManagement({ embedded = false, onMutated = null }) {
  usePageTitle(embedded ? null : "Interviewer Management");
  const { showToast } = useToast();

  // Listing state
  const [interviewers, setInterviewers] = useState([]);
  const [company, setCompany] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState("desc");
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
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
  const [selectedInterviewer, setSelectedInterviewer] = useState(null);

  // Form states
  const [formData, setFormData] = useState(INITIAL_FORM_STATE);
  const [formErrors, setFormErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resendingId, setResendingId] = useState(null);

  const firstInputRef = useRef(null);

  // Load interviewers
  const fetchInterviewers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getInterviewers({
        page,
        limit,
        search: search.trim() || undefined,
        status: statusFilter,
        sortBy,
        sortOrder,
      });

      if (res.success) {
        setInterviewers(res.data.interviewers || []);
        setCompany(res.data.company || null);
        setPagination(
          res.data.pagination || {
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
      showToast(
        err.response?.data?.message || "Failed to load interviewers list",
        "error",
      );
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, statusFilter, sortBy, sortOrder, showToast]);

  useEffect(() => {
    fetchInterviewers();
  }, [fetchInterviewers]);

  // Focus management on modal open
  useEffect(() => {
    if (showCreateModal || showEditModal) {
      const timer = setTimeout(() => firstInputRef.current?.focus(), 80);
      return () => clearTimeout(timer);
    }
  }, [showCreateModal, showEditModal]);

  // Input change handler
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (formErrors[name]) {
      setFormErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

  // Manual Form Validation (Create)
  const validateCreateForm = () => {
    const errors = {};
    if (!formData.firstName?.trim()) {
      errors.firstName = "First name is required";
    } else if (formData.firstName.trim().length < 2) {
      errors.firstName = "First name must be at least 2 characters";
    }

    if (!formData.lastName?.trim()) {
      errors.lastName = "Last name is required";
    } else if (formData.lastName.trim().length < 2) {
      errors.lastName = "Last name must be at least 2 characters";
    }

    if (!formData.email?.trim()) {
      errors.email = "Corporate email is required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      errors.email = "Please enter a valid email address";
    }

    if (formData.phone?.trim() && formData.phone.trim().length > 25) {
      errors.phone = "Phone number cannot exceed 25 characters";
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Manual Form Validation (Edit)
  const validateEditForm = () => {
    const errors = {};
    if (!formData.firstName?.trim()) {
      errors.firstName = "First name is required";
    } else if (formData.firstName.trim().length < 2) {
      errors.firstName = "First name must be at least 2 characters";
    }

    if (!formData.lastName?.trim()) {
      errors.lastName = "Last name is required";
    } else if (formData.lastName.trim().length < 2) {
      errors.lastName = "Last name must be at least 2 characters";
    }

    if (formData.phone?.trim() && formData.phone.trim().length > 25) {
      errors.phone = "Phone number cannot exceed 25 characters";
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Create interviewer submit
  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!validateCreateForm()) return;

    setIsSubmitting(true);
    try {
      const res = await createInterviewer({
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
        email: formData.email.trim(),
        phone: formData.phone.trim() || null,
      });

      if (res.success) {
        showToast(
          `Interviewer "${res.data.interviewer.firstName} ${res.data.interviewer.lastName}" invited successfully! An onboarding email with a setup link has been dispatched.`,
          "success",
        );
        setShowCreateModal(false);
        setFormData(INITIAL_FORM_STATE);
        fetchInterviewers();
        onMutated?.();
      }
    } catch (err) {
      if (err.response?.data?.errors) {
        const fieldErrors = {};
        err.response.data.errors.forEach((issue) => {
          fieldErrors[issue.field] = issue.message;
        });
        setFormErrors(fieldErrors);
      } else {
        showToast(
          err.response?.data?.message || "Failed to invite interviewer",
          "error",
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open Edit Modal
  const handleOpenEdit = (interviewer) => {
    setSelectedInterviewer(interviewer);
    setFormData({
      firstName: interviewer.firstName || "",
      lastName: interviewer.lastName || "",
      email: interviewer.email || "",
      phone: interviewer.phone || "",
    });
    setFormErrors({});
    setShowEditModal(true);
  };

  // Edit interviewer submit
  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!validateEditForm()) return;

    setIsSubmitting(true);
    try {
      const res = await updateInterviewer(selectedInterviewer._id, {
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
        phone: formData.phone.trim() || null,
      });

      if (res.success) {
        showToast(
          `Interviewer "${res.data.interviewer.firstName} ${res.data.interviewer.lastName}" updated successfully`,
          "success",
        );
        setShowEditModal(false);
        fetchInterviewers();
        onMutated?.();
      }
    } catch (err) {
      showToast(
        err.response?.data?.message || "Failed to update interviewer details",
        "error",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open View Modal
  const handleOpenView = (interviewer) => {
    setSelectedInterviewer(interviewer);
    setShowViewModal(true);
  };

  // Open Status Confirmation Modal
  const handleOpenStatus = (interviewer) => {
    setSelectedInterviewer(interviewer);
    setShowStatusModal(true);
  };

  // Status toggle submit
  const handleStatusSubmit = async () => {
    if (!selectedInterviewer) return;

    setIsSubmitting(true);
    try {
      const newStatus = !selectedInterviewer.isActive;
      const res = await updateInterviewerStatus(selectedInterviewer._id, newStatus);

      if (res.success) {
        showToast(
          `Interviewer "${selectedInterviewer.firstName} ${selectedInterviewer.lastName}" ${
            newStatus ? "activated" : "deactivated"
          } successfully.`,
          "success",
        );
        setShowStatusModal(false);
        fetchInterviewers();
        onMutated?.();
      }
    } catch (err) {
      showToast(
        err.response?.data?.message || "Failed to update interviewer status",
        "error",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Resend setup email
  const handleResendInvite = async (interviewer) => {
    setResendingId(interviewer._id);
    try {
      const res = await resendInterviewerSetupEmail(interviewer._id);
      showToast(
        res.message || `Setup link dispatched to ${interviewer.email}`,
        "success",
      );
      fetchInterviewers();
      onMutated?.();
    } catch (err) {
      showToast(
        err.response?.data?.message || "Failed to resend setup invitation",
        "error",
      );
    } finally {
      setResendingId(null);
    }
  };

  const isCompanyEligible =
    company?.status !== "SUSPENDED" && company?.status !== "INACTIVE";

  return (
    <div className={embedded ? "iq-embedded-management" : "iq-page-content"}>
      {/* Header */}
      {!embedded ? (
        <div className="iq-page-header d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
          <div>
            <h1 className="iq-page-title mb-1">Interviewer Management</h1>
            <p className="iq-page-subtitle mb-0">
              Provision, monitor, and manage technical interviewers and evaluation panels for{" "}
              <strong>{company?.name || "your company"}</strong>.
            </p>
          </div>

          <div>
            <button
              type="button"
              className="iq-btn iq-btn-primary d-inline-flex align-items-center gap-2"
              onClick={() => {
                setFormData(INITIAL_FORM_STATE);
                setFormErrors({});
                setShowCreateModal(true);
              }}
              disabled={!isCompanyEligible}
              title={
                !isCompanyEligible
                  ? "Workspace is suspended or inactive"
                  : "Invite a new interviewer"
              }
            >
              <i className="bi bi-person-plus-fill" />
              <span>Invite Interviewer</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
          <div>
            <h3 className="h6 fw-bold mb-1 text-dark">Interviewer Panel & Evaluators</h3>
            <p className="text-muted small mb-0">
              Technical interviewers, domain experts, and scorecard reviewers.
            </p>
          </div>
          <div>
            <button
              type="button"
              className="iq-btn iq-btn-primary btn-sm d-inline-flex align-items-center gap-2"
              onClick={() => {
                setFormData(INITIAL_FORM_STATE);
                setFormErrors({});
                setShowCreateModal(true);
              }}
              disabled={!isCompanyEligible}
              title={
                !isCompanyEligible
                  ? "Workspace is suspended or inactive"
                  : "Invite a new interviewer"
              }
            >
              <i className="bi bi-person-plus-fill" />
              <span>Invite Interviewer</span>
            </button>
          </div>
        </div>
      )}

      {/* Filter / Search Bar */}
      <div className="iq-card mb-4">
        <div className="iq-card-body p-3">
          <div className="row g-2 align-items-center">
            {/* Search */}
            <div className="col-12 col-md-5">
              <div className="input-group input-group-sm">
                <span className="input-group-text bg-light border-end-0 text-muted">
                  <i className="bi bi-search" />
                </span>
                <input
                  type="text"
                  className="form-control border-start-0 ps-0"
                  placeholder="Search by name or corporate email..."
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
                    title="Clear search"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>

            {/* Status Filter */}
            <div className="col-6 col-md-3">
              <select
                className="form-select form-select-sm"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active Only</option>
                <option value="INACTIVE">Deactivated Only</option>
              </select>
            </div>

            {/* Sort Field */}
            <div className="col-6 col-md-3">
              <select
                className="form-select form-select-sm"
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value);
                  setPage(1);
                }}
              >
                <option value="createdAt">Date Created</option>
                <option value="firstName">First Name</option>
                <option value="lastName">Last Name</option>
                <option value="email">Email Address</option>
              </select>
            </div>

            {/* Sort Direction Toggle */}
            <div className="col-12 col-md-1 text-md-end">
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm w-100"
                onClick={() =>
                  setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))
                }
                title={`Sort ${sortOrder === "asc" ? "Descending" : "Ascending"}`}
              >
                <i
                  className={`bi ${
                    sortOrder === "asc"
                      ? "bi-sort-alpha-down"
                      : "bi-sort-alpha-up-alt"
                  }`}
                />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Interviewer List Card */}
      <div className="iq-card">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light small">
              <tr>
                <th className="ps-3" style={{ minWidth: "220px" }}>
                  Interviewer
                </th>
                <th style={{ minWidth: "180px" }}>Contact</th>
                <th style={{ minWidth: "130px" }}>Status</th>
                <th style={{ minWidth: "140px" }}>Setup Status</th>
                <th style={{ minWidth: "120px" }}>Date Added</th>
                <th className="text-end pe-3" style={{ minWidth: "140px" }}>
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="6" className="text-center py-5">
                    <div className="spinner-border text-primary" role="status">
                      <span className="visually-hidden">Loading...</span>
                    </div>
                    <div className="text-muted small mt-2">
                      Loading interviewer directory...
                    </div>
                  </td>
                </tr>
              ) : interviewers.length === 0 ? (
                <tr>
                  <td colSpan="6" className="text-center py-5">
                    <div className="iq-empty-state-icon mb-2">
                      <i
                        className="bi bi-person-badge text-muted"
                        style={{ fontSize: "2.5rem" }}
                      />
                    </div>
                    <h5 className="fw-semibold text-dark mb-1">
                      No interviewers found
                    </h5>
                    <p className="text-muted small mb-3">
                      {search || statusFilter !== "ALL"
                        ? "No interviewers matched your active filter or search criteria."
                        : `No technical interviewers have been added to ${
                            company?.name || "your company"
                          } yet.`}
                    </p>
                    {isCompanyEligible && !search && statusFilter === "ALL" && (
                      <button
                        type="button"
                        className="iq-btn iq-btn-primary btn-sm"
                        onClick={() => {
                          setFormData(INITIAL_FORM_STATE);
                          setFormErrors({});
                          setShowCreateModal(true);
                        }}
                      >
                        + Invite First Interviewer
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                interviewers.map((interviewer) => {
                  const initials = `${interviewer.firstName?.[0] || ""}${
                    interviewer.lastName?.[0] || ""
                  }`.toUpperCase() || "I";

                  return (
                    <tr key={interviewer._id}>
                      {/* Interviewer Avatar & Name */}
                      <td className="ps-3">
                        <div className="d-flex align-items-center gap-2">
                          <div
                            className="rounded-circle d-flex align-items-center justify-content-center text-white fw-bold shadow-sm"
                            style={{
                              width: "36px",
                              height: "36px",
                              background:
                                "linear-gradient(135deg, #0ea5e9 0%, #2563eb 100%)",
                              fontSize: "12px",
                              flexShrink: 0,
                            }}
                          >
                            {initials}
                          </div>
                          <div>
                            <div className="fw-semibold text-dark">
                              {interviewer.firstName} {interviewer.lastName}
                            </div>
                            <div className="text-muted small d-flex align-items-center gap-1">
                              <span>Technical Interviewer</span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Contact */}
                      <td>
                        <div className="small text-dark">{interviewer.email}</div>
                        <div className="text-muted small">
                          {interviewer.phone || "—"}
                        </div>
                      </td>

                      {/* Status */}
                      <td>
                        {interviewer.isActive ? (
                          <span className="badge rounded-pill bg-success-subtle text-success border border-success-subtle px-2 py-1">
                            ● Active
                          </span>
                        ) : (
                          <span className="badge rounded-pill bg-secondary-subtle text-secondary border border-secondary-subtle px-2 py-1">
                            ● Deactivated
                          </span>
                        )}
                      </td>

                      {/* Account Setup */}
                      <td>
                        {interviewer.isEmailVerified ? (
                          <span className="badge rounded-pill bg-primary-subtle text-primary border border-primary-subtle px-2 py-1">
                            ✓ Password Set
                          </span>
                        ) : (
                          <span className="badge rounded-pill bg-warning-subtle text-warning-emphasis border border-warning-subtle px-2 py-1">
                            ⏳ Pending Setup
                          </span>
                        )}
                      </td>

                      {/* Created At */}
                      <td className="small text-muted">
                        {interviewer.createdAt
                          ? new Date(interviewer.createdAt).toLocaleDateString()
                          : "—"}
                      </td>

                      {/* Actions */}
                      <td className="text-end pe-3">
                        <div className="d-inline-flex align-items-center gap-1">
                          {/* View */}
                          <button
                            type="button"
                            className="iq-action-btn"
                            title="View Interviewer Details"
                            onClick={() => handleOpenView(interviewer)}
                          >
                            <i className="bi bi-eye-fill text-secondary" />
                          </button>

                          {/* Edit */}
                          <button
                            type="button"
                            className="iq-action-btn"
                            title="Edit Interviewer Profile"
                            onClick={() => handleOpenEdit(interviewer)}
                          >
                            <i className="bi bi-pencil-square text-primary" />
                          </button>

                          {/* Activate / Deactivate */}
                          <button
                            type="button"
                            className="iq-action-btn"
                            title={
                              interviewer.isActive
                                ? "Deactivate Interviewer"
                                : "Activate Interviewer"
                            }
                            onClick={() => handleOpenStatus(interviewer)}
                          >
                            <i
                              className={`bi ${
                                interviewer.isActive
                                  ? "bi-person-x-fill text-danger"
                                  : "bi-person-check-fill text-success"
                              }`}
                            />
                          </button>

                          {/* Resend Setup Email */}
                          {!interviewer.isEmailVerified && (
                            <button
                              type="button"
                              className="iq-action-btn"
                              title="Resend Account Setup Email"
                              disabled={resendingId === interviewer._id}
                              onClick={() => handleResendInvite(interviewer)}
                            >
                              {resendingId === interviewer._id ? (
                                <span
                                  className="spinner-border spinner-border-sm"
                                  role="status"
                                />
                              ) : (
                                <i className="bi bi-send-fill text-info" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {!loading && pagination.total > 0 && (
          <div className="p-3 border-top d-flex flex-wrap align-items-center justify-content-between gap-2">
            <div className="text-muted small">
              Showing{" "}
              <strong>
                {(pagination.page - 1) * pagination.limit + 1}
              </strong>{" "}
              to{" "}
              <strong>
                {Math.min(pagination.page * pagination.limit, pagination.total)}
              </strong>{" "}
              of <strong>{pagination.total}</strong> interviewers
            </div>

            <div className="btn-group btn-group-sm">
              <button
                type="button"
                className="btn btn-outline-secondary"
                disabled={!pagination.hasPrevPage}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                ← Previous
              </button>
              <button
                type="button"
                className="btn btn-outline-secondary disabled"
              >
                Page {pagination.page} of {pagination.totalPages}
              </button>
              <button
                type="button"
                className="btn btn-outline-secondary"
                disabled={!pagination.hasNextPage}
                onClick={() =>
                  setPage((p) => Math.min(pagination.totalPages, p + 1))
                }
              >
                Next →
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* MODAL 1: Invite Interviewer */}
      {/* ================================================================= */}
      {showCreateModal && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.6)" }}
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow-lg">
              <div className="modal-header border-bottom bg-light">
                <div className="d-flex align-items-center gap-2">
                  <div
                    className="rounded-circle d-flex align-items-center justify-content-center text-primary"
                    style={{
                      width: "32px",
                      height: "32px",
                      background: "rgba(14, 165, 233, 0.12)",
                    }}
                  >
                    <i className="bi bi-person-plus-fill" />
                  </div>
                  <div>
                    <h5 className="modal-title fs-6 fw-bold mb-0">
                      Invite Technical Interviewer
                    </h5>
                    <p className="text-muted small mb-0">
                      Send a secure invitation to join your evaluation panel
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowCreateModal(false)}
                  disabled={isSubmitting}
                />
              </div>

              <form onSubmit={handleCreateSubmit} noValidate>
                <div className="modal-body p-4">
                  {/* Alert on company workspace status */}
                  <div className="alert alert-info py-2 px-3 small d-flex align-items-center gap-2 mb-3">
                    <i className="bi bi-info-circle-fill" />
                    <span>
                      The interviewer will receive a single-use setup link valid
                      for 24 hours to create their password.
                    </span>
                  </div>

                  {/* First Name & Last Name */}
                  <div className="row g-3 mb-3">
                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold text-dark">
                        First Name <span className="text-danger">*</span>
                      </label>
                      <input
                        ref={firstInputRef}
                        type="text"
                        name="firstName"
                        className={`iq-form-control ${
                          formErrors.firstName ? "is-invalid" : ""
                        }`}
                        placeholder="e.g. Alex"
                        value={formData.firstName}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                      />
                      {formErrors.firstName && (
                        <div className="invalid-feedback small">
                          {formErrors.firstName}
                        </div>
                      )}
                    </div>

                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold text-dark">
                        Last Name <span className="text-danger">*</span>
                      </label>
                      <input
                        type="text"
                        name="lastName"
                        className={`iq-form-control ${
                          formErrors.lastName ? "is-invalid" : ""
                        }`}
                        placeholder="e.g. Rivera"
                        value={formData.lastName}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                      />
                      {formErrors.lastName && (
                        <div className="invalid-feedback small">
                          {formErrors.lastName}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Corporate Email */}
                  <div className="mb-3">
                    <label className="form-label small fw-semibold text-dark">
                      Corporate Email Address <span className="text-danger">*</span>
                    </label>
                    <input
                      type="email"
                      name="email"
                      className={`iq-form-control ${
                        formErrors.email ? "is-invalid" : ""
                      }`}
                      placeholder="e.g. alex.rivera@company.com"
                      value={formData.email}
                      onChange={handleInputChange}
                      disabled={isSubmitting}
                    />
                    {formErrors.email ? (
                      <div className="invalid-feedback small">
                        {formErrors.email}
                      </div>
                    ) : (
                      <div className="form-text small text-muted">
                        Setup invitation will be delivered to this inbox.
                      </div>
                    )}
                  </div>

                  {/* Contact Phone (Optional) */}
                  <div className="mb-2">
                    <label className="form-label small fw-semibold text-dark">
                      Phone Number{" "}
                      <span className="text-muted fw-normal">(Optional)</span>
                    </label>
                    <input
                      type="tel"
                      name="phone"
                      className={`iq-form-control ${
                        formErrors.phone ? "is-invalid" : ""
                      }`}
                      placeholder="e.g. +91 9876543210"
                      value={formData.phone}
                      onChange={handleInputChange}
                      disabled={isSubmitting}
                    />
                    {formErrors.phone && (
                      <div className="invalid-feedback small">
                        {formErrors.phone}
                      </div>
                    )}
                  </div>
                </div>

                <div className="modal-footer border-top bg-light px-4 py-3">
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm"
                    onClick={() => setShowCreateModal(false)}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="iq-btn iq-btn-primary btn-sm d-inline-flex align-items-center gap-2"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? (
                      <>
                        <span
                          className="spinner-border spinner-border-sm"
                          role="status"
                        />
                        <span>Dispatching Invitation...</span>
                      </>
                    ) : (
                      <>
                        <i className="bi bi-send-check" />
                        <span>Send Setup Invitation</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 2: Edit Interviewer */}
      {/* ================================================================= */}
      {showEditModal && selectedInterviewer && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.6)" }}
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow-lg">
              <div className="modal-header border-bottom bg-light">
                <div className="d-flex align-items-center gap-2">
                  <div
                    className="rounded-circle d-flex align-items-center justify-content-center text-primary"
                    style={{
                      width: "32px",
                      height: "32px",
                      background: "rgba(14, 165, 233, 0.12)",
                    }}
                  >
                    <i className="bi bi-pencil-square" />
                  </div>
                  <div>
                    <h5 className="modal-title fs-6 fw-bold mb-0">
                      Edit Interviewer Profile
                    </h5>
                    <p className="text-muted small mb-0">
                      Update contact details for {selectedInterviewer.firstName}{" "}
                      {selectedInterviewer.lastName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowEditModal(false)}
                  disabled={isSubmitting}
                />
              </div>

              <form onSubmit={handleEditSubmit} noValidate>
                <div className="modal-body p-4">
                  {/* Immutable Email Banner */}
                  <div className="mb-3">
                    <label className="form-label small fw-semibold text-muted">
                      Corporate Email (Non-editable)
                    </label>
                    <input
                      type="text"
                      className="iq-form-control bg-light text-muted"
                      value={selectedInterviewer.email}
                      disabled
                      readOnly
                    />
                    <div className="form-text small text-muted">
                      Email address is locked to maintain identity and security.
                    </div>
                  </div>

                  {/* First Name & Last Name */}
                  <div className="row g-3 mb-3">
                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold text-dark">
                        First Name <span className="text-danger">*</span>
                      </label>
                      <input
                        ref={firstInputRef}
                        type="text"
                        name="firstName"
                        className={`iq-form-control ${
                          formErrors.firstName ? "is-invalid" : ""
                        }`}
                        value={formData.firstName}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                      />
                      {formErrors.firstName && (
                        <div className="invalid-feedback small">
                          {formErrors.firstName}
                        </div>
                      )}
                    </div>

                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold text-dark">
                        Last Name <span className="text-danger">*</span>
                      </label>
                      <input
                        type="text"
                        name="lastName"
                        className={`iq-form-control ${
                          formErrors.lastName ? "is-invalid" : ""
                        }`}
                        value={formData.lastName}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                      />
                      {formErrors.lastName && (
                        <div className="invalid-feedback small">
                          {formErrors.lastName}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Phone */}
                  <div className="mb-2">
                    <label className="form-label small fw-semibold text-dark">
                      Phone Number{" "}
                      <span className="text-muted fw-normal">(Optional)</span>
                    </label>
                    <input
                      type="tel"
                      name="phone"
                      className={`iq-form-control ${
                        formErrors.phone ? "is-invalid" : ""
                      }`}
                      placeholder="e.g. +91 9876543210"
                      value={formData.phone}
                      onChange={handleInputChange}
                      disabled={isSubmitting}
                    />
                    {formErrors.phone && (
                      <div className="invalid-feedback small">
                        {formErrors.phone}
                      </div>
                    )}
                  </div>
                </div>

                <div className="modal-footer border-top bg-light px-4 py-3">
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm"
                    onClick={() => setShowEditModal(false)}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="iq-btn iq-btn-primary btn-sm d-inline-flex align-items-center gap-2"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? (
                      <>
                        <span
                          className="spinner-border spinner-border-sm"
                          role="status"
                        />
                        <span>Saving Changes...</span>
                      </>
                    ) : (
                      <>
                        <i className="bi bi-check-circle" />
                        <span>Save Changes</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 3: View Interviewer Details */}
      {/* ================================================================= */}
      {showViewModal && selectedInterviewer && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.6)" }}
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow-lg">
              <div className="modal-header border-bottom bg-light">
                <div className="d-flex align-items-center gap-2">
                  <div
                    className="rounded-circle d-flex align-items-center justify-content-center text-primary"
                    style={{
                      width: "32px",
                      height: "32px",
                      background: "rgba(14, 165, 233, 0.12)",
                    }}
                  >
                    <i className="bi bi-eye-fill" />
                  </div>
                  <div>
                    <h5 className="modal-title fs-6 fw-bold mb-0">
                      Interviewer Profile
                    </h5>
                    <p className="text-muted small mb-0">
                      Full workspace member details
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowViewModal(false)}
                />
              </div>

              <div className="modal-body p-4">
                <div className="d-flex align-items-center gap-3 mb-4 pb-3 border-bottom">
                  <div
                    className="rounded-circle d-flex align-items-center justify-content-center text-white fw-bold shadow-sm"
                    style={{
                      width: "56px",
                      height: "56px",
                      background:
                        "linear-gradient(135deg, #0ea5e9 0%, #2563eb 100%)",
                      fontSize: "18px",
                      flexShrink: 0,
                    }}
                  >
                    {`${selectedInterviewer.firstName?.[0] || ""}${
                      selectedInterviewer.lastName?.[0] || ""
                    }`.toUpperCase()}
                  </div>
                  <div>
                    <h4 className="fs-5 fw-bold text-dark mb-1">
                      {selectedInterviewer.firstName} {selectedInterviewer.lastName}
                    </h4>
                    <div className="d-flex flex-wrap gap-2">
                      <span className="badge rounded-pill bg-info-subtle text-info border border-info-subtle px-2 py-1">
                        Technical Interviewer
                      </span>
                      {selectedInterviewer.isActive ? (
                        <span className="badge rounded-pill bg-success-subtle text-success border border-success-subtle px-2 py-1">
                          ● Active
                        </span>
                      ) : (
                        <span className="badge rounded-pill bg-secondary-subtle text-secondary border border-secondary-subtle px-2 py-1">
                          ● Deactivated
                        </span>
                      )}
                      {selectedInterviewer.isEmailVerified ? (
                        <span className="badge rounded-pill bg-primary-subtle text-primary border border-primary-subtle px-2 py-1">
                          ✓ Setup Completed
                        </span>
                      ) : (
                        <span className="badge rounded-pill bg-warning-subtle text-warning-emphasis border border-warning-subtle px-2 py-1">
                          ⏳ Invitation Pending
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="row g-3">
                  <div className="col-sm-6">
                    <span className="text-muted small d-block">Email Address</span>
                    <span className="fw-semibold text-dark">
                      {selectedInterviewer.email}
                    </span>
                  </div>

                  <div className="col-sm-6">
                    <span className="text-muted small d-block">Phone Number</span>
                    <span className="fw-semibold text-dark">
                      {selectedInterviewer.phone || "Not provided"}
                    </span>
                  </div>

                  <div className="col-sm-6">
                    <span className="text-muted small d-block">Company Workspace</span>
                    <span className="fw-semibold text-dark">
                      {company?.name || "Company"}
                    </span>
                  </div>

                  <div className="col-sm-6">
                    <span className="text-muted small d-block">Account Status</span>
                    <span className="fw-semibold text-dark">
                      {selectedInterviewer.isActive ? "Authorized" : "Suspended / Inactive"}
                    </span>
                  </div>

                  <div className="col-sm-6">
                    <span className="text-muted small d-block">Onboarded On</span>
                    <span className="text-dark">
                      {selectedInterviewer.createdAt
                        ? new Date(selectedInterviewer.createdAt).toLocaleString()
                        : "—"}
                    </span>
                  </div>

                  <div className="col-sm-6">
                    <span className="text-muted small d-block">Last Updated</span>
                    <span className="text-dark">
                      {selectedInterviewer.updatedAt
                        ? new Date(selectedInterviewer.updatedAt).toLocaleString()
                        : "—"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="modal-footer border-top bg-light px-4 py-3">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setShowViewModal(false)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 4: Confirm Activate / Deactivate Interviewer */}
      {/* ================================================================= */}
      {showStatusModal && selectedInterviewer && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.6)" }}
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow-lg">
              <div className="modal-header border-bottom bg-light">
                <div className="d-flex align-items-center gap-2">
                  <div
                    className={`rounded-circle d-flex align-items-center justify-content-center ${
                      selectedInterviewer.isActive
                        ? "text-danger bg-danger-subtle"
                        : "text-success bg-success-subtle"
                    }`}
                    style={{ width: "32px", height: "32px" }}
                  >
                    <i
                      className={`bi ${
                        selectedInterviewer.isActive
                          ? "bi-person-x-fill"
                          : "bi-person-check-fill"
                      }`}
                    />
                  </div>
                  <div>
                    <h5 className="modal-title fs-6 fw-bold mb-0">
                      {selectedInterviewer.isActive
                        ? "Deactivate Interviewer"
                        : "Reactivate Interviewer"}
                    </h5>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowStatusModal(false)}
                  disabled={isSubmitting}
                />
              </div>

              <div className="modal-body p-4">
                <p className="text-dark mb-2">
                  Are you sure you want to{" "}
                  <strong>
                    {selectedInterviewer.isActive ? "deactivate" : "reactivate"}
                  </strong>{" "}
                  <strong>
                    {selectedInterviewer.firstName} {selectedInterviewer.lastName}
                  </strong>{" "}
                  (<em>{selectedInterviewer.email}</em>)?
                </p>

                {selectedInterviewer.isActive ? (
                  <div className="alert alert-warning py-2 px-3 small d-flex align-items-start gap-2 mb-0">
                    <i className="bi bi-exclamation-triangle-fill text-warning mt-1" />
                    <div>
                      <strong>Security Note:</strong> Deactivating will
                      immediately revoke all active sessions and refresh tokens.
                      The interviewer will no longer be able to log in or conduct
                      assigned interview rounds.
                    </div>
                  </div>
                ) : (
                  <div className="alert alert-success py-2 px-3 small d-flex align-items-start gap-2 mb-0">
                    <i className="bi bi-check-circle-fill text-success mt-1" />
                    <div>
                      Reactivating will restore login access and allow the
                      interviewer to participate in technical rounds and submit
                      evaluations.
                    </div>
                  </div>
                )}
              </div>

              <div className="modal-footer border-top bg-light px-4 py-3">
                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm"
                  onClick={() => setShowStatusModal(false)}
                  disabled={isSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={`btn btn-sm d-inline-flex align-items-center gap-2 ${
                    selectedInterviewer.isActive ? "btn-danger" : "btn-success"
                  }`}
                  onClick={handleStatusSubmit}
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <>
                      <span
                        className="spinner-border spinner-border-sm"
                        role="status"
                      />
                      <span>Updating...</span>
                    </>
                  ) : (
                    <span>
                      {selectedInterviewer.isActive
                        ? "Yes, Deactivate"
                        : "Yes, Reactivate"}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default InterviewerManagement;
