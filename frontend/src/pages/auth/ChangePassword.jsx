import { useState } from "react";
import { changePassword, logoutUser } from "../../services/authService";
import { useAuth } from "../../hooks/useAuth";
import { useNavigate } from "react-router-dom";
import usePageTitle from "../../hooks/usePageTitle";

function ChangePassword() {
  usePageTitle("Change Password");
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [status, setStatus] = useState({ type: "", message: "" });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const handleChange = (e) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (formData.newPassword !== formData.confirmPassword) {
      setStatus({ type: "error", message: "New passwords do not match" });
      return;
    }
    
    setStatus({ type: "", message: "" });
    setIsSubmitting(true);
    
    try {
      await changePassword(
        formData.currentPassword,
        formData.newPassword,
        formData.confirmPassword
      );
      
      setStatus({ 
        type: "success", 
        message: "Password changed successfully. You will be logged out to securely apply changes." 
      });
      
      // Log them out securely after 2 seconds
      setTimeout(async () => {
        try {
          await logoutUser();
        } catch {
          // ignore logout error
        }
        logout();
        navigate("/login");
      }, 2500);

    } catch (err) {
      setStatus({ 
        type: "error", 
        message: err.response?.data?.message || "An error occurred. Please try again." 
      });
      setIsSubmitting(false);
    }
  };

  return (
    <div className="iq-page-content">
      <div className="iq-page-header">
        <div>
          <h1 className="iq-page-title">Change Password</h1>
          <p className="iq-page-subtitle">Update your account password securely.</p>
        </div>
      </div>

      <div className="iq-card" style={{ maxWidth: 500 }}>
        <div className="iq-card-body">
          {status.message && (
            <div className={`alert ${status.type === "error" ? "alert-danger" : "alert-success"} border-0 small`} role="alert">
              {status.message}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="iq-login-form-group mb-4">
              <label htmlFor="currentPassword" className="iq-form-label">Current Password</label>
              <div className="position-relative">
                <input
                  id="currentPassword"
                  name="currentPassword"
                  type={showCurrentPassword ? "text" : "password"}
                  className="iq-form-control"
                  placeholder="Enter current password"
                  value={formData.currentPassword}
                  onChange={handleChange}
                  required
                  style={{ paddingRight: "40px" }}
                />
                <button
                  type="button"
                  className="btn btn-link position-absolute end-0 top-50 translate-middle-y text-decoration-none"
                  onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                  style={{ color: "#6c757d", padding: "0 12px", fontSize: "16px" }}
                  tabIndex="-1"
                >
                  <i className={`bi ${showCurrentPassword ? "bi-eye-slash" : "bi-eye"}`}></i>
                  
                </button>
              </div>
            </div>
            
            <div className="iq-login-form-group mb-3">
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
            
            <div className="iq-login-form-group mb-4">
              <label htmlFor="confirmPassword" className="iq-form-label">Confirm New Password</label>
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
              className="iq-btn iq-btn-primary w-100"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Updating..." : "Update Password"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default ChangePassword;
