import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { verifySetupToken, setupAccountPassword } from "../../services/authService";
import BrandMark from "../../components/common/BrandMark";
import usePageTitle from "../../hooks/usePageTitle";

function SetupAccount() {
  usePageTitle("Set Up Account");
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const token = searchParams.get("token") || "";
  const email = searchParams.get("email") || "";

  const [isVerifying, setIsVerifying] = useState(true);
  const [tokenValid, setTokenValid] = useState(false);
  const [userInfo, setUserInfo] = useState(null);
  const [companyName, setCompanyName] = useState("");

  const [formData, setFormData] = useState({ password: "", confirmPassword: "" });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Verify setup token validity on mount
  useEffect(() => {
    let isMounted = true;

    if (!token || !email) {
      setError("Invalid or missing account setup link. Please contact your administrator.");
      setIsVerifying(false);
      return;
    }

    const checkToken = async () => {
      try {
        const res = await verifySetupToken(email, token);
        if (isMounted && res.success) {
          setTokenValid(true);
          setUserInfo(res.data.user);
          setCompanyName(res.data.companyName || "your company");
        }
      } catch (err) {
        if (isMounted) {
          setError(
            err.response?.data?.message ||
              "This setup link is invalid or has expired. Please ask your administrator to resend the invitation.",
          );
        }
      } finally {
        if (isMounted) {
          setIsVerifying(false);
        }
      }
    };

    checkToken();

    return () => {
      isMounted = false;
    };
  }, [token, email]);

  const handleChange = (e) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (formData.password.length < 8) {
      setError("Password must be at least 8 characters long");
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await setupAccountPassword({
        email,
        token,
        password: formData.password,
        confirmPassword: formData.confirmPassword,
      });

      setSuccess(res.message || "Your password has been set successfully! You can now log in.");
      setFormData({ password: "", confirmPassword: "" });
    } catch (err) {
      setError(err.response?.data?.message || "Failed to set up password. Please try again.");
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
          <div className="iq-section-label">COMPANY ONBOARDING</div>
          <h1>Activate your company admin account.</h1>
          <p>
            Set your secure password to start managing job openings, candidate evaluations, and recruitment workflows.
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

          <h1 className="iq-login-title">Set up your account</h1>
          <p className="iq-login-subtitle">
            {userInfo
              ? `Welcome, ${userInfo.firstName}! Choose a password for ${companyName}.`
              : email
              ? `Account setup for ${email}`
              : "Complete your Interviqo admin onboarding"}
          </p>

          {isVerifying && (
            <div className="text-center py-4">
              <div className="spinner-border text-primary" role="status">
                <span className="visually-hidden">Validating link...</span>
              </div>
              <p className="text-muted small mt-2 mb-0">Verifying your setup invitation...</p>
            </div>
          )}

          {!isVerifying && error && !success && (
            <div className="text-center">
              <div className="alert alert-danger border-0 small text-start" role="alert">
                {error}
              </div>
              <button
                type="button"
                className="iq-btn iq-btn-outline w-100 mt-2"
                onClick={() => navigate("/login")}
              >
                Go to Login
              </button>
            </div>
          )}

          {!isVerifying && success && (
            <div className="text-center">
              <div className="alert alert-success border-0 small text-start" role="alert">
                {success}
              </div>
              <button
                type="button"
                className="iq-btn iq-btn-primary iq-login-submit"
                onClick={() => navigate("/login")}
              >
                Sign In Now →
              </button>
            </div>
          )}

          {!isVerifying && tokenValid && !success && (
            <form onSubmit={handleSubmit}>
              <div className="iq-login-form-group mb-3">
                <label htmlFor="password" className="iq-form-label">
                  New Password <span className="text-danger">*</span>
                </label>
                <div className="position-relative">
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    className="iq-form-control"
                    placeholder="At least 8 characters"
                    value={formData.password}
                    onChange={handleChange}
                    required
                    minLength={8}
                    style={{ paddingRight: "40px" }}
                  />
                  <button
                    type="button"
                    className="btn btn-link position-absolute end-0 top-50 translate-middle-y text-decoration-none"
                    onClick={() => setShowPassword(!showPassword)}
                    style={{ color: "#6c757d", padding: "0 12px", fontSize: "16px" }}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    tabIndex="-1"
                  >
                    <i className={`bi ${showPassword ? "bi-eye-slash" : "bi-eye"}`}></i>
                  </button>
                </div>
              </div>

              <div className="iq-login-form-group mb-4">
                <label htmlFor="confirmPassword" className="iq-form-label">
                  Confirm Password <span className="text-danger">*</span>
                </label>
                <div className="position-relative">
                  <input
                    id="confirmPassword"
                    name="confirmPassword"
                    type={showConfirmPassword ? "text" : "password"}
                    className="iq-form-control"
                    placeholder="Re-enter your password"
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
                    aria-label={showConfirmPassword ? "Hide password" : "Show password"}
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
                {isSubmitting ? "Setting up password..." : "Complete Setup & Activate"}
              </button>
            </form>
          )}

          {!isVerifying && (
            <button
              type="button"
              className="iq-login-back mt-3"
              onClick={() => navigate("/login")}
            >
              Back to login
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

export default SetupAccount;
