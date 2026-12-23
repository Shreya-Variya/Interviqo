import { useState, useEffect, useRef } from "react";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";
import { updateProfile } from "../../services/authService";

function EditProfileModal({ isOpen, onClose }) {
  const { user, updateUser } = useAuth();
  const { showToast } = useToast();

  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    phone: "",
    profileImage: "",
  });
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (user && isOpen) {
      setFormData({
        firstName: user.firstName || "",
        lastName: user.lastName || "",
        phone: user.phone || "",
        profileImage: user.profileImage || "",
      });
      setErrors({});
    }
  }, [user, isOpen]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      showToast("Please select a valid image file (PNG, JPG, WEBP)", "error");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showToast("Image size must be less than 5MB", "error");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setFormData((prev) => ({ ...prev, profileImage: reader.result }));
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveImage = () => {
    setFormData((prev) => ({ ...prev, profileImage: "" }));
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const validate = () => {
    const newErrors = {};
    if (!formData.firstName.trim()) {
      newErrors.firstName = "First name is required";
    }
    if (!formData.lastName.trim()) {
      newErrors.lastName = "Last name is required";
    }
    return newErrors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await updateProfile({
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
        phone: formData.phone.trim() || null,
        profileImage: formData.profileImage || null,
      });

      if (res.success) {
        updateUser(res.data.user);
        showToast("Profile updated successfully!", "success");
        onClose();
      }
    } catch (err) {
      showToast(
        err.response?.data?.message || "Failed to update profile. Please try again.",
        "error"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const initials = `${formData.firstName?.charAt(0) || user?.firstName?.charAt(0) || ""}${
    formData.lastName?.charAt(0) || user?.lastName?.charAt(0) || ""
  }`.toUpperCase() || "U";

  return (
    <div
      className="modal fade show d-block"
      tabIndex="-1"
      style={{ backgroundColor: "rgba(0,0,0,0.55)", zIndex: 1060 }}
    >
      <div className="modal-dialog modal-dialog-centered">
        <div className="modal-content border-0 shadow">
          {/* Header */}
          <div className="modal-header border-bottom py-3 px-4">
            <div className="d-flex align-items-center gap-2">
              <span className="fs-5">👤</span>
              <h5 className="modal-title fw-bold mb-0 text-dark">Edit Profile</h5>
            </div>
            <button
              type="button"
              className="btn-close"
              onClick={onClose}
              disabled={isSubmitting}
            />
          </div>

          <form onSubmit={handleSubmit} noValidate>
            <div className="modal-body p-4">
              {/* Profile Picture Section */}
              <div className="d-flex align-items-center gap-3 mb-4 p-3 rounded bg-light border">
                <div className="position-relative">
                  {formData.profileImage ? (
                    <img
                      src={formData.profileImage}
                      alt="Profile"
                      className="rounded-circle border border-2 border-primary object-fit-cover shadow-sm"
                      style={{ width: "68px", height: "68px" }}
                      onError={() => setFormData((prev) => ({ ...prev, profileImage: "" }))}
                    />
                  ) : (
                    <div
                      className="rounded-circle d-flex align-items-center justify-content-center text-white fw-bold shadow-sm"
                      style={{
                        width: "68px",
                        height: "68px",
                        background: "linear-gradient(135deg, #635bff 0%, #8b85ff 100%)",
                        fontSize: "22px",
                      }}
                    >
                      {initials}
                    </div>
                  )}
                </div>

                <div className="flex-grow-1">
                  <div className="fw-semibold text-dark mb-1">Profile Photo</div>
                  <div className="d-flex flex-wrap align-items-center gap-2">
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleImageUpload}
                      accept="image/*"
                      style={{ display: "none" }}
                    />
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-primary"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      📷 Change Photo
                    </button>
                    {formData.profileImage && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger"
                        onClick={handleRemoveImage}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <div className="text-muted small mt-1" style={{ fontSize: "11px" }}>
                    PNG, JPG, or WEBP (Max 5MB)
                  </div>
                </div>
              </div>

              {/* Name Fields */}
              <div className="row g-3 mb-3">
                <div className="col-12 col-sm-6">
                  <label className="iq-form-label">
                    First Name <span className="text-danger">*</span>
                  </label>
                  <input
                    type="text"
                    name="firstName"
                    className={`iq-form-control ${errors.firstName ? "is-invalid" : ""}`}
                    placeholder="Enter first name"
                    value={formData.firstName}
                    onChange={handleChange}
                  />
                  {errors.firstName && (
                    <div className="text-danger small mt-1">{errors.firstName}</div>
                  )}
                </div>

                <div className="col-12 col-sm-6">
                  <label className="iq-form-label">
                    Last Name <span className="text-danger">*</span>
                  </label>
                  <input
                    type="text"
                    name="lastName"
                    className={`iq-form-control ${errors.lastName ? "is-invalid" : ""}`}
                    placeholder="Enter last name"
                    value={formData.lastName}
                    onChange={handleChange}
                  />
                  {errors.lastName && (
                    <div className="text-danger small mt-1">{errors.lastName}</div>
                  )}
                </div>
              </div>

              {/* Contact Phone */}
              <div className="mb-3">
                <label className="iq-form-label">Phone Number</label>
                <input
                  type="text"
                  name="phone"
                  className="iq-form-control"
                  placeholder="e.g. +91 9876543210"
                  value={formData.phone}
                  onChange={handleChange}
                />
              </div>

              {/* Locked Organization Email */}
              <div className="mb-3">
                <div className="d-flex justify-content-between align-items-center mb-1">
                  <label className="iq-form-label mb-0">Email Address</label>
                  <span className="badge bg-secondary-subtle text-secondary small" style={{ fontSize: "10px" }}>
                    🔒 Locked
                  </span>
                </div>
                <input
                  type="email"
                  className="iq-form-control bg-light"
                  value={user?.email || ""}
                  disabled
                  readOnly
                  style={{ cursor: "not-allowed" }}
                />
                <div className="text-muted small mt-1" style={{ fontSize: "11px" }}>
                  Official account email managed by platform security.
                </div>
              </div>

              {/* User Role & Access Tier */}
              <div>
                <label className="iq-form-label">Assigned Role</label>
                <div className="p-2 px-3 rounded bg-light border d-flex align-items-center justify-content-between">
                  <span className="small text-muted">Platform Role</span>
                  <span className="badge rounded-pill bg-primary-subtle text-primary border border-primary-subtle px-3 py-1">
                    {user?.role?.replace(/_/g, " ")}
                  </span>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="modal-footer border-top bg-light px-4 py-3">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onClose}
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
  );
}

export default EditProfileModal;
