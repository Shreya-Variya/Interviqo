import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { loginUser } from "../../services/authService";
import { useAuth } from "../../hooks/useAuth";
import BrandMark from "../../components/common/BrandMark";
import usePageTitle from "../../hooks/usePageTitle";

function Login() {
  const navigate = useNavigate();
  const { login } = useAuth();
  usePageTitle("Login");
  const [formData, setFormData] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const validateForm = () => {
    const newErrors = {};
    const emailTrimmed = formData.email.trim();
    if (!emailTrimmed) {
      newErrors.email = "Email address is required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
      newErrors.email = "Please enter a valid email address";
    }

    if (!formData.password) {
      newErrors.password = "Password is required";
    }

    return newErrors;
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));
    if (errors[name]) {
      setErrors((previous) => ({
        ...previous,
        [name]: "",
      }));
    }
    if (error) {
      setError("");
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    const validationErrors = validateForm();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }
    setErrors({});

    setIsSubmitting(true);
    try {
      const data = await loginUser({
        email: formData.email.trim(),
        password: formData.password,
      });
      const { user, accessToken } = data.data; // Improvement 11: no refreshToken in body
      login({ user, accessToken });
      const roleRoutes = {
        SUPER_ADMIN: "/super-admin/dashboard",
        COMPANY_ADMIN: "/company-admin/dashboard",
        RECRUITER: "/recruiter/dashboard",
        INTERVIEWER: "/interviewer/dashboard",
        CANDIDATE: "/candidate/dashboard",
      };
      const destination = roleRoutes[user.role];
      if (!destination) throw new Error("Invalid user role");
      navigate(destination, { replace: true });
    } catch (error) {
      setError(
        error.response?.data?.message || "Unable to login. Please try again.",
      );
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
          <div className="iq-section-label">INTERVIQO WORKSPACE</div>
          <h1>One workspace for better interviews.</h1>
          <p>
            Connect hiring teams, interviewers and candidates through a smarter
            recruitment workflow.
          </p>
          <div className="iq-auth-points">
            <span className="iq-auth-point">AI-powered hiring</span>
            <span className="iq-auth-point">Real-time interviews</span>
            <span className="iq-auth-point">Hiring analytics</span>
          </div>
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
          <h1 className="iq-login-title">Welcome back</h1>
          <p className="iq-login-subtitle">
            Sign in to continue to your Interviqo workspace.
          </p>
          {error && (
            <div className="alert alert-danger border-0 small" role="alert">
              {error}
            </div>
          )}
          <form onSubmit={handleSubmit} noValidate>
            <div className="iq-login-form-group">
              <label htmlFor="email" className="iq-form-label">
                Email address
              </label>
              <div className="position-relative">
                <i
                  className="bi bi-envelope position-absolute start-0 top-50 translate-middle-y ms-3 text-muted"
                  style={{ fontSize: "16px", pointerEvents: "none" }}
                  aria-hidden="true"
                />
                <input
                  id="email"
                  name="email"
                  type="email"
                  className={`iq-form-control ${errors.email ? "is-invalid" : ""}`}
                  placeholder="you@company.com"
                  value={formData.email}
                  onChange={handleChange}
                  autoComplete="email"
                  style={{ paddingLeft: "42px" }}
                />
              </div>
              {errors.email && (
                <div className="text-danger small mt-1 d-flex align-items-center gap-1">
                  <i className="bi bi-exclamation-circle" style={{ fontSize: "12px" }} />
                  <span>{errors.email}</span>
                </div>
              )}
            </div>
            <div className="iq-login-form-group">
              <div className="d-flex justify-content-between align-items-center mb-1">
                <label htmlFor="password" className="iq-form-label mb-0">
                  Password
                </label>
                <button
                  type="button"
                  className="btn btn-link p-0 text-decoration-none"
                  style={{ fontSize: "11px", color: "#6c63ff" }}
                  onClick={() => navigate("/forgot-password")}
                >
                  Forgot password?
                </button>
              </div>
              <div className="position-relative">
                <i
                  className="bi bi-lock position-absolute start-0 top-50 translate-middle-y ms-3 text-muted"
                  style={{ fontSize: "17px", pointerEvents: "none" }}
                  aria-hidden="true"
                />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  className={`iq-form-control ${errors.password ? "is-invalid" : ""}`}
                  placeholder="Enter your password"
                  value={formData.password}
                  onChange={handleChange}
                  autoComplete="current-password"
                  style={{ paddingLeft: "42px", paddingRight: "42px" }}
                />
                <button
                  type="button"
                  className="btn btn-link position-absolute end-0 top-50 translate-middle-y text-decoration-none"
                  onClick={() => setShowPassword(!showPassword)}
                  style={{ color: "#6c757d", padding: "0 12px", fontSize: "16px" }}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  tabIndex="-1"
                >
                  <i className={`bi ${showPassword ? "bi-eye-slash" : "bi-eye"}`} />
                </button>
              </div>
              {errors.password && (
                <div className="text-danger small mt-1 d-flex align-items-center gap-1">
                  <i className="bi bi-exclamation-circle" style={{ fontSize: "12px" }} />
                  <span>{errors.password}</span>
                </div>
              )}
            </div>
            <button
              type="submit"
              className="iq-btn iq-btn-primary iq-login-submit"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Signing in..." : "Sign in"}
            </button>
          </form>
          <button
            type="button"
            className="iq-login-back"
            onClick={() => navigate("/")}
          >
            ← Back to Interviqo
          </button>
        </div>
      </section>
    </div>
  );
}

export default Login;
