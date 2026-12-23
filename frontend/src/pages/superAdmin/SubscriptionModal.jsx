import { useState, useEffect } from "react";
import {
  getCompanySubscription,
  saveCompanySubscription,
  updateSubscriptionStatus,
  renewSubscription,
  PLAN_ENUM,
  STATUS_ENUM,
  BILLING_CYCLE_ENUM,
  PLAN_DETAILS,
} from "../../services/subscriptionService";
import { useToast } from "../../hooks/useToast";

function SubscriptionModal({ company, isOpen, onClose, onSubscriptionUpdated }) {
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [subscription, setSubscription] = useState(null);
  const [companyData, setCompanyData] = useState(null);

  // View modes: 'OVERVIEW', 'ASSIGN_EDIT', 'CHANGE_STATUS', 'RENEW'
  const [activeTab, setActiveTab] = useState("OVERVIEW");

  // Edit / Assign Form State
  const [formData, setFormData] = useState(() => ({
    plan: "STARTER",
    price: PLAN_DETAILS.STARTER.price,
    billingCycle: "MONTHLY",
    startDate: new Date().toISOString().split("T")[0],
    endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .split("T")[0],
    status: "ACTIVE",
    paymentId: "",
    features: [...PLAN_DETAILS.STARTER.features],
  }));
  const [newFeatureText, setNewFeatureText] = useState("");
  const [formErrors, setFormErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Status Change State
  const [selectedStatus, setSelectedStatus] = useState("ACTIVE");
  const [statusReason, setStatusReason] = useState("");

  // Renewal State
  const [renewalMonths, setRenewalMonths] = useState(1);
  const [renewalBillingCycle, setRenewalBillingCycle] = useState("MONTHLY");
  const [renewalPrice, setRenewalPrice] = useState(0);
  const [renewalPlan, setRenewalPlan] = useState("");

  // Fetch subscription details
  const fetchSubscription = async () => {
    if (!company?._id) return;
    setLoading(true);
    try {
      const res = await getCompanySubscription(company._id);
      if (res.success) {
        setSubscription(res.data.subscription);
        setCompanyData(res.data.company);
        if (res.data.subscription) {
          const sub = res.data.subscription;
          setSelectedStatus(sub.status);
          setRenewalBillingCycle(sub.billingCycle);
          setRenewalPrice(sub.price);
          setRenewalPlan(sub.plan);
          setRenewalMonths(sub.billingCycle === "YEARLY" ? 12 : 1);
        }
      }
    } catch (err) {
      showToast(
        err.response?.data?.message || "Failed to load subscription details",
        "error",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && company?._id) {
      setActiveTab("OVERVIEW");
      fetchSubscription();
    }
  }, [isOpen, company?._id]);

  if (!isOpen || !company) return null;

  // Initialize Edit / Assign Form
  const handleOpenAssignEdit = () => {
    if (subscription) {
      setFormData({
        plan: subscription.plan,
        price: subscription.price,
        billingCycle: subscription.billingCycle,
        startDate: subscription.startDate
          ? new Date(subscription.startDate).toISOString().split("T")[0]
          : new Date().toISOString().split("T")[0],
        endDate: subscription.endDate
          ? new Date(subscription.endDate).toISOString().split("T")[0]
          : "",
        status: subscription.status,
        paymentId: subscription.paymentId || "",
        features: subscription.features?.length
          ? [...subscription.features]
          : [...(PLAN_DETAILS[subscription.plan]?.features || [])],
      });
    } else {
      const start = new Date();
      const end = new Date();
      end.setMonth(end.getMonth() + 1);

      setFormData({
        plan: "STARTER",
        price: PLAN_DETAILS.STARTER.price,
        billingCycle: "MONTHLY",
        startDate: start.toISOString().split("T")[0],
        endDate: end.toISOString().split("T")[0],
        status: "ACTIVE",
        paymentId: "",
        features: [...PLAN_DETAILS.STARTER.features],
      });
    }
    setFormErrors({});
    setActiveTab("ASSIGN_EDIT");
  };

  // When changing plan in edit form, auto-suggest default features & pricing
  const handlePlanChange = (newPlan) => {
    const defaultData = PLAN_DETAILS[newPlan];
    let newPrice = defaultData ? defaultData.price : 0;
    if (formData.billingCycle === "YEARLY") {
      newPrice = newPrice * 10; // 2 months free convention
    }

    setFormData((prev) => ({
      ...prev,
      plan: newPlan,
      price: newPrice,
      features: defaultData ? [...defaultData.features] : prev.features,
    }));
  };

  // When changing billing cycle, auto-adjust end date and price
  const handleBillingCycleChange = (newCycle) => {
    const startDate = new Date(formData.startDate || Date.now());
    const newEnd = new Date(startDate);
    if (newCycle === "YEARLY") {
      newEnd.setFullYear(newEnd.getFullYear() + 1);
    } else {
      newEnd.setMonth(newEnd.getMonth() + 1);
    }

    const defaultData = PLAN_DETAILS[formData.plan];
    let newPrice = formData.price;
    if (defaultData) {
      newPrice =
        newCycle === "YEARLY" ? defaultData.price * 10 : defaultData.price;
    }

    setFormData((prev) => ({
      ...prev,
      billingCycle: newCycle,
      endDate: newEnd.toISOString().split("T")[0],
      price: newPrice,
    }));
  };

  // Add a feature item
  const handleAddFeature = () => {
    if (!newFeatureText.trim()) return;
    if (formData.features.includes(newFeatureText.trim())) {
      setNewFeatureText("");
      return;
    }
    setFormData((prev) => ({
      ...prev,
      features: [...prev.features, newFeatureText.trim()],
    }));
    setNewFeatureText("");
  };

  // Remove a feature item
  const handleRemoveFeature = (idx) => {
    setFormData((prev) => ({
      ...prev,
      features: prev.features.filter((_, i) => i !== idx),
    }));
  };

  // Reset features to current plan defaults
  const handleResetFeatures = () => {
    const defaults = PLAN_DETAILS[formData.plan]?.features || [];
    setFormData((prev) => ({
      ...prev,
      features: [...defaults],
    }));
  };

  // Submit Plan Assignment / Edit
  const handleSubmitSubscription = async (e) => {
    e.preventDefault();
    setFormErrors({});

    if (formData.price < 0) {
      setFormErrors({ price: "Price cannot be negative" });
      return;
    }

    if (formData.endDate && formData.startDate) {
      if (new Date(formData.endDate) < new Date(formData.startDate)) {
        setFormErrors({ endDate: "End date cannot be earlier than start date" });
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const payload = {
        plan: formData.plan,
        price: Number(formData.price),
        billingCycle: formData.billingCycle,
        startDate: formData.startDate,
        endDate: formData.endDate || null,
        status: formData.status,
        features: formData.features,
        paymentId: formData.paymentId.trim() || null,
      };

      const res = await saveCompanySubscription(company._id, payload);
      if (res.success) {
        showToast(
          `Subscription for "${company.name}" saved successfully.`,
          "success",
        );
        setSubscription(res.data.subscription);
        if (res.data.company) {
          setCompanyData(res.data.company);
        }
        await fetchSubscription();
        setActiveTab("OVERVIEW");
        if (onSubscriptionUpdated) onSubscriptionUpdated();
      }
    } catch (err) {
      if (err.response?.data?.errors) {
        const errors = {};
        err.response.data.errors.forEach((item) => {
          errors[item.field] = item.message;
        });
        setFormErrors(errors);
      } else {
        showToast(
          err.response?.data?.message || "Failed to save subscription.",
          "error",
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Submit Status Change
  const handleStatusSubmit = async (e) => {
    e.preventDefault();
    if (selectedStatus === subscription?.status) {
      setActiveTab("OVERVIEW");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await updateSubscriptionStatus(company._id, {
        status: selectedStatus,
        reason: statusReason.trim() || undefined,
      });

      if (res.success) {
        showToast(
          `Subscription status updated to ${selectedStatus}.`,
          "success",
        );
        setSubscription(res.data.subscription);
        if (res.data.company) {
          setCompanyData(res.data.company);
        }
        await fetchSubscription();
        setActiveTab("OVERVIEW");
        if (onSubscriptionUpdated) onSubscriptionUpdated();
      }
    } catch (err) {
      showToast(
        err.response?.data?.message || "Failed to update status.",
        "error",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Calculate projected new renewal date
  const calculateProjectedEndDate = () => {
    if (!subscription) return "";
    let baseDate = new Date();
    if (subscription.endDate && new Date(subscription.endDate) > new Date()) {
      baseDate = new Date(subscription.endDate);
    }
    const projected = new Date(baseDate);
    projected.setMonth(projected.getMonth() + Number(renewalMonths || 1));
    return projected.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  // Submit Renewal
  const handleRenewalSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const payload = {
        billingCycle: renewalBillingCycle,
        extendDurationMonths: Number(renewalMonths),
        price: Number(renewalPrice),
        plan: renewalPlan || subscription?.plan,
      };

      const res = await renewSubscription(company._id, payload);
      if (res.success) {
        showToast(
          `Subscription renewed successfully! Valid until ${calculateProjectedEndDate()}.`,
          "success",
        );
        setSubscription(res.data.subscription);
        if (res.data.company) {
          setCompanyData(res.data.company);
        }
        await fetchSubscription();
        setActiveTab("OVERVIEW");
        if (onSubscriptionUpdated) onSubscriptionUpdated();
      }
    } catch (err) {
      showToast(
        err.response?.data?.message || "Failed to renew subscription.",
        "error",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Helper for Status Badge
  const renderStatusBadge = (status) => {
    switch (status) {
      case "ACTIVE":
        return (
          <span className="badge rounded-pill bg-success-subtle text-success border border-success-subtle px-2 py-1">
            ● Active
          </span>
        );
      case "EXPIRED":
        return (
          <span className="badge rounded-pill bg-danger-subtle text-danger border border-danger-subtle px-2 py-1">
            ● Expired
          </span>
        );
      case "CANCELLED":
        return (
          <span className="badge rounded-pill bg-secondary-subtle text-secondary border border-secondary-subtle px-2 py-1">
            ● Cancelled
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

  // Helper for Plan Badge
  const renderPlanBadge = (plan) => {
    const config = PLAN_DETAILS[plan] || {
      name: plan,
      badgeClass: "bg-light text-dark border",
    };
    return (
      <span className={`badge rounded-pill px-3 py-1 ${config.badgeClass}`}>
        {config.name}
      </span>
    );
  };

  // Days remaining calculation
  const getDaysRemainingText = (endDate, status) => {
    if (!endDate) return "Never expires";
    const end = new Date(endDate);
    const now = new Date();
    const diffDays = Math.ceil((end - now) / (1000 * 60 * 60 * 24));

    if (diffDays > 0) {
      return `${diffDays} days remaining`;
    } else if (diffDays === 0) {
      return "Expires today";
    } else {
      return `Expired ${Math.abs(diffDays)} days ago`;
    }
  };

  return (
    <div
      className="modal fade show d-block"
      tabIndex="-1"
      style={{ backgroundColor: "rgba(0,0,0,0.5)", zIndex: 1055 }}
    >
      <div className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
        <div className="modal-content border-0 shadow">
          {/* Header */}
          <div className="modal-header border-bottom bg-light">
            <div className="d-flex align-items-center gap-3">
              <div
                className="rounded-circle d-flex align-items-center justify-content-center text-white fw-bold shadow-sm"
                style={{
                  width: "40px",
                  height: "40px",
                  backgroundColor: "#635bff",
                  fontSize: "16px",
                }}
              >
                <i className="bi bi-credit-card-2-front" />
              </div>
              <div>
                <h5 className="modal-title fw-bold mb-0">
                  Subscription Management
                </h5>
                <div className="text-muted small">
                  {company.name} &bull; {company.email}
                </div>
              </div>
            </div>
            <button
              type="button"
              className="btn-close"
              onClick={onClose}
              disabled={isSubmitting}
            ></button>
          </div>

          {/* Navigation Bar when in sub-views */}
          {activeTab !== "OVERVIEW" && (
            <div className="px-4 pt-3 pb-0 bg-white border-bottom">
              <button
                type="button"
                className="btn btn-sm btn-link text-decoration-none ps-0 text-muted"
                onClick={() => setActiveTab("OVERVIEW")}
              >
                &larr; Back to Subscription Overview
              </button>
            </div>
          )}

          {/* Body */}
          <div className="modal-body p-4">
            {loading ? (
              <div className="text-center py-5">
                <div className="spinner-border text-primary mb-2" role="status">
                  <span className="visually-hidden">Loading subscription...</span>
                </div>
                <div className="text-muted small">
                  Loading subscription details...
                </div>
              </div>
            ) : activeTab === "OVERVIEW" ? (
              /* ================== TAB 1: OVERVIEW ================== */
              <div>
                {!subscription ? (
                  <div className="text-center py-5">
                    <div
                      className="rounded-circle d-inline-flex align-items-center justify-content-center bg-light border mb-3 text-secondary"
                      style={{ width: "52px", height: "52px" }}
                    >
                      <i className="bi bi-file-earmark-text fs-4" />
                    </div>
                    <h5 className="fw-bold mb-2">No Active Subscription</h5>
                    <p className="text-muted small mb-4" style={{ maxWidth: "420px", margin: "0 auto" }}>
                      <strong>{company.name}</strong> currently has no subscription assigned. Assign a plan to grant their team access to job postings, interview scheduling, and evaluations.
                    </p>
                    <button
                      type="button"
                      className="iq-btn iq-btn-primary"
                      onClick={handleOpenAssignEdit}
                    >
                      + Assign Subscription Plan
                    </button>
                  </div>
                ) : (
                  <div>
                    {/* Hero Card */}
                    <div className="iq-banner-card p-4 mb-4 border">
                      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
                        <div className="d-flex align-items-center gap-3">
                          <h4 className="fw-bold mb-0 text-dark">
                            {subscription.plan} Plan
                          </h4>
                          {renderPlanBadge(subscription.plan)}
                          {renderStatusBadge(subscription.status)}
                        </div>
                        <div className="text-end">
                          <span className="h3 fw-bold text-primary mb-0">
                            ₹{subscription.price?.toLocaleString("en-IN") || subscription.price}
                          </span>
                          <span className="text-muted small">
                            {" "}/ {subscription.billingCycle.toLowerCase()}
                          </span>
                        </div>
                      </div>

                      <div className="row g-3 pt-3 border-top">
                        <div className="col-12 col-md-4">
                          <span className="text-muted small d-block">Start Date</span>
                          <span className="fw-medium text-dark">
                            {new Date(subscription.startDate).toLocaleDateString(undefined, {
                              year: "numeric",
                              month: "short",
                              day: "numeric",
                            })}
                          </span>
                        </div>
                        <div className="col-12 col-md-4">
                          <span className="text-muted small d-block">Valid Until</span>
                          <span className="fw-medium text-dark">
                            {subscription.endDate
                              ? new Date(subscription.endDate).toLocaleDateString(undefined, {
                                  year: "numeric",
                                  month: "short",
                                  day: "numeric",
                                })
                              : "Ongoing"}
                          </span>
                        </div>
                        <div className="col-12 col-md-4">
                          <span className="text-muted small d-block">Remaining Time</span>
                          <span
                            className={`fw-medium ${
                              subscription.status === "ACTIVE"
                                ? "text-success"
                                : "text-danger"
                            }`}
                          >
                            {getDaysRemainingText(subscription.endDate, subscription.status)}
                          </span>
                        </div>
                      </div>

                      {subscription.paymentId && (
                        <div className="mt-3 pt-2 border-top small text-muted">
                          <strong>Payment / Reference ID:</strong> {subscription.paymentId}
                        </div>
                      )}
                    </div>

                    {/* Quick Action Toolbar */}
                    <div className="d-flex flex-wrap gap-2 mb-4">
                      <button
                        type="button"
                        className="btn btn-outline-primary btn-sm"
                        onClick={handleOpenAssignEdit}
                      >
                        <i className="bi bi-pencil-square me-1" />
                        Edit / Change Plan
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline-success btn-sm d-inline-flex align-items-center"
                        onClick={() => {
                          setRenewalBillingCycle(subscription.billingCycle);
                          setRenewalPrice(subscription.price);
                          setRenewalPlan(subscription.plan);
                          setRenewalMonths(subscription.billingCycle === "YEARLY" ? 12 : 1);
                          setActiveTab("RENEW");
                        }}
                      >
                        <i className="bi bi-arrow-repeat me-1" />
                        Renew / Extend
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline-secondary btn-sm d-inline-flex align-items-center"
                        onClick={() => {
                          setSelectedStatus(subscription.status);
                          setStatusReason("");
                          setActiveTab("CHANGE_STATUS");
                        }}
                      >
                        <i className="bi bi-toggles me-1" />
                        Change Status
                      </button>
                    </div>

                    {/* Features List */}
                    <div className="iq-card p-3 border">
                      <h6 className="fw-bold text-dark mb-3">
                        Included Plan Features ({subscription.features?.length || 0})
                      </h6>
                      {subscription.features?.length === 0 ? (
                        <p className="text-muted small mb-0">No specific features listed for this subscription.</p>
                      ) : (
                        <div className="row g-2">
                          {subscription.features.map((feature, idx) => (
                            <div key={idx} className="col-12 col-md-6">
                              <div className="d-flex align-items-center gap-2 small text-dark">
                                <span className="text-success fw-bold">✓</span>
                                <span>{feature}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : activeTab === "ASSIGN_EDIT" ? (
              /* ================== TAB 2: ASSIGN / EDIT FORM ================== */
              <form onSubmit={handleSubmitSubscription}>
                <div className="mb-4">
                  <h6 className="fw-bold mb-1">
                    {subscription ? "Update Company Subscription" : "Assign Subscription Plan"}
                  </h6>
                  <p className="text-muted small">
                    Configure the plan tier, billing cycle, pricing, and active period for {company.name}.
                  </p>
                </div>

                {/* Plan Selection Cards */}
                <div className="mb-4">
                  <label className="iq-form-label mb-2">Select Subscription Plan *</label>
                  <div className="row g-2">
                    {PLAN_ENUM.map((planKey) => {
                      const isSelected = formData.plan === planKey;
                      const detail = PLAN_DETAILS[planKey];
                      return (
                        <div key={planKey} className="col-6 col-md-3">
                          <div
                            className={`p-3 rounded border text-center h-100 cursor-pointer transition ${
                              isSelected
                                ? "border-primary bg-primary-subtle text-primary fw-bold shadow-sm"
                                : "bg-light text-dark hover-bg"
                            }`}
                            style={{ cursor: "pointer" }}
                            onClick={() => handlePlanChange(planKey)}
                          >
                            <div className="small text-uppercase mb-1">{planKey}</div>
                            <div className="h5 mb-0 fw-bold">
                              ₹{(formData.billingCycle === "YEARLY" ? detail.price * 10 : detail.price).toLocaleString("en-IN")}
                            </div>
                            <div className="small text-muted" style={{ fontSize: "11px" }}>
                              /{formData.billingCycle === "YEARLY" ? "year" : "mo"}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="row g-3">
                  {/* Price */}
                  <div className="col-12 col-md-6">
                    <label className="iq-form-label">Price (₹ INR) *</label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      className={`iq-form-control ${formErrors.price ? "is-invalid" : ""}`}
                      value={formData.price}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          price: Math.max(0, parseFloat(e.target.value) || 0),
                        }))
                      }
                      required
                    />
                    {formErrors.price && (
                      <div className="invalid-feedback">{formErrors.price}</div>
                    )}
                  </div>

                  {/* Billing Cycle */}
                  <div className="col-12 col-md-6">
                    <label className="iq-form-label">Billing Cycle *</label>
                    <select
                      className="form-select"
                      value={formData.billingCycle}
                      onChange={(e) => handleBillingCycleChange(e.target.value)}
                    >
                      <option value="MONTHLY">Monthly</option>
                      <option value="YEARLY">Yearly (Annual)</option>
                    </select>
                  </div>

                  {/* Start Date */}
                  <div className="col-12 col-md-6">
                    <label className="iq-form-label">Start Date *</label>
                    <input
                      type="date"
                      className="iq-form-control"
                      value={formData.startDate}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          startDate: e.target.value,
                        }))
                      }
                      required
                    />
                  </div>

                  {/* End Date */}
                  <div className="col-12 col-md-6">
                    <label className="iq-form-label">End Date</label>
                    <input
                      type="date"
                      className={`iq-form-control ${formErrors.endDate ? "is-invalid" : ""}`}
                      value={formData.endDate}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          endDate: e.target.value,
                        }))
                      }
                    />
                    {formErrors.endDate && (
                      <div className="invalid-feedback">{formErrors.endDate}</div>
                    )}
                  </div>

                  {/* Status */}
                  <div className="col-12 col-md-6">
                    <label className="iq-form-label">Status *</label>
                    <select
                      className="form-select"
                      value={formData.status}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          status: e.target.value,
                        }))
                      }
                    >
                      {STATUS_ENUM.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Payment Reference ID */}
                  <div className="col-12 col-md-6">
                    <label className="iq-form-label">Payment / Transaction ID</label>
                    <input
                      type="text"
                      className="iq-form-control"
                      placeholder="e.g. MANUAL-INV-1092, CHK-8812"
                      value={formData.paymentId}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          paymentId: e.target.value,
                        }))
                      }
                    />
                  </div>

                  {/* Features Tag List */}
                  <div className="col-12">
                    <div className="d-flex justify-content-between align-items-center mb-2">
                      <label className="iq-form-label mb-0">Plan Features</label>
                      <button
                        type="button"
                        className="btn btn-link btn-sm text-decoration-none p-0 small"
                        onClick={handleResetFeatures}
                      >
                        Reset to default {formData.plan} features
                      </button>
                    </div>

                    <div className="input-group mb-2">
                      <input
                        type="text"
                        className="iq-form-control"
                        placeholder="Add a custom feature and press Enter or Add..."
                        value={newFeatureText}
                        onChange={(e) => setNewFeatureText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddFeature();
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="btn btn-outline-secondary"
                        onClick={handleAddFeature}
                      >
                        + Add
                      </button>
                    </div>

                    <div className="d-flex flex-wrap gap-2 p-2 border rounded bg-light" style={{ minHeight: "60px" }}>
                      {formData.features.length === 0 ? (
                        <span className="text-muted small">No features added.</span>
                      ) : (
                        formData.features.map((item, idx) => (
                          <span
                            key={idx}
                            className="badge bg-white text-dark border d-flex align-items-center gap-2 py-2 px-3 rounded-pill"
                          >
                            <span>✓ {item}</span>
                            <button
                              type="button"
                              className="btn-close"
                              style={{ fontSize: "10px" }}
                              onClick={() => handleRemoveFeature(idx)}
                              aria-label="Remove feature"
                            ></button>
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                <div className="modal-footer border-top bg-light px-0 pb-0 mt-4">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setActiveTab("OVERVIEW")}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="iq-btn iq-btn-primary"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? "Saving Subscription..." : "Save Subscription"}
                  </button>
                </div>
              </form>
            ) : activeTab === "CHANGE_STATUS" ? (
              /* ================== TAB 3: STATUS CHANGE ================== */
              <form onSubmit={handleStatusSubmit}>
                <div className="mb-4">
                  <h6 className="fw-bold mb-1">Update Subscription Status</h6>
                  <p className="text-muted small">
                    Change the current operational state of the subscription for {company.name}.
                  </p>
                </div>

                <div className="mb-3">
                  <label className="iq-form-label">Subscription Status *</label>
                  <div className="row g-2">
                    {STATUS_ENUM.map((st) => (
                      <div key={st} className="col-12 col-md-6">
                        <label
                          className={`d-flex align-items-center gap-3 p-3 border rounded cursor-pointer ${
                            selectedStatus === st
                              ? "border-primary bg-primary-subtle"
                              : "bg-light"
                          }`}
                          style={{ cursor: "pointer" }}
                        >
                          <input
                            type="radio"
                            name="subStatus"
                            value={st}
                            checked={selectedStatus === st}
                            onChange={(e) => setSelectedStatus(e.target.value)}
                          />
                          <div>
                            <div className="fw-bold small">{st}</div>
                            <div className="text-muted small" style={{ fontSize: "12px" }}>
                              {st === "ACTIVE" && "Full workspace access to all assigned features."}
                              {st === "PENDING" && "Awaiting activation or payment confirmation."}
                              {st === "EXPIRED" && "End date reached. Access to interviews restricted."}
                              {st === "CANCELLED" && "Explicitly cancelled by administrator."}
                            </div>
                          </div>
                        </label>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mb-4">
                  <label className="iq-form-label">Reason / Notes (Optional)</label>
                  <textarea
                    rows={2}
                    className="iq-form-control"
                    placeholder="Provide a reason for auditing or internal reference..."
                    value={statusReason}
                    onChange={(e) => setStatusReason(e.target.value)}
                  />
                </div>

                <div className="modal-footer border-top bg-light px-0 pb-0">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setActiveTab("OVERVIEW")}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className={`btn ${
                      selectedStatus === "CANCELLED" || selectedStatus === "EXPIRED"
                        ? "btn-danger"
                        : "btn-primary"
                    }`}
                    disabled={isSubmitting || selectedStatus === subscription?.status}
                  >
                    {isSubmitting ? "Updating..." : `Set Status to ${selectedStatus}`}
                  </button>
                </div>
              </form>
            ) : activeTab === "RENEW" ? (
              /* ================== TAB 4: RENEW / EXTEND ================== */
              <form onSubmit={handleRenewalSubmit}>
                <div className="mb-4">
                  <h6 className="fw-bold mb-1">Renew or Extend Subscription</h6>
                  <p className="text-muted small">
                    Extend the validity period for {company.name}'s subscription.
                  </p>
                </div>

                {/* Current Validity Callout */}
                <div className="p-3 bg-light rounded border mb-4">
                  <div className="d-flex justify-content-between align-items-center mb-1">
                    <span className="text-muted small">Current Plan & Status:</span>
                    <div>
                      {renderPlanBadge(subscription?.plan)} &nbsp;
                      {renderStatusBadge(subscription?.status)}
                    </div>
                  </div>
                  <div className="d-flex justify-content-between align-items-center">
                    <span className="text-muted small">Current Expiration:</span>
                    <span className="fw-medium text-dark">
                      {subscription?.endDate
                        ? new Date(subscription.endDate).toLocaleDateString(undefined, {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                          })
                        : "No end date"}
                    </span>
                  </div>
                </div>

                {/* Duration Shortcuts */}
                <div className="mb-4">
                  <label className="iq-form-label mb-2">Extension Duration *</label>
                  <div className="row g-2 mb-2">
                    {[
                      { label: "+1 Month", months: 1, cycle: "MONTHLY" },
                      { label: "+3 Months", months: 3, cycle: "MONTHLY" },
                      { label: "+6 Months", months: 6, cycle: "MONTHLY" },
                      { label: "+1 Year (12 Mo)", months: 12, cycle: "YEARLY" },
                    ].map((item) => (
                      <div key={item.label} className="col-6 col-md-3">
                        <button
                          type="button"
                          className={`btn btn-sm w-100 ${
                            Number(renewalMonths) === item.months
                              ? "btn-primary"
                              : "btn-outline-secondary"
                          }`}
                          onClick={() => {
                            setRenewalMonths(item.months);
                            setRenewalBillingCycle(item.cycle);
                          }}
                        >
                          {item.label}
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="row g-2 align-items-center">
                    <div className="col-12 col-md-6">
                      <label className="text-muted small mb-1">Or custom months:</label>
                      <input
                        type="number"
                        min={1}
                        max={120}
                        className="iq-form-control"
                        value={renewalMonths}
                        onChange={(e) =>
                          setRenewalMonths(Math.max(1, parseInt(e.target.value) || 1))
                        }
                      />
                    </div>
                    <div className="col-12 col-md-6">
                      <label className="text-muted small mb-1">Billing Cycle:</label>
                      <select
                        className="form-select"
                        value={renewalBillingCycle}
                        onChange={(e) => setRenewalBillingCycle(e.target.value)}
                      >
                        <option value="MONTHLY">MONTHLY</option>
                        <option value="YEARLY">YEARLY</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Projected New Validity */}
                <div className="p-3 bg-success-subtle border border-success-subtle rounded mb-4">
                  <div className="d-flex justify-content-between align-items-center">
                    <div>
                      <div className="small fw-bold text-success-emphasis">
                        Projected New Expiration Date:
                      </div>
                      <div className="h5 fw-bold text-success mb-0">
                        {calculateProjectedEndDate()}
                      </div>
                    </div>
                    <span className="badge bg-success text-white px-3 py-2">
                      Will be set to ACTIVE
                    </span>
                  </div>
                </div>

                <div className="modal-footer border-top bg-light px-0 pb-0">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setActiveTab("OVERVIEW")}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="iq-btn iq-btn-primary"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? "Processing Renewal..." : "Confirm Renewal & Activate"}
                  </button>
                </div>
              </form>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export default SubscriptionModal;
