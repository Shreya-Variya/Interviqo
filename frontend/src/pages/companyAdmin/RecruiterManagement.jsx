import { useState, useEffect, useRef, useCallback } from "react";
import usePageTitle from "../../hooks/usePageTitle";
import { useToast } from "../../hooks/useToast";
import {
  getRecruiters,
  createRecruiter,
  updateRecruiter,
  updateRecruiterStatus,
  resendRecruiterSetupEmail,
} from "../../services/recruiterService";

const INITIAL_FORM_STATE = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
};

function RecruiterManagement({ embedded = false, onMutated = null }) {
  usePageTitle(embedded ? null : "Recruiter Management");
  const { showToast } = useToast();

  // Listing state
  const [recruiters, setRecruiters] = useState([]);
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
  const [selectedRecruiter, setSelectedRecruiter] = useState(null);

  // Form states
  const [formData, setFormData] = useState(INITIAL_FORM_STATE);
  const [formErrors, setFormErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resendingId, setResendingId] = useState(null);

  const firstInputRef = useRef(null);

  // Load recruiters
  const fetchRecruiters = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getRecruiters({
        page,
        limit,
        search: search.trim() || undefined,
        status: statusFilter,
        sortBy,
        sortOrder,
      });

      if (res.success) {
        setRecruiters(res.data.recruiters || []);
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
        err.response?.data?.message || "Failed to load recruiters list",
        "error",
      );
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, statusFilter, sortBy, sortOrder, showToast]);

  useEffect(() => {
    fetchRecruiters();
  }, [fetchRecruiters]);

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

  // Create recruiter submit
  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!validateCreateForm()) return;

    setIsSubmitting(true);
    try {
      const res = await createRecruiter({
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
        email: formData.email.trim(),
        phone: formData.phone.trim() || null,
      });

      if (res.success) {
        showToast(
          `Recruiter "${res.data.recruiter.firstName} ${res.data.recruiter.lastName}" invited successfully! An onboarding email with a setup link has been dispatched.`,
          "success",
        );
        setShowCreateModal(false);
        setFormData(INITIAL_FORM_STATE);
        fetchRecruiters();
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
          err.response?.data?.message || "Failed to invite recruiter",
          "error",
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open Edit Modal
  const handleOpenEdit = (recruiter) => {
    setSelectedRecruiter(recruiter);
    setFormData({
      firstName: recruiter.firstName || "",
      lastName: recruiter.lastName || "",
      email: recruiter.email || "",
      phone: recruiter.phone || "",
    });
    setFormErrors({});
    setShowEditModal(true);
  };

  // Edit recruiter submit
  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!validateEditForm()) return;

    setIsSubmitting(true);
    try {
      const res = await updateRecruiter(selectedRecruiter._id, {
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
        phone: formData.phone.trim() || null,
      });

      if (res.success) {
        showToast(
          `Recruiter "${res.data.recruiter.firstName} ${res.data.recruiter.lastName}" updated successfully`,
          "success",
        );
        setShowEditModal(false);
        fetchRecruiters();
        onMutated?.();
      }
    } catch (err) {
      showToast(
        err.response?.data?.message || "Failed to update recruiter details",
        "error",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open View Modal
  const handleOpenView = (recruiter) => {
    setSelectedRecruiter(recruiter);
    setShowViewModal(true);
  };

  // Open Status Confirmation Modal
  const handleOpenStatus = (recruiter) => {
    setSelectedRecruiter(recruiter);
    setShowStatusModal(true);
  };

  // Status toggle submit
  const handleStatusSubmit = async () => {
    if (!selectedRecruiter) return;

    setIsSubmitting(true);
    try {
      const newStatus = !selectedRecruiter.isActive;
      const res = await updateRecruiterStatus(selectedRecruiter._id, newStatus);

      if (res.success) {
        showToast(
          `Recruiter "${selectedRecruiter.firstName} ${selectedRecruiter.lastName}" ${
            newStatus ? "activated" : "deactivated"
          } successfully.`,
          "success",
        );
        setShowStatusModal(false);
        fetchRecruiters();
        onMutated?.();
      }
    } catch (err) {
      showToast(
        err.response?.data?.message || "Failed to update recruiter status",
        "error",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Resend setup email
  const handleResendInvite = async (recruiter) => {
    setResendingId(recruiter._id);
    try {
      const res = await resendRecruiterSetupEmail(recruiter._id);
      showToast(
        res.message || `Setup link dispatched to ${recruiter.email}`,
        "success",
      );
      fetchRecruiters();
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
            <h1 className="iq-page-title mb-1">Recruiter Management</h1>
            <p className="iq-page-subtitle mb-0">
              Provision, monitor, and manage recruitment team members for{" "}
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
                  : "Invite a new recruiter"
              }
            >
              <i className="bi bi-person-plus-fill" />
              <span>Invite Recruiter</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
          <div>
            <h3 className="h6 fw-bold mb-1 text-dark">Recruiter Directory & Provisioning</h3>
            <p className="text-muted small mb-0">
              Active talent scouts, hiring coordinators, and pipeline managers.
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
                  : "Invite a new recruiter"
              }
            >
              <i className="bi bi-person-plus-fill" />
              <span>Invite Recruiter</span>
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

      {/* Recruiter List Card */}
      <div className="iq-card">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light small">
              <tr>
                <th className="ps-3" style={{ minWidth: "220px" }}>
                  Recruiter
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
                      Loading recruiter directory...
                    </div>
                  </td>
                </tr>
              ) : recruiters.length === 0 ? (
                <tr>
                  <td colSpan="6" className="text-center py-5">
                    <div className="iq-empty-state-icon mb-2">
                      <i
                        className="bi bi-people text-muted"
                        style={{ fontSize: "2.5rem" }}
                      />
                    </div>
                    <h5 className="fw-semibold text-dark mb-1">
                      No recruiters found
                    </h5>
                    <p className="text-muted small mb-3">
                      {search || statusFilter !== "ALL"
                        ? "No recruiters matched your active filter or search criteria."
                        : `No recruitment team members have been added to ${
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
                        + Invite First Recruiter
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                recruiters.map((recruiter) => {
                  const initials = `${recruiter.firstName?.[0] || ""}${
                    recruiter.lastName?.[0] || ""
                  }`.toUpperCase() || "R";

                  return (
                    <tr key={recruiter._id}>
                      {/* Recruiter Avatar & Name */}
                      <td className="ps-3">
                        <div className="d-flex align-items-center gap-2">
                          <div
                            className="rounded-circle d-flex align-items-center justify-content-center text-white fw-bold shadow-sm"
                            style={{
                              width: "36px",
                              height: "36px",
                              background:
                                "linear-gradient(135deg, #635bff 0%, #8b85ff 100%)",
                              fontSize: "12px",
                              flexShrink: 0,
                            }}
                          >
                            {initials}
                          </div>
                          <div>
                            <div className="fw-semibold text-dark">
                              {recruiter.firstName} {recruiter.lastName}
                            </div>
                            <div className="text-muted small d-flex align-items-center gap-1">
                              <span>Recruiter</span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Contact */}
                      <td>
                        <div className="small text-dark">{recruiter.email}</div>
                        <div className="text-muted small">
                          {recruiter.phone || "—"}
                        </div>
                      </td>

                      {/* Status */}
                      <td>
                        {recruiter.isActive ? (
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
                        {recruiter.isEmailVerified ? (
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
                        {recruiter.createdAt
                          ? new Date(recruiter.createdAt).toLocaleDateString()
                          : "—"}
                      </td>

                      {/* Actions */}
                      <td className="text-end pe-3">
                        <div className="d-inline-flex align-items-center gap-1">
                          {/* View */}
                          <button
                            type="button"
                            className="iq-action-btn"
                            title="View Recruiter Details"
                            onClick={() => handleOpenView(recruiter)}
                          >
                            <i className="bi bi-eye-fill text-secondary" />
                          </button>

                          {/* Edit */}
                          <button
                            type="button"
                            className="iq-action-btn"
                            title="Edit Recruiter Profile"
                            onClick={() => handleOpenEdit(recruiter)}
                          >
                            <i className="bi bi-pencil-square text-primary" />
                          </button>

                          {/* Activate / Deactivate */}
                          <button
                            type="button"
                            className="iq-action-btn"
                            title={
                              recruiter.isActive
                                ? "Deactivate Recruiter"
                                : "Activate Recruiter"
                            }
                            onClick={() => handleOpenStatus(recruiter)}
                          >
                            <i
                              className={`bi ${
                                recruiter.isActive
                                  ? "bi-person-x-fill text-danger"
                                  : "bi-person-check-fill text-success"
                              }`}
                            />
                          </button>

                          {/* Resend Setup Email */}
                          {!recruiter.isEmailVerified && (
                            <button
                              type="button"
                              className="iq-action-btn"
                              title="Resend Account Setup Email"
                              disabled={resendingId === recruiter._id}
                              onClick={() => handleResendInvite(recruiter)}
                            >
                              {resendingId === recruiter._id ? (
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
              of <strong>{pagination.total}</strong> recruiters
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
      {/* MODAL 1: Invite Recruiter */}
      {/* ================================================================= */}
      {showCreateModal && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.6)", zIndex: 1060 }}
          role="dialog"
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content shadow border-0">
              <div className="modal-header border-bottom px-4 py-3">
                <h5 className="modal-title fw-bold">Invite Recruiter</h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowCreateModal(false)}
                  disabled={isSubmitting}
                />
              </div>

              <form onSubmit={handleCreateSubmit} noValidate>
                <div className="modal-body p-4">
                  <p className="text-muted small mb-3">
                    An email invitation with a secure 24-hour setup link will be
                    automatically dispatched to the recruiter to set their password.
                  </p>

                  <div className="row g-3">
                    {/* First Name */}
                    <div className="col-12 col-sm-6">
                      <label className="iq-form-label">
                        First Name <span className="text-danger">*</span>
                      </label>
                      <input
                        type="text"
                        name="firstName"
                        ref={firstInputRef}
                        className={`iq-form-control ${
                          formErrors.firstName ? "is-invalid" : ""
                        }`}
                        placeholder="e.g. Rachel"
                        value={formData.firstName}
                        onChange={handleInputChange}
                      />
                      {formErrors.firstName && (
                        <div className="text-danger small mt-1 d-flex align-items-center gap-1">
                          <i className="bi bi-exclamation-circle" />
                          <span>{formErrors.firstName}</span>
                        </div>
                      )}
                    </div>

                    {/* Last Name */}
                    <div className="col-12 col-sm-6">
                      <label className="iq-form-label">
                        Last Name <span className="text-danger">*</span>
                      </label>
                      <input
                        type="text"
                        name="lastName"
                        className={`iq-form-control ${
                          formErrors.lastName ? "is-invalid" : ""
                        }`}
                        placeholder="e.g. Zane"
                        value={formData.lastName}
                        onChange={handleInputChange}
                      />
                      {formErrors.lastName && (
                        <div className="text-danger small mt-1 d-flex align-items-center gap-1">
                          <i className="bi bi-exclamation-circle" />
                          <span>{formErrors.lastName}</span>
                        </div>
                      )}
                    </div>

                    {/* Email */}
                    <div className="col-12">
                      <label className="iq-form-label">
                        Corporate Email <span className="text-danger">*</span>
                      </label>
                      <input
                        type="email"
                        name="email"
                        className={`iq-form-control ${
                          formErrors.email ? "is-invalid" : ""
                        }`}
                        placeholder="e.g. rachel.zane@company.com"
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

                    {/* Phone */}
                    <div className="col-12">
                      <label className="iq-form-label">Phone Number</label>
                      <input
                        type="text"
                        name="phone"
                        className={`iq-form-control ${
                          formErrors.phone ? "is-invalid" : ""
                        }`}
                        placeholder="e.g. +91 9876543210"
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
                  </div>
                </div>

                <div className="modal-footer border-top px-4 py-3 bg-light">
                  <button
                    type="button"
                    className="iq-btn iq-btn-outline btn-sm"
                    onClick={() => setShowCreateModal(false)}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="iq-btn iq-btn-primary btn-sm"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? (
                      <>
                        <span
                          className="spinner-border spinner-border-sm me-2"
                          role="status"
                        />
                        Sending Invitation...
                      </>
                    ) : (
                      "Send Invitation"
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 2: View Recruiter Details */}
      {/* ================================================================= */}
      {showViewModal && selectedRecruiter && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.6)", zIndex: 1060 }}
          role="dialog"
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content shadow border-0">
              <div className="modal-header border-bottom px-4 py-3">
                <h5 className="modal-title fw-bold">Recruiter Details</h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowViewModal(false)}
                />
              </div>

              <div className="modal-body p-4">
                {/* Profile Avatar Card */}
                <div className="d-flex align-items-center gap-3 p-3 bg-light rounded border mb-4">
                  <div
                    className="rounded-circle d-flex align-items-center justify-content-center text-white fw-bold shadow-sm"
                    style={{
                      width: "56px",
                      height: "56px",
                      background:
                        "linear-gradient(135deg, #635bff 0%, #8b85ff 100%)",
                      fontSize: "20px",
                    }}
                  >
                    {selectedRecruiter.firstName?.[0]}
                    {selectedRecruiter.lastName?.[0]}
                  </div>
                  <div>
                    <h5 className="mb-0 fw-bold text-dark">
                      {selectedRecruiter.firstName} {selectedRecruiter.lastName}
                    </h5>
                    <div className="text-muted small">
                      Talent Acquisition Specialist • {company?.name}
                    </div>
                  </div>
                </div>

                {/* Info Grid */}
                <div className="row g-3">
                  <div className="col-12 col-sm-6">
                    <span className="text-muted small d-block">
                      Email Address
                    </span>
                    <span className="fw-medium text-dark">
                      {selectedRecruiter.email}
                    </span>
                  </div>

                  <div className="col-12 col-sm-6">
                    <span className="text-muted small d-block">
                      Phone Number
                    </span>
                    <span className="text-dark">
                      {selectedRecruiter.phone || "Not specified"}
                    </span>
                  </div>

                  <div className="col-12 col-sm-6">
                    <span className="text-muted small d-block">
                      Account Status
                    </span>
                    {selectedRecruiter.isActive ? (
                      <span className="badge rounded-pill bg-success-subtle text-success border border-success-subtle px-2 py-1">
                        ● Active
                      </span>
                    ) : (
                      <span className="badge rounded-pill bg-secondary-subtle text-secondary border border-secondary-subtle px-2 py-1">
                        ● Deactivated
                      </span>
                    )}
                  </div>

                  <div className="col-12 col-sm-6">
                    <span className="text-muted small d-block">
                      Email Setup Status
                    </span>
                    {selectedRecruiter.isEmailVerified ? (
                      <span className="badge rounded-pill bg-primary-subtle text-primary border border-primary-subtle px-2 py-1">
                        ✓ Password Set
                      </span>
                    ) : (
                      <span className="badge rounded-pill bg-warning-subtle text-warning-emphasis border border-warning-subtle px-2 py-1">
                        ⏳ Pending Setup
                      </span>
                    )}
                  </div>

                  <div className="col-12 col-sm-6">
                    <span className="text-muted small d-block">Added On</span>
                    <span className="text-muted small">
                      {selectedRecruiter.createdAt
                        ? new Date(selectedRecruiter.createdAt).toLocaleString()
                        : "—"}
                    </span>
                  </div>

                  <div className="col-12 col-sm-6">
                    <span className="text-muted small d-block">
                      Last Updated
                    </span>
                    <span className="text-muted small">
                      {selectedRecruiter.updatedAt
                        ? new Date(selectedRecruiter.updatedAt).toLocaleString()
                        : "—"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="modal-footer border-top px-4 py-3 bg-light">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setShowViewModal(false)}
                >
                  Close
                </button>
                <button
                  type="button"
                  className="iq-btn iq-btn-primary btn-sm"
                  onClick={() => {
                    setShowViewModal(false);
                    handleOpenEdit(selectedRecruiter);
                  }}
                >
                  Edit Profile
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 3: Edit Recruiter */}
      {/* ================================================================= */}
      {showEditModal && selectedRecruiter && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.6)", zIndex: 1060 }}
          role="dialog"
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content shadow border-0">
              <div className="modal-header border-bottom px-4 py-3">
                <h5 className="modal-title fw-bold">Edit Recruiter Profile</h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowEditModal(false)}
                  disabled={isSubmitting}
                />
              </div>

              <form onSubmit={handleEditSubmit} noValidate>
                <div className="modal-body p-4">
                  {/* Locked Email */}
                  <div className="mb-3">
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <label className="iq-form-label mb-0 text-muted">
                        Corporate Email (Locked)
                      </label>
                      <span
                        className="badge bg-secondary-subtle text-secondary small"
                        style={{ fontSize: "10px" }}
                      >
                        🔒 Locked
                      </span>
                    </div>
                    <input
                      type="text"
                      className="iq-form-control bg-light text-muted"
                      value={selectedRecruiter.email}
                      disabled
                      readOnly
                    />
                    <div
                      className="text-muted small mt-1"
                      style={{ fontSize: "11px" }}
                    >
                      Corporate email address is platform-governed and cannot be altered.
                    </div>
                  </div>

                  <div className="row g-3">
                    {/* First Name */}
                    <div className="col-12 col-sm-6">
                      <label className="iq-form-label">
                        First Name <span className="text-danger">*</span>
                      </label>
                      <input
                        type="text"
                        name="firstName"
                        ref={firstInputRef}
                        className={`iq-form-control ${
                          formErrors.firstName ? "is-invalid" : ""
                        }`}
                        value={formData.firstName}
                        onChange={handleInputChange}
                      />
                      {formErrors.firstName && (
                        <div className="text-danger small mt-1 d-flex align-items-center gap-1">
                          <i className="bi bi-exclamation-circle" />
                          <span>{formErrors.firstName}</span>
                        </div>
                      )}
                    </div>

                    {/* Last Name */}
                    <div className="col-12 col-sm-6">
                      <label className="iq-form-label">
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
                      />
                      {formErrors.lastName && (
                        <div className="text-danger small mt-1 d-flex align-items-center gap-1">
                          <i className="bi bi-exclamation-circle" />
                          <span>{formErrors.lastName}</span>
                        </div>
                      )}
                    </div>

                    {/* Phone */}
                    <div className="col-12">
                      <label className="iq-form-label">Phone Number</label>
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
                  </div>
                </div>

                <div className="modal-footer border-top px-4 py-3 bg-light">
                  <button
                    type="button"
                    className="iq-btn iq-btn-outline btn-sm"
                    onClick={() => setShowEditModal(false)}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="iq-btn iq-btn-primary btn-sm"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 4: Activate / Deactivate Confirmation */}
      {/* ================================================================= */}
      {showStatusModal && selectedRecruiter && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.6)", zIndex: 1060 }}
          role="dialog"
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content shadow border-0">
              <div className="modal-header border-bottom px-4 py-3">
                <h5 className="modal-title fw-bold">
                  {selectedRecruiter.isActive
                    ? "Deactivate Recruiter"
                    : "Activate Recruiter"}
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowStatusModal(false)}
                  disabled={isSubmitting}
                />
              </div>

              <div className="modal-body p-4 text-center">
                <div
                  className={`rounded-circle d-inline-flex align-items-center justify-content-center mb-3 ${
                    selectedRecruiter.isActive
                      ? "bg-danger-subtle text-danger"
                      : "bg-success-subtle text-success"
                  }`}
                  style={{ width: "64px", height: "64px", fontSize: "28px" }}
                >
                  <i
                    className={`bi ${
                      selectedRecruiter.isActive
                        ? "bi-exclamation-triangle-fill"
                        : "bi-check-circle-fill"
                    }`}
                  />
                </div>

                <h5 className="fw-bold mb-2">
                  {selectedRecruiter.isActive
                    ? `Deactivate ${selectedRecruiter.firstName} ${selectedRecruiter.lastName}?`
                    : `Reactivate ${selectedRecruiter.firstName} ${selectedRecruiter.lastName}?`}
                </h5>

                <p className="text-muted small mb-0">
                  {selectedRecruiter.isActive
                    ? "Deactivating this recruiter will immediately terminate all active login sessions and block workspace access to candidate evaluations."
                    : "Reactivating this recruiter will restore their ability to log in and manage recruitment pipelines."}
                </p>
              </div>

              <div className="modal-footer border-top px-4 py-3 bg-light">
                <button
                  type="button"
                  className="iq-btn iq-btn-outline btn-sm"
                  onClick={() => setShowStatusModal(false)}
                  disabled={isSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${
                    selectedRecruiter.isActive ? "btn-danger" : "btn-success"
                  }`}
                  onClick={handleStatusSubmit}
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    "Updating..."
                  ) : selectedRecruiter.isActive ? (
                    "Deactivate Account"
                  ) : (
                    "Activate Account"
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

export default RecruiterManagement;
