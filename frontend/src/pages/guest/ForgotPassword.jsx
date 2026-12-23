import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { forgotPassword, verifyOtp } from "../../services/authService";
import BrandMark from "../../components/common/BrandMark";
import usePageTitle from "../../hooks/usePageTitle";

function ForgotPassword() {
  const navigate = useNavigate();
  usePageTitle("Forgot Password");
  const [step, setStep] = useState(1); // 1: Email, 2: OTP
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleEmailSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      await forgotPassword(email);
      setStep(2);
    } catch (err) {
      // Show generic message even on error to prevent email enumeration
      // But if there's a specific rate limit or other error, show it
      setError(err.response?.data?.message || "An error occurred. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOtpSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      const data = await verifyOtp(email, otp);
      const resetToken = data.data.resetToken;
      // Navigate to Reset Password page, passing email and token securely via state
      navigate("/reset-password", { state: { email, resetToken }, replace: true });
    } catch (err) {
      setError(err.response?.data?.message || "Invalid OTP. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="iq-auth-page">
      <section className="iq-auth-visual">
        <div>
          <BrandMark />
        </div>
        <div className="iq-auth-visual-content">
          <div className="iq-section-label">ACCOUNT RECOVERY</div>
          <h1>Get back into your workspace.</h1>
          <p>
            Enter your email to receive a secure one-time password and reset your account access.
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

          <h1 className="iq-login-title">
            {step === 1 ? "Forgot password?" : "Enter OTP"}
          </h1>
          <p className="iq-login-subtitle">
            {step === 1 
              ? "No worries, we'll send you reset instructions."
              : `We sent a 6-digit code to ${email}`}
          </p>

          {error && (
            <div className="alert alert-danger border-0 small" role="alert">
              {error}
            </div>
          )}

          {step === 1 ? (
            <form onSubmit={handleEmailSubmit}>
              <div className="iq-login-form-group">
                <label htmlFor="email" className="iq-form-label">Email address</label>
                <input
                  id="email"
                  type="email"
                  className="iq-form-control"
                  placeholder="you@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <button
                type="submit"
                className="iq-btn iq-btn-primary iq-login-submit"
                disabled={isSubmitting}
              >
                {isSubmitting ? "Sending..." : "Reset password"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleOtpSubmit}>
              <div className="iq-login-form-group">
                <label htmlFor="otp" className="iq-form-label">One-Time Password</label>
                <input
                  id="otp"
                  type="text"
                  className="iq-form-control"
                  placeholder="123456"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  required
                />
              </div>
              <button
                type="submit"
                className="iq-btn iq-btn-primary iq-login-submit"
                disabled={isSubmitting || otp.length !== 6}
              >
                {isSubmitting ? "Verifying..." : "Verify OTP"}
              </button>
              
              <div className="mt-3 text-center">
                <button
                  type="button"
                  className="iq-login-back"
                  onClick={() => setStep(1)}
                  disabled={isSubmitting}
                  style={{ marginTop: 0 }}
                >
                  Did not receive it? Try again
                </button>
              </div>
            </form>
          )}

          <button
            type="button"
            className="iq-login-back"
            onClick={() => navigate("/login")}
          >
            ← Back to log in
          </button>
        </div>
      </section>
    </div>
  );
}

export default ForgotPassword;
