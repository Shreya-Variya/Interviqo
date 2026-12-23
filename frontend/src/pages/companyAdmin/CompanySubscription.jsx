import { useState, useEffect } from "react";
import { getMySubscription, PLAN_DETAILS } from "../../services/subscriptionService";
import { useToast } from "../../hooks/useToast";
import usePageTitle from "../../hooks/usePageTitle";

function CompanySubscription() {
  usePageTitle("Company Subscription");
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({ company: null, subscription: null });

  useEffect(() => {
    let isMounted = true;
    const fetchSubscription = async () => {
      try {
        const res = await getMySubscription();
        if (isMounted && res.success) {
          setData(res.data);
        }
      } catch (err) {
        if (isMounted) {
          showToast(
            err.response?.data?.message || "Failed to load company subscription",
            "error",
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchSubscription();

    return () => {
      isMounted = false;
    };
  }, [showToast]);

  const { company, subscription } = data;

  const renderStatusBadge = (status) => {
    switch (status) {
      case "ACTIVE":
        return (
          <span className="badge rounded-pill bg-success-subtle text-success border border-success-subtle px-3 py-1">
            ● Active
          </span>
        );
      case "EXPIRED":
        return (
          <span className="badge rounded-pill bg-danger-subtle text-danger border border-danger-subtle px-3 py-1">
            ● Expired
          </span>
        );
      case "CANCELLED":
        return (
          <span className="badge rounded-pill bg-secondary-subtle text-secondary border border-secondary-subtle px-3 py-1">
            ● Cancelled
          </span>
        );
      case "PENDING":
      default:
        return (
          <span className="badge rounded-pill bg-warning-subtle text-warning-emphasis border border-warning-subtle px-3 py-1">
            ● Pending
          </span>
        );
    }
  };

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

  if (loading) {
    return (
      <div className="iq-page-content text-center py-5">
        <div className="spinner-border text-primary mb-2" role="status">
          <span className="visually-hidden">Loading subscription...</span>
        </div>
        <div className="text-muted small">Loading your company subscription...</div>
      </div>
    );
  }

  return (
    <div className="iq-page-content">
      {/* Page Header */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div>
          <div className="d-flex align-items-center gap-2 mb-1">
            <h1 className="h3 fw-bold mb-0 text-dark">Company Subscription</h1>
            <span className="badge rounded-pill bg-primary-subtle text-primary border border-primary-subtle small px-2 py-1">
              Billing & Quotas
            </span>
          </div>
          <p className="text-muted small mb-0">
            View your company's current tier, active features, and billing details.
          </p>
        </div>
        {company && (
          <div className="d-flex align-items-center gap-2 px-3 py-2 bg-light border rounded">
            <span className="text-muted small">Company Workspace:</span>
            <span className="fw-semibold text-dark">{company.name}</span>
          </div>
        )}
      </div>

      {!subscription ? (
        <div className="iq-card p-5 text-center border">
          <div
            className="rounded-circle d-inline-flex align-items-center justify-content-center bg-light border mb-3 text-secondary"
            style={{ width: "52px", height: "52px" }}
          >
            <i className="bi bi-file-earmark-text fs-4" />
          </div>
          <h3 className="h6 fw-bold mb-2 text-dark">No Active Subscription</h3>
          <p className="text-muted small mb-4" style={{ maxWidth: "440px", margin: "0 auto" }}>
            Your organization does not currently have an active subscription assigned. Please reach out to your platform administrator to activate your plan.
          </p>
          <a
            href="mailto:support@interviqo.com"
            className="iq-btn iq-btn-primary btn-sm text-decoration-none d-inline-block"
          >
            Contact Interviqo Support
          </a>
        </div>
      ) : (
        <div className="row g-4">
          {/* Main Subscription Card */}
          <div className="col-12 col-lg-8">
            <div className="iq-banner-card shadow-sm mb-4">
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
                <div className="d-flex align-items-center gap-3">
                  <h3 className="h4 fw-bold mb-0 text-dark">
                    {subscription.plan} Tier
                  </h3>
                  {renderPlanBadge(subscription.plan)}
                  {renderStatusBadge(subscription.status)}
                </div>
                <div className="text-end">
                  <span className="h3 fw-bold text-primary mb-0">
                    ₹{subscription.price?.toLocaleString("en-IN") || subscription.price}
                  </span>
                  <span className="text-muted small">
                    {" "}/ {subscription.billingCycle?.toLowerCase()}
                  </span>
                </div>
              </div>

              <hr className="my-3 opacity-25" />

              <div className="row g-3 py-2">
                <div className="col-12 col-sm-4">
                  <span className="text-muted small d-block">Start Date</span>
                  <span className="fw-medium text-dark">
                    {new Date(subscription.startDate).toLocaleDateString(undefined, {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })}
                  </span>
                </div>
                <div className="col-12 col-sm-4">
                  <span className="text-muted small d-block">Renewal / End Date</span>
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
                <div className="col-12 col-sm-4">
                  <span className="text-muted small d-block">Time Remaining</span>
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

              {subscription.status === "EXPIRED" && (
                <div className="alert alert-danger border-0 small mt-3 mb-0" role="alert">
                  ⚠️ <strong>Notice:</strong> Your subscription has expired. Please contact your platform Super Admin to renew your subscription.
                </div>
              )}

              {subscription.status === "CANCELLED" && (
                <div className="alert alert-warning border-0 small mt-3 mb-0" role="alert">
                  ⚠️ <strong>Notice:</strong> Your subscription is currently cancelled.
                </div>
              )}
            </div>

            {/* Plan Features */}
            <div className="iq-card p-4 shadow-sm">
              <h5 className="h6 fw-bold text-dark mb-3">
                Features Included in Your Plan ({subscription.features?.length || 0})
              </h5>
              {subscription.features?.length === 0 ? (
                <p className="text-muted small mb-0">No specific features listed.</p>
              ) : (
                <div className="row g-3">
                  {subscription.features.map((feature, idx) => (
                    <div key={idx} className="col-12 col-md-6">
                      <div className="p-3 bg-light rounded border d-flex align-items-center gap-2">
                        <span className="text-success fw-bold">✓</span>
                        <span className="small text-dark fw-medium">{feature}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Sidebar: Plan Management & Support Notice */}
          <div className="col-12 col-lg-4">
            <div className="iq-card p-4 bg-light shadow-sm mb-3">
              <h6 className="fw-bold text-dark mb-2">Platform Managed Plan</h6>
              <p className="text-muted small mb-3">
                Company subscriptions and seat allotments are managed directly by Interviqo Super Administrators.
              </p>
              <div className="p-3 bg-white rounded border mb-3">
                <span className="text-muted small d-block">Billing & Quota Support:</span>
                <span className="fw-semibold text-primary small">support@interviqo.com</span>
              </div>
              <p className="text-muted small mb-0" style={{ fontSize: "12px", lineHeight: "1.5" }}>
                Need to add interviewer seats, upgrade to Enterprise, or request custom AI evaluation models? Get in touch with our enterprise accounts team.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default CompanySubscription;
