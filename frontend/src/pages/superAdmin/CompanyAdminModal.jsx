import { useState, useEffect, useRef } from "react";
import {
  getCompanyAdmins,
  createCompanyAdmin,
  updateCompanyAdmin,
  updateCompanyAdminStatus,
  resendSetupInvite,
} from "../../services/companyAdminService";
import { useToast } from "../../hooks/useToast";

const INITIAL_FORM_STATE = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
};

function CompanyAdminModal({ company, isOpen, onClose }) {
  const { showToast } = useToast();

  // Admin listing state
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 5,
    totalPages: 1,
  });

  // Sub-modal states
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [selectedAdmin, setSelectedAdmin] = useState(null);

  // Form states
  const [formData, setFormData] = useState(INITIAL_FORM_STATE);
  const [formErrors, setFormErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resendingId, setResendingId] = useState(null);

  const firstInputRef = useRef(null);

  // Fetch company admins
  const loadAdmins = async () => {
    if (!company?._id) return;
    setLoading(true);
    try {
      const res = await getCompanyAdmins(company._id, {
        page,
        limit: 5,
        search: search.trim() || undefined,
      });
      if (res.success) {
        setAdmins(res.data.admins || []);
        setPagination(
          res.data.pagination || { total: 0, page: 1, limit: 5, totalPages: 1 },
        );
      }
    } catch (err) {
      showToast(
        err.response?.data?.message || "Failed to load company admins",
        "error",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && company?._id) {
      loadAdmins();
    }
  }, [isOpen, company?._id, page, search]);

  // Focus first input on submodal open
  useEffect(() => {
    if (showCreateModal || showEditModal) {
      const t = setTimeout(() => firstInputRef.current?.focus(), 80);
      return () => clearTimeout(t);
    }
  }, [showCreateModal, showEditModal]);

  if (!isOpen || !company) return null;

  const isCompanyEligible =
    company.status !== "SUSPENDED" && company.status !== "INACTIVE";

  // Form handlers
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (formErrors[name]) {
      setFormErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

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
      errors.email = "Email address is required";
    } else if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())
    ) {
      errors.email = "Please enter a valid email address";
    }

    if (formData.phone?.trim() && formData.phone.trim().length > 25) {
      errors.phone = "Phone number cannot exceed 25 characters";
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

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

  // Create Submit
  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!validateCreateForm()) return;

    setIsSubmitting(true);
    try {
      const res = await createCompanyAdmin(company._id, {
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
        email: formData.email.trim(),
        phone: formData.phone.trim() || null,
      });

      showToast(
        `Company admin "${res.data.admin.firstName} ${res.data.admin.lastName}" invited successfully. Setup email sent!`,
        "success",
      );
      setShowCreateModal(false);
      setFormData(INITIAL_FORM_STATE);
      loadAdmins();
    } catch (err) {
      if (err.response?.data?.errors) {
        const fieldErrors = {};
        err.response.data.errors.forEach((issue) => {
          fieldErrors[issue.field] = issue.message;
        });
        setFormErrors(fieldErrors);
      } else {
        showToast(
          err.response?.data?.message || "Failed to create company admin",
          "error",
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open Edit
  const handleOpenEdit = (admin) => {
    setSelectedAdmin(admin);
    setFormData({
      firstName: admin.firstName || "",
      lastName: admin.lastName || "",
      email: admin.email || "",
      phone: admin.phone || "",
    });
    setFormErrors({});
    setShowEditModal(true);
  };

  // Edit Submit
  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!validateEditForm()) return;

    setIsSubmitting(true);
    try {
      const res = await updateCompanyAdmin(company._id, selectedAdmin._id, {
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
        phone: formData.phone.trim() || null,
      });

      showToast(
        `Admin "${res.data.admin.firstName} ${res.data.admin.lastName}" updated successfully`,
        "success",
      );
      setShowEditModal(false);
      loadAdmins();
    } catch (err) {
      showToast(
        err.response?.data?.message || "Failed to update admin",
        "error",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open Status Confirmation
  const handleOpenStatus = (admin) => {
    setSelectedAdmin(admin);
    setShowStatusModal(true);
  };

  // Status Change Submit
  const handleStatusSubmit = async () => {
    if (!selectedAdmin) return;
    setIsSubmitting(true);
    const newStatus = !selectedAdmin.isActive;

    try {
      await updateCompanyAdminStatus(company._id, selectedAdmin._id, newStatus);
      showToast(
        `Admin account ${newStatus ? "activated" : "deactivated"} successfully`,
        "success",
      );
      setShowStatusModal(false);
      loadAdmins();
    } catch (err) {
      showToast(
        err.response?.data?.message || "Failed to update admin status",
        "error",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Resend Invite
  const handleResendInvite = async (admin) => {
    setResendingId(admin._id);
    try {
      const res = await resendSetupInvite(company._id, admin._id);
      showToast(res.message || "Setup invitation resent successfully!", "success");
    } catch (err) {
      showToast(
        err.response?.data?.message || "Failed to resend setup invitation",
        "error",
      );
    } finally {
      setResendingId(null);
    }
  };

  return (
    <>
      {/* Main Admin Management Modal */}
      <div
        className="modal fade show d-block"
        tabIndex="-1"
        style={{ backgroundColor: "rgba(0, 0, 0, 0.55)", zIndex: 1050 }}
        role="dialog"
      >
        <div className="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable">
          <div className="modal-content shadow border-0">
            {/* Modal Header */}
            <div className="modal-header border-bottom px-4 py-3 bg-light">
              <div>
                <h5 className="modal-title fw-bold mb-0 d-flex align-items-center">
                  <i className="bi bi-building text-primary me-2" />
                  <span>{company.name} — Company Admins</span>
                </h5>
                <span className="text-muted small">
                  Manage designated client administrators who control this company's hiring workspace.
                </span>
              </div>
              <button
                type="button"
                className="btn-close"
                onClick={onClose}
                aria-label="Close"
              />
            </div>

            {/* Modal Body */}
            <div className="modal-body p-4">
              {/* Company status warning */}
              {!isCompanyEligible && (
                <div
                  className="alert alert-warning border-0 small d-flex align-items-center gap-2 mb-3"
                  role="alert"
                >
                  <span>⚠️</span>
                  <span>
                    This company is currently <strong>{company.status}</strong>. New administrators cannot be registered until the company is restored to Active or Pending status.
                  </span>
                </div>
              )}

              {/* Action Bar & Search */}
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                <div className="input-group" style={{ maxWidth: "340px" }}>
                  <span className="input-group-text bg-white border-end-0 text-muted">
                    <i className="bi bi-search" />
                  </span>
                  <input
                    type="text"
                    className="form-control border-start-0 ps-0"
                    placeholder="Search admins by name or email..."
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
                      onClick={() => setSearch("")}
                    >
                      ✕
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  className="iq-btn iq-btn-primary d-inline-flex align-items-center gap-2"
                  disabled={!isCompanyEligible}
                  onClick={() => {
                    setFormData(INITIAL_FORM_STATE);
                    setFormErrors({});
                    setShowCreateModal(true);
                  }}
                >
                  <span>+</span>
                  <span>Invite Company Admin</span>
                </button>
              </div>

              {/* Admins Table */}
              <div className="table-responsive rounded border bg-white">
                <table className="table align-middle mb-0">
                  <thead className="table-light small text-uppercase text-muted">
                    <tr>
                      <th className="ps-3 py-3">Admin</th>
                      <th className="py-3">Contact</th>
                      <th className="py-3">Account Status</th>
                      <th className="py-3">Onboarding</th>
                      <th className="pe-3 py-3 text-end">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan="5" className="text-center py-5">
                          <div className="spinner-border spinner-border-sm text-primary me-2" role="status" />
                          <span className="text-muted small">Loading administrators...</span>
                        </td>
                      </tr>
                    ) : admins.length === 0 ? (
                      <tr>
                        <td colSpan="5" className="text-center py-5">
                          <div
                            className="rounded-circle d-inline-flex align-items-center justify-content-center bg-light border mb-2 text-secondary"
                            style={{ width: "48px", height: "48px" }}
                          >
                            <i className="bi bi-people fs-4" />
                          </div>
                          <h6 className="fw-semibold mb-1">No Company Admins Found</h6>
                          <p className="text-muted small mb-3">
                            {search
                              ? "No admins match your search criteria."
                              : `No administrators have been assigned to ${company.name} yet.`}
                          </p>
                          {isCompanyEligible && !search && (
                            <button
                              type="button"
                              className="iq-btn iq-btn-primary btn-sm"
                              onClick={() => {
                                setFormData(INITIAL_FORM_STATE);
                                setFormErrors({});
                                setShowCreateModal(true);
                              }}
                            >
                              + Invite First Admin
                            </button>
                          )}
                        </td>
                      </tr>
                    ) : (
                      admins.map((admin) => (
                        <tr key={admin._id}>
                          {/* Name & Role */}
                          <td className="ps-3">
                            <div className="d-flex align-items-center gap-2">
                              <div
                                className="rounded-2 d-flex align-items-center justify-content-center text-white fw-bold shadow-sm"
                                style={{
                                  width: "36px",
                                  height: "36px",
                                  background: "linear-gradient(135deg, #635bff 0%, #8b85ff 100%)",
                                  fontSize: "13px",
                                  flexShrink: 0,
                                }}
                              >
                                {admin.firstName?.[0]}
                                {admin.lastName?.[0]}
                              </div>
                              <div>
                                <div className="fw-semibold text-dark">
                                  {admin.firstName} {admin.lastName}
                                </div>
                                <div className="text-muted small">
                                  Company Admin
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Contact */}
                          <td>
                            <div className="small text-dark">{admin.email}</div>
                            <div className="text-muted small">{admin.phone || "—"}</div>
                          </td>

                          {/* Status */}
                          <td>
                            {admin.isActive ? (
                              <span className="badge rounded-pill bg-success-subtle text-success border border-success-subtle px-2 py-1">
                                ● Active
                              </span>
                            ) : (
                              <span className="badge rounded-pill bg-secondary-subtle text-secondary border border-secondary-subtle px-2 py-1">
                                ● Deactivated
                              </span>
                            )}
                          </td>

                          {/* Email / Setup Status */}
                          <td>
                            {admin.isEmailVerified ? (
                              <span className="badge rounded-pill bg-primary-subtle text-primary border border-primary-subtle px-2 py-1">
                                ✓ Password Set
                              </span>
                            ) : (
                              <span className="badge rounded-pill bg-warning-subtle text-warning-emphasis border border-warning-subtle px-2 py-1">
                                ⏳ Pending Setup
                              </span>
                            )}
                          </td>

                          {/* Actions */}
                          <td className="text-end pe-3">
                            <div className="d-inline-flex align-items-center gap-1">
                              <button
                                type="button"
                                className="iq-action-btn"
                                title="Edit Admin Details"
                                onClick={() => handleOpenEdit(admin)}
                              >
                                <i className="bi bi-pencil-square text-primary" />
                              </button>
                              <button
                                type="button"
                                className="iq-action-btn"
                                title={admin.isActive ? "Deactivate Account" : "Activate Account"}
                                onClick={() => handleOpenStatus(admin)}
                              >
                                <i
                                  className={`bi ${
                                    admin.isActive
                                      ? "bi-person-x-fill text-danger"
                                      : "bi-person-check-fill text-success"
                                  }`}
                                />
                              </button>
                              {!admin.isEmailVerified && (
                                <button
                                  type="button"
                                  className="iq-action-btn"
                                  title="Resend Account Setup Email"
                                  disabled={resendingId === admin._id}
                                  onClick={() => handleResendInvite(admin)}
                                >
                                  {resendingId === admin._id ? (
                                    <span className="spinner-border spinner-border-sm" role="status" />
                                  ) : (
                                    <i className="bi bi-send-fill text-info" />
                                  )}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {!loading && pagination.total > 5 && (
                <div className="d-flex justify-content-between align-items-center mt-3 pt-2">
                  <span className="text-muted small">
                    Showing {admins.length} of {pagination.total} admins
                  </span>
                  <div className="btn-group btn-group-sm">
                    <button
                      type="button"
                      className="btn btn-outline-secondary"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => p - 1)}
                    >
                      ← Previous
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline-secondary disabled"
                    >
                      {page} / {pagination.totalPages}
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline-secondary"
                      disabled={page >= pagination.totalPages}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Next →
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="modal-footer border-top px-4 py-2 bg-light">
              <button
                type="button"
                className="iq-btn iq-btn-outline btn-sm"
                onClick={onClose}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-modal: Invite Company Admin */}
      {showCreateModal && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.65)", zIndex: 1060 }}
          role="dialog"
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content shadow border-0">
              <div className="modal-header border-bottom px-4 py-3">
                <h5 className="modal-title fw-bold">Invite Company Admin</h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowCreateModal(false)}
                />
              </div>
              <form onSubmit={handleCreateSubmit} noValidate>
                <div className="modal-body p-4">
                  <p className="text-muted small mb-3">
                    An email invitation with a secure 24-hour setup link will be automatically dispatched to the admin.
                  </p>

                  <div className="row g-3">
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
                        placeholder="e.g. Jane"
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
                        placeholder="e.g. Doe"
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
                        placeholder="e.g. jane.doe@company.com"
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

                    <div className="col-12">
                      <label className="iq-form-label">Phone Number</label>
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
                    {isSubmitting ? "Inviting..." : "Send Invitation"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Sub-modal: Edit Company Admin */}
      {showEditModal && selectedAdmin && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.65)", zIndex: 1060 }}
          role="dialog"
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content shadow border-0">
              <div className="modal-header border-bottom px-4 py-3">
                <h5 className="modal-title fw-bold">Edit Company Admin</h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowEditModal(false)}
                />
              </div>
              <form onSubmit={handleEditSubmit} noValidate>
                <div className="modal-body p-4">
                  <div className="mb-3">
                    <label className="iq-form-label text-muted">Email (Uneditable)</label>
                    <input
                      type="text"
                      className="iq-form-control bg-light"
                      value={selectedAdmin.email}
                      disabled
                    />
                  </div>

                  <div className="row g-3">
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

      {/* Sub-modal: Confirm Status Change */}
      {showStatusModal && selectedAdmin && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.65)", zIndex: 1060 }}
          role="dialog"
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content shadow border-0">
              <div className="modal-header border-bottom px-4 py-3">
                <h5 className="modal-title fw-bold">
                  {selectedAdmin.isActive ? "Deactivate Administrator" : "Activate Administrator"}
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowStatusModal(false)}
                />
              </div>
              <div className="modal-body p-4">
                <p className="mb-2">
                  Are you sure you want to {selectedAdmin.isActive ? "deactivate" : "activate"}{" "}
                  <strong>
                    {selectedAdmin.firstName} {selectedAdmin.lastName}
                  </strong>{" "}
                  ({selectedAdmin.email})?
                </p>
                {selectedAdmin.isActive ? (
                  <div className="alert alert-danger border-0 small mb-0">
                    ⚠️ Deactivating this administrator will immediately revoke their access and terminate any active sessions.
                  </div>
                ) : (
                  <div className="alert alert-info border-0 small mb-0">
                    ℹ️ Activating this administrator will restore their ability to log in and manage the workspace.
                  </div>
                )}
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
                  className={`iq-btn btn-sm ${
                    selectedAdmin.isActive ? "btn-danger" : "iq-btn-primary"
                  }`}
                  onClick={handleStatusSubmit}
                  disabled={isSubmitting}
                >
                  {isSubmitting
                    ? "Updating..."
                    : selectedAdmin.isActive
                    ? "Confirm Deactivation"
                    : "Confirm Activation"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default CompanyAdminModal;
