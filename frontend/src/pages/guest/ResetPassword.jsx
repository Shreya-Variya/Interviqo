import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { resetPassword } from "../../services/authService";
import BrandMark from "../../components/common/BrandMark";
import usePageTitle from "../../hooks/usePageTitle";

function ResetPassword() {
  usePageTitle("Reset Password");
  const navigate = useNavigate();
  const location = useLocation();
  const [formData, setFormData] = useState({ newPassword: "", confirmPassword: "" });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Extract email and resetToken passed securely from OTP verification step
  const email = location.state?.email;
  const resetToken = location.state?.resetToken;

  useEffect(() => {
    // If the user lands here directly without OTP verification, redirect to forgot-password
    if (!email || !resetToken) {
      navigate("/forgot-password", { replace: true });
    }
  }, [email, resetToken, navigate]);

  const handleChange = (e) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (formData.newPassword !== formData.confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    setError("");
    setIsSubmitting(true);
    try {
      await resetPassword(email, resetToken, formData.newPassword, formData.confirmPassword);
      setSuccess("Your password has been successfully reset. You can now log in.");
      // Clear the form
      setFormData({ newPassword: "", confirmPassword: "" });
    } catch (err) {
      setError(err.response?.data?.message || "An error occurred. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!email || !resetToken) {
    return null; // Will redirect in useEffect
  }

  return (
    <div className="iq-auth-page">
      <section className="iq-auth-visual">
        <div>
          <BrandMark />
        </div>
        <div className="iq-auth-visual-content">
          <div className="iq-section-label">SECURE YOUR ACCOUNT</div>
          <h1>Set your new password.</h1>
          <p>
            Choose a strong password to protect your Interviqo workspace.
          </p>
        </div>
        <div className="small text-secondary">
          © {new Date().getFullYear()} Interviqo
        </div>
      </section>

      <section className="iq-auth-panel">
        <div className="iq-login-box">
          <div className="iq-login-brand">
            <BrandMark />
          </div>

          <h1 className="iq-login-title">Reset password</h1>
          <p className="iq-login-subtitle">
            Create a new password for {email}
          </p>

          {error && (
            <div className="alert alert-danger border-0 small" role="alert">
              {error}
            </div>
          )}

          {success ? (
            <div className="text-center">
              <div className="alert alert-success border-0 small" role="alert">
                {success}
              </div>
              <button
                type="button"
                className="iq-btn iq-btn-primary iq-login-submit"
                onClick={() => navigate("/login")}
              >
                Go to login
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              <div className="iq-login-form-group">
                <label htmlFor="newPassword" className="iq-form-label">New Password</label>
                <div className="position-relative">
                  <input
                    id="newPassword"
                    name="newPassword"
                    type={showNewPassword ? "text" : "password"}
                    className="iq-form-control"
                    placeholder="Enter new password"
                    value={formData.newPassword}
                    onChange={handleChange}
                    required
                    minLength={8}
                    style={{ paddingRight: "40px" }}
                  />
                  <button
                    type="button"
                    className="btn btn-link position-absolute end-0 top-50 translate-middle-y text-decoration-none"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    style={{ color: "#6c757d", padding: "0 12px", fontSize: "16px" }}
                    tabIndex="-1"
                  >
                    <i className={`bi ${showNewPassword ? "bi-eye-slash" : "bi-eye"}`}></i>
                    
                  </button>
                </div>
              </div>
              
              <div className="iq-login-form-group">
                <label htmlFor="confirmPassword" className="iq-form-label">Confirm Password</label>
                <div className="position-relative">
                  <input
                    id="confirmPassword"
                    name="confirmPassword"
                    type={showConfirmPassword ? "text" : "password"}
                    className="iq-form-control"
                    placeholder="Confirm new password"
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    required
                    minLength={8}
                    style={{ paddingRight: "40px" }}
                  />
                  <button
                    type="button"
                    className="btn btn-link position-absolute end-0 top-50 translate-middle-y text-decoration-none"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    style={{ color: "#6c757d", padding: "0 12px", fontSize: "16px" }}
                    tabIndex="-1"
                  >
                    <i className={`bi ${showConfirmPassword ? "bi-eye-slash" : "bi-eye"}`}></i>
                    
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="iq-btn iq-btn-primary iq-login-submit"
                disabled={isSubmitting}
              >
                {isSubmitting ? "Saving..." : "Reset password"}
              </button>
            </form>
          )}

          {!success && (
            <button
              type="button"
              className="iq-login-back"
              onClick={() => navigate("/login")}
            >
              ← Cancel
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

export default ResetPassword;
