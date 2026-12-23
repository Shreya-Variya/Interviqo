import { useState, useEffect, useCallback, useRef } from "react";
import usePageTitle from "../../hooks/usePageTitle";
import { useToast } from "../../hooks/useToast";
import { useAuth } from "../../hooks/useAuth";
import {
  getCandidateProfile,
  updateCandidateProfile,
  getCandidateResume,
  uploadCandidateResume,
  downloadCandidateResume,
} from "../../services/candidateJobService";

export default function CandidateProfile() {
  usePageTitle("Candidate Profile & Resume");
  const { showToast } = useToast();
  const { user: authUser } = useAuth();

  const fileInputRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingResume, setUploadingResume] = useState(false);
  const [downloadingResume, setDownloadingResume] = useState(false);
  const [activeTab, setActiveTab] = useState("general");

  // Profile Form State
  const [profile, setProfile] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    location: "",
    headline: "",
    summary: "",
    skills: [],
    experience: [],
    education: [],
  });

  // Resume State
  const [resumeInfo, setResumeInfo] = useState(null);
  const [newSkill, setNewSkill] = useState("");

  // Experience Modal / Sub-form State
  const [showExpModal, setShowExpModal] = useState(false);
  const [expForm, setExpForm] = useState({
    title: "",
    company: "",
    location: "",
    startDate: "",
    endDate: "",
    current: false,
    description: "",
  });
  const [editingExpIndex, setEditingExpIndex] = useState(null);

  // Education Modal / Sub-form State
  const [showEduModal, setShowEduModal] = useState(false);
  const [eduForm, setEduForm] = useState({
    institution: "",
    degree: "",
    fieldOfStudy: "",
    startDate: "",
    endDate: "",
    grade: "",
    description: "",
  });
  const [editingEduIndex, setEditingEduIndex] = useState(null);

  // Fetch initial profile & resume
  const fetchProfileData = useCallback(async () => {
    setLoading(true);
    try {
      const [profileRes, resumeRes] = await Promise.all([
        getCandidateProfile(),
        getCandidateResume(),
      ]);

      if (profileRes.success && profileRes.data?.profile) {
        const p = profileRes.data.profile;
        setProfile({
          firstName: p.firstName || "",
          lastName: p.lastName || "",
          email: p.email || authUser?.email || "",
          phone: p.phone || "",
          location: p.location || "",
          headline: p.headline || "",
          summary: p.summary || "",
          skills: Array.isArray(p.skills) ? p.skills : [],
          experience: Array.isArray(p.experience) ? p.experience : [],
          education: Array.isArray(p.education) ? p.education : [],
        });
      }

      if (resumeRes.success && resumeRes.data) {
        setResumeInfo(resumeRes.data.resume || null);
      }
    } catch (err) {
      console.error("Failed to load candidate profile:", err);
      showToast(err.response?.data?.message || "Failed to load candidate profile", "error");
    } finally {
      setLoading(false);
    }
  }, [authUser, showToast]);

  useEffect(() => {
    fetchProfileData();
  }, [fetchProfileData]);

  // Handle General Profile Save
  const handleSaveGeneralProfile = async (e) => {
    e.preventDefault();
    if (!profile.firstName.trim() || !profile.lastName.trim()) {
      showToast("First name and last name are required", "error");
      return;
    }

    setSavingProfile(true);
    try {
      const payload = {
        firstName: profile.firstName.trim(),
        lastName: profile.lastName.trim(),
        phone: profile.phone.trim() || null,
        location: profile.location.trim() || null,
        headline: profile.headline.trim() || null,
        summary: profile.summary.trim() || null,
        skills: profile.skills,
        experience: profile.experience,
        education: profile.education,
      };

      const res = await updateCandidateProfile(payload);
      if (res.success) {
        showToast("Profile updated successfully", "success");
      }
    } catch (err) {
      console.error("Failed to update profile:", err);
      showToast(err.response?.data?.message || "Failed to update profile", "error");
    } finally {
      setSavingProfile(false);
    }
  };

  // Handle Resume Upload / Replacement
  const handleResumeFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Check size (5MB max)
    if (file.size > 5 * 1024 * 1024) {
      showToast("File size exceeds 5MB limit. Please upload a smaller file.", "error");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    // Check extension
    const validExts = [".pdf", ".doc", ".docx"];
    const ext = "." + file.name.split(".").pop().toLowerCase();
    if (!validExts.includes(ext)) {
      showToast("Invalid file type. Please upload a PDF, DOC, or DOCX document.", "error");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    const formData = new FormData();
    formData.append("resume", file);

    setUploadingResume(true);
    try {
      const res = await uploadCandidateResume(formData);
      if (res.success && res.data?.resume) {
        setResumeInfo(res.data.resume);
        showToast("Resume uploaded successfully! Used for future job applications.", "success");
      }
    } catch (err) {
      console.error("Failed to upload resume:", err);
      showToast(err.response?.data?.message || "Failed to upload resume document", "error");
    } finally {
      setUploadingResume(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // Secure Resume Download
  const handleDownloadResume = async () => {
    if (!resumeInfo) return;
    setDownloadingResume(true);
    try {
      const res = await downloadCandidateResume();
      const blob = new Blob([res.data], {
        type: resumeInfo.mimeType || "application/pdf",
      });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = resumeInfo.originalName || "resume.pdf";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(downloadUrl);
    } catch (err) {
      console.error("Failed to download resume:", err);
      showToast(err.response?.data?.message || "Failed to download resume document", "error");
    } finally {
      setDownloadingResume(false);
    }
  };

  // Skills handlers
  const handleAddSkill = (e) => {
    e.preventDefault();
    const skillTrimmed = newSkill.trim();
    if (!skillTrimmed) return;
    if (profile.skills.some((s) => s.toLowerCase() === skillTrimmed.toLowerCase())) {
      showToast("Skill is already added", "info");
      setNewSkill("");
      return;
    }
    if (profile.skills.length >= 50) {
      showToast("Maximum of 50 skills reached", "warning");
      return;
    }
    setProfile((prev) => ({
      ...prev,
      skills: [...prev.skills, skillTrimmed],
    }));
    setNewSkill("");
  };

  const handleRemoveSkill = (skillToRemove) => {
    setProfile((prev) => ({
      ...prev,
      skills: prev.skills.filter((s) => s !== skillToRemove),
    }));
  };

  // Experience handlers
  const handleOpenAddExp = () => {
    setExpForm({
      title: "",
      company: "",
      location: "",
      startDate: "",
      endDate: "",
      current: false,
      description: "",
    });
    setEditingExpIndex(null);
    setShowExpModal(true);
  };

  const handleOpenEditExp = (index) => {
    const item = profile.experience[index];
    setExpForm({
      title: item.title || "",
      company: item.company || "",
      location: item.location || "",
      startDate: item.startDate ? item.startDate.substring(0, 10) : "",
      endDate: item.endDate ? item.endDate.substring(0, 10) : "",
      current: Boolean(item.current),
      description: item.description || "",
    });
    setEditingExpIndex(index);
    setShowExpModal(true);
  };

  const handleSaveExpItem = (e) => {
    e.preventDefault();
    if (!expForm.title.trim() || !expForm.company.trim()) {
      showToast("Title and Company are required", "error");
      return;
    }

    const updatedList = [...profile.experience];
    const newEntry = {
      title: expForm.title.trim(),
      company: expForm.company.trim(),
      location: expForm.location.trim(),
      startDate: expForm.startDate || null,
      endDate: expForm.current ? null : expForm.endDate || null,
      current: expForm.current,
      description: expForm.description.trim(),
    };

    if (editingExpIndex !== null) {
      updatedList[editingExpIndex] = newEntry;
    } else {
      updatedList.push(newEntry);
    }

    setProfile((prev) => ({ ...prev, experience: updatedList }));
    setShowExpModal(false);
  };

  const handleDeleteExpItem = (index) => {
    setProfile((prev) => ({
      ...prev,
      experience: prev.experience.filter((_, i) => i !== index),
    }));
  };

  // Education handlers
  const handleOpenAddEdu = () => {
    setEduForm({
      institution: "",
      degree: "",
      fieldOfStudy: "",
      startDate: "",
      endDate: "",
      grade: "",
      description: "",
    });
    setEditingEduIndex(null);
    setShowEduModal(true);
  };

  const handleOpenEditEdu = (index) => {
    const item = profile.education[index];
    setEduForm({
      institution: item.institution || "",
      degree: item.degree || "",
      fieldOfStudy: item.fieldOfStudy || "",
      startDate: item.startDate ? item.startDate.substring(0, 10) : "",
      endDate: item.endDate ? item.endDate.substring(0, 10) : "",
      grade: item.grade || "",
      description: item.description || "",
    });
    setEditingEduIndex(index);
    setShowEduModal(true);
  };

  const handleSaveEduItem = (e) => {
    e.preventDefault();
    if (!eduForm.institution.trim()) {
      showToast("Institution name is required", "error");
      return;
    }

    const updatedList = [...profile.education];
    const newEntry = {
      institution: eduForm.institution.trim(),
      degree: eduForm.degree.trim(),
      fieldOfStudy: eduForm.fieldOfStudy.trim(),
      startDate: eduForm.startDate || null,
      endDate: eduForm.endDate || null,
      grade: eduForm.grade.trim(),
      description: eduForm.description.trim(),
    };

    if (editingEduIndex !== null) {
      updatedList[editingEduIndex] = newEntry;
    } else {
      updatedList.push(newEntry);
    }

    setProfile((prev) => ({ ...prev, education: updatedList }));
    setShowEduModal(false);
  };

  const handleDeleteEduItem = (index) => {
    setProfile((prev) => ({
      ...prev,
      education: prev.education.filter((_, i) => i !== index),
    }));
  };

  if (loading) {
    return (
      <div className="iq-page-content text-center py-5">
        <div className="spinner-border text-primary mb-3" role="status" />
        <p className="text-muted small">Loading candidate profile...</p>
      </div>
    );
  }

  return (
    <div className="iq-page-content">
      {/* Header Profile Hero Banner */}
      <div className="iq-card p-4 mb-4">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div className="d-flex align-items-center gap-3">
            <div
              className="rounded-circle bg-primary-subtle text-primary fw-bold d-flex align-items-center justify-content-center shadow-sm"
              style={{ width: 64, height: 64, fontSize: "24px" }}
            >
              {profile.firstName?.[0]?.toUpperCase() || "C"}
              {profile.lastName?.[0]?.toUpperCase() || ""}
            </div>
            <div>
              <div className="d-flex align-items-center gap-2">
                <h1 className="h4 fw-bold mb-0 text-dark">
                  {profile.firstName} {profile.lastName}
                </h1>
                <span className="badge rounded-pill bg-primary-subtle text-primary border border-primary-subtle">
                  Candidate Profile
                </span>
              </div>
              <p className="text-muted small mb-0 mt-1">
                {profile.headline || "Job Seeker"} • {profile.location || "Remote Candidate"}
              </p>
            </div>
          </div>

          <div className="d-flex align-items-center gap-2">
            <button
              type="button"
              className="btn btn-primary btn-sm d-inline-flex align-items-center gap-2"
              onClick={handleSaveGeneralProfile}
              disabled={savingProfile}
            >
              {savingProfile ? (
                <>
                  <span className="spinner-border spinner-border-sm" role="status" />
                  <span>Saving Changes...</span>
                </>
              ) : (
                <>
                  <i className="bi bi-check2-circle" />
                  <span>Save All Changes</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      <div className="row g-4">
        {/* Left Column: Primary Resume Card & Quick Info */}
        <div className="col-12 col-lg-4">
          {/* Primary Resume Card */}
          <div className="iq-card p-4 mb-4">
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h2 className="h6 fw-bold mb-0 text-dark d-flex align-items-center gap-2">
                <i className="bi bi-file-earmark-person text-primary" />
                <span>Primary Resume / CV</span>
              </h2>
              {resumeInfo && (
                <span className="badge bg-success-subtle text-success border border-success-subtle">
                  Active
                </span>
              )}
            </div>

            <p className="text-muted small mb-3">
              Your default resume is automatically attached when you apply for open roles on Interviqo.
            </p>

            {resumeInfo ? (
              <div className="p-3 bg-light rounded border mb-3">
                <div className="d-flex align-items-start gap-2 mb-2">
                  <i className="bi bi-file-earmark-pdf fs-3 text-danger flex-shrink-0" />
                  <div className="overflow-hidden">
                    <div className="fw-semibold text-dark text-truncate" title={resumeInfo.originalName}>
                      {resumeInfo.originalName || "resume.pdf"}
                    </div>
                    <span className="text-muted small d-block">
                      {resumeInfo.size
                        ? `${(resumeInfo.size / (1024 * 1024)).toFixed(2)} MB`
                        : "Document file"}
                      {resumeInfo.uploadedAt &&
                        ` • ${new Date(resumeInfo.uploadedAt).toLocaleDateString()}`}
                    </span>
                  </div>
                </div>

                <div className="d-flex gap-2 mt-3">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-primary w-50 d-inline-flex align-items-center justify-content-center gap-1"
                    onClick={handleDownloadResume}
                    disabled={downloadingResume}
                  >
                    {downloadingResume ? (
                      <span className="spinner-border spinner-border-sm" role="status" />
                    ) : (
                      <i className="bi bi-download" />
                    )}
                    <span>Download</span>
                  </button>

                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary w-50 d-inline-flex align-items-center justify-content-center gap-1"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingResume}
                  >
                    {uploadingResume ? (
                      <span className="spinner-border spinner-border-sm" role="status" />
                    ) : (
                      <i className="bi bi-arrow-repeat" />
                    )}
                    <span>Replace</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-4 bg-light rounded border text-center mb-3">
                <i className="bi bi-cloud-arrow-up fs-2 text-muted mb-2 d-block" />
                <div className="fw-semibold text-dark mb-1">No Resume Uploaded</div>
                <p className="text-muted small mb-3">
                  Upload a PDF, DOC, or DOCX resume (max 5MB) to streamline your job applications.
                </p>
                <button
                  type="button"
                  className="btn btn-sm btn-primary d-inline-flex align-items-center gap-2"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingResume}
                >
                  {uploadingResume ? (
                    <>
                      <span className="spinner-border spinner-border-sm" role="status" />
                      <span>Uploading...</span>
                    </>
                  ) : (
                    <>
                      <i className="bi bi-upload" />
                      <span>Upload Resume</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Hidden file input */}
            <input
              type="file"
              ref={fileInputRef}
              className="d-none"
              accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={handleResumeFileSelect}
            />

            <div className="small text-muted d-flex align-items-center gap-2">
              <i className="bi bi-shield-check text-success" />
              <span>Updating your profile resume preserves previously submitted application records.</span>
            </div>
          </div>

          {/* Quick Account Security Info */}
          <div className="iq-card p-4">
            <h2 className="h6 fw-bold mb-3 text-dark d-flex align-items-center gap-2">
              <i className="bi bi-lock text-primary" />
              <span>Account Credentials</span>
            </h2>
            <div className="mb-3">
              <span className="small text-muted d-block">Registered Email Address</span>
              <div className="d-flex align-items-center gap-2 mt-1">
                <span className="fw-semibold text-dark">{profile.email}</span>
                <span className="badge bg-success-subtle text-success">Verified</span>
              </div>
            </div>
            <p className="text-muted small mb-0">
              Account role and authentication credentials are protected against unauthorized modification.
            </p>
          </div>
        </div>

        {/* Right Column: Profile Navigation & Detail Tabs */}
        <div className="col-12 col-lg-8">
          <div className="iq-card p-4">
            {/* Navigation Tabs */}
            <ul className="nav nav-pills gap-2 mb-4 border-bottom pb-3">
              <li className="nav-item">
                <button
                  type="button"
                  className={`btn btn-sm ${
                    activeTab === "general" ? "btn-dark fw-semibold" : "btn-outline-secondary"
                  }`}
                  onClick={() => setActiveTab("general")}
                >
                  <i className="bi bi-person me-2" />
                  General Information
                </button>
              </li>
              <li className="nav-item">
                <button
                  type="button"
                  className={`btn btn-sm ${
                    activeTab === "skills" ? "btn-dark fw-semibold" : "btn-outline-secondary"
                  }`}
                  onClick={() => setActiveTab("skills")}
                >
                  <i className="bi bi-code-slash me-2" />
                  Skills ({profile.skills.length})
                </button>
              </li>
              <li className="nav-item">
                <button
                  type="button"
                  className={`btn btn-sm ${
                    activeTab === "experience" ? "btn-dark fw-semibold" : "btn-outline-secondary"
                  }`}
                  onClick={() => setActiveTab("experience")}
                >
                  <i className="bi bi-briefcase me-2" />
                  Experience ({profile.experience.length})
                </button>
              </li>
              <li className="nav-item">
                <button
                  type="button"
                  className={`btn btn-sm ${
                    activeTab === "education" ? "btn-dark fw-semibold" : "btn-outline-secondary"
                  }`}
                  onClick={() => setActiveTab("education")}
                >
                  <i className="bi bi-mortarboard me-2" />
                  Education ({profile.education.length})
                </button>
              </li>
            </ul>

            {/* TAB 1: GENERAL INFORMATION */}
            {activeTab === "general" && (
              <form onSubmit={handleSaveGeneralProfile}>
                <div className="row g-3 mb-3">
                  <div className="col-12 col-md-6">
                    <label className="form-label small fw-semibold text-dark">
                      First Name <span className="text-danger">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={profile.firstName}
                      onChange={(e) =>
                        setProfile((p) => ({ ...p, firstName: e.target.value }))
                      }
                      required
                    />
                  </div>

                  <div className="col-12 col-md-6">
                    <label className="form-label small fw-semibold text-dark">
                      Last Name <span className="text-danger">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={profile.lastName}
                      onChange={(e) =>
                        setProfile((p) => ({ ...p, lastName: e.target.value }))
                      }
                      required
                    />
                  </div>

                  <div className="col-12 col-md-6">
                    <label className="form-label small fw-semibold text-dark">Phone Number</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="e.g., +1 555-0199"
                      value={profile.phone}
                      onChange={(e) =>
                        setProfile((p) => ({ ...p, phone: e.target.value }))
                      }
                    />
                  </div>

                  <div className="col-12 col-md-6">
                    <label className="form-label small fw-semibold text-dark">Location</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="e.g., San Francisco, CA or Remote"
                      value={profile.location}
                      onChange={(e) =>
                        setProfile((p) => ({ ...p, location: e.target.value }))
                      }
                    />
                  </div>

                  <div className="col-12">
                    <label className="form-label small fw-semibold text-dark">
                      Professional Headline
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="e.g., Senior Full-Stack Engineer | React & Node.js Specialist"
                      value={profile.headline}
                      onChange={(e) =>
                        setProfile((p) => ({ ...p, headline: e.target.value }))
                      }
                      maxLength={150}
                    />
                    <div className="text-end text-muted small mt-1">
                      {profile.headline.length} / 150 characters
                    </div>
                  </div>

                  <div className="col-12">
                    <label className="form-label small fw-semibold text-dark">
                      Professional Summary & Bio
                    </label>
                    <textarea
                      className="form-control form-control-sm"
                      rows="4"
                      placeholder="Highlight your key achievements, career milestones, and technical strengths..."
                      value={profile.summary}
                      onChange={(e) =>
                        setProfile((p) => ({ ...p, summary: e.target.value }))
                      }
                      maxLength={2000}
                    />
                    <div className="text-end text-muted small mt-1">
                      {profile.summary.length} / 2000 characters
                    </div>
                  </div>
                </div>

                <div className="d-flex justify-content-end">
                  <button
                    type="submit"
                    className="btn btn-sm btn-primary"
                    disabled={savingProfile}
                  >
                    {savingProfile ? "Saving..." : "Save Information"}
                  </button>
                </div>
              </form>
            )}

            {/* TAB 2: SKILLS */}
            {activeTab === "skills" && (
              <div>
                <h3 className="h6 fw-bold text-dark mb-1">Key Competencies & Technical Skills</h3>
                <p className="text-muted small mb-4">
                  Add technologies, frameworks, and domain expertise relevant to your target roles.
                </p>

                {/* Add Skill Form */}
                <form onSubmit={handleAddSkill} className="d-flex gap-2 mb-4">
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    placeholder="e.g., TypeScript, Docker, System Design..."
                    value={newSkill}
                    onChange={(e) => setNewSkill(e.target.value)}
                  />
                  <button type="submit" className="btn btn-sm btn-primary flex-shrink-0">
                    <i className="bi bi-plus-lg me-1" />
                    Add Skill
                  </button>
                </form>

                {/* Skills Badges Container */}
                <div className="p-3 bg-light rounded border mb-4">
                  {profile.skills.length === 0 ? (
                    <span className="text-muted small fst-italic">
                      No skills added yet. Type a skill name above and press "Add Skill".
                    </span>
                  ) : (
                    <div className="d-flex flex-wrap gap-2">
                      {profile.skills.map((skill) => (
                        <span
                          key={skill}
                          className="badge bg-white text-dark border px-3 py-2 rounded-pill d-inline-flex align-items-center gap-2 shadow-sm"
                        >
                          <span className="fw-semibold">{skill}</span>
                          <button
                            type="button"
                            className="btn-close"
                            style={{ fontSize: "0.6rem" }}
                            onClick={() => handleRemoveSkill(skill)}
                            title={`Remove ${skill}`}
                          />
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="d-flex justify-content-end">
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={handleSaveGeneralProfile}
                    disabled={savingProfile}
                  >
                    {savingProfile ? "Saving..." : "Save Skills"}
                  </button>
                </div>
              </div>
            )}

            {/* TAB 3: WORK EXPERIENCE */}
            {activeTab === "experience" && (
              <div>
                <div className="d-flex align-items-center justify-content-between mb-3">
                  <div>
                    <h3 className="h6 fw-bold text-dark mb-0">Employment & Work History</h3>
                    <span className="text-muted small">Showcase your career trajectory and accomplishments.</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary d-inline-flex align-items-center gap-1"
                    onClick={handleOpenAddExp}
                  >
                    <i className="bi bi-plus-lg" />
                    <span>Add Position</span>
                  </button>
                </div>

                {profile.experience.length === 0 ? (
                  <div className="p-4 bg-light rounded border text-center my-3">
                    <i className="bi bi-briefcase fs-3 text-muted mb-2 d-block" />
                    <div className="fw-semibold text-dark mb-1">No Work History Listed</div>
                    <p className="text-muted small mb-3">
                      Add positions to highlight your experience to prospective recruiters.
                    </p>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-primary"
                      onClick={handleOpenAddExp}
                    >
                      + Add Position
                    </button>
                  </div>
                ) : (
                  <div className="d-flex flex-column gap-3 mb-4">
                    {profile.experience.map((exp, index) => (
                      <div key={index} className="p-3 bg-light rounded border position-relative">
                        <div className="d-flex justify-content-between align-items-start gap-2">
                          <div>
                            <h4 className="h6 fw-bold text-dark mb-1">{exp.title}</h4>
                            <div className="text-primary fw-semibold small mb-1">
                              {exp.company} {exp.location && `• ${exp.location}`}
                            </div>
                            <span className="text-muted small d-block mb-2">
                              {exp.startDate ? new Date(exp.startDate).toLocaleDateString(undefined, { year: "numeric", month: "short" }) : "Start"} —{" "}
                              {exp.current ? (
                                <span className="badge bg-success-subtle text-success">Present</span>
                              ) : exp.endDate ? (
                                new Date(exp.endDate).toLocaleDateString(undefined, { year: "numeric", month: "short" })
                              ) : (
                                "End"
                              )}
                            </span>
                            {exp.description && (
                              <p className="text-muted small mb-0" style={{ whiteSpace: "pre-line" }}>
                                {exp.description}
                              </p>
                            )}
                          </div>

                          <div className="d-flex gap-1">
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-secondary p-1"
                              title="Edit position"
                              onClick={() => handleOpenEditExp(index)}
                            >
                              <i className="bi bi-pencil" />
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger p-1"
                              title="Remove position"
                              onClick={() => handleDeleteExpItem(index)}
                            >
                              <i className="bi bi-trash" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="d-flex justify-content-end">
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={handleSaveGeneralProfile}
                    disabled={savingProfile}
                  >
                    {savingProfile ? "Saving..." : "Save Experience"}
                  </button>
                </div>
              </div>
            )}

            {/* TAB 4: EDUCATION */}
            {activeTab === "education" && (
              <div>
                <div className="d-flex align-items-center justify-content-between mb-3">
                  <div>
                    <h3 className="h6 fw-bold text-dark mb-0">Degrees & Qualifications</h3>
                    <span className="text-muted small">Academic background, degrees, and certificates.</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary d-inline-flex align-items-center gap-1"
                    onClick={handleOpenAddEdu}
                  >
                    <i className="bi bi-plus-lg" />
                    <span>Add Education</span>
                  </button>
                </div>

                {profile.education.length === 0 ? (
                  <div className="p-4 bg-light rounded border text-center my-3">
                    <i className="bi bi-mortarboard fs-3 text-muted mb-2 d-block" />
                    <div className="fw-semibold text-dark mb-1">No Education Records</div>
                    <p className="text-muted small mb-3">
                      Add degrees and certifications to strengthen your profile.
                    </p>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-primary"
                      onClick={handleOpenAddEdu}
                    >
                      + Add Education
                    </button>
                  </div>
                ) : (
                  <div className="d-flex flex-column gap-3 mb-4">
                    {profile.education.map((edu, index) => (
                      <div key={index} className="p-3 bg-light rounded border position-relative">
                        <div className="d-flex justify-content-between align-items-start gap-2">
                          <div>
                            <h4 className="h6 fw-bold text-dark mb-1">{edu.institution}</h4>
                            <div className="text-primary fw-semibold small mb-1">
                              {edu.degree} {edu.fieldOfStudy && `in ${edu.fieldOfStudy}`}
                            </div>
                            <span className="text-muted small d-block mb-1">
                              {edu.startDate ? new Date(edu.startDate).getFullYear() : "—"} -{" "}
                              {edu.endDate ? new Date(edu.endDate).getFullYear() : "Present"}
                              {edu.grade && ` • Grade: ${edu.grade}`}
                            </span>
                            {edu.description && (
                              <p className="text-muted small mb-0">{edu.description}</p>
                            )}
                          </div>

                          <div className="d-flex gap-1">
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-secondary p-1"
                              title="Edit education"
                              onClick={() => handleOpenEditEdu(index)}
                            >
                              <i className="bi bi-pencil" />
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger p-1"
                              title="Remove education"
                              onClick={() => handleDeleteEduItem(index)}
                            >
                              <i className="bi bi-trash" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="d-flex justify-content-end">
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={handleSaveGeneralProfile}
                    disabled={savingProfile}
                  >
                    {savingProfile ? "Saving..." : "Save Education"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* EXPERIENCE MODAL */}
      {/* ========================================================= */}
      {showExpModal && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header border-bottom">
                <h5 className="modal-title fw-bold text-dark">
                  {editingExpIndex !== null ? "Edit Position" : "Add Work Experience"}
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowExpModal(false)}
                />
              </div>

              <form onSubmit={handleSaveExpItem}>
                <div className="modal-body p-4">
                  <div className="mb-3">
                    <label className="form-label small fw-semibold text-dark">
                      Job Title <span className="text-danger">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="e.g., Senior Software Engineer"
                      value={expForm.title}
                      onChange={(e) => setExpForm((f) => ({ ...f, title: e.target.value }))}
                      required
                    />
                  </div>

                  <div className="mb-3">
                    <label className="form-label small fw-semibold text-dark">
                      Company Name <span className="text-danger">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="e.g., Acme Corp"
                      value={expForm.company}
                      onChange={(e) => setExpForm((f) => ({ ...f, company: e.target.value }))}
                      required
                    />
                  </div>

                  <div className="mb-3">
                    <label className="form-label small fw-semibold text-dark">Location</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="e.g., New York, NY or Remote"
                      value={expForm.location}
                      onChange={(e) => setExpForm((f) => ({ ...f, location: e.target.value }))}
                    />
                  </div>

                  <div className="row g-2 mb-3">
                    <div className="col-6">
                      <label className="form-label small fw-semibold text-dark">Start Date</label>
                      <input
                        type="date"
                        className="form-control form-control-sm"
                        value={expForm.startDate}
                        onChange={(e) => setExpForm((f) => ({ ...f, startDate: e.target.value }))}
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold text-dark">End Date</label>
                      <input
                        type="date"
                        className="form-control form-control-sm"
                        value={expForm.endDate}
                        onChange={(e) => setExpForm((f) => ({ ...f, endDate: e.target.value }))}
                        disabled={expForm.current}
                      />
                    </div>
                  </div>

                  <div className="form-check mb-3">
                    <input
                      className="form-check-input"
                      type="checkbox"
                      id="currentRoleCheck"
                      checked={expForm.current}
                      onChange={(e) =>
                        setExpForm((f) => ({
                          ...f,
                          current: e.target.checked,
                          endDate: e.target.checked ? "" : f.endDate,
                        }))
                      }
                    />
                    <label className="form-check-label small text-dark" htmlFor="currentRoleCheck">
                      I currently work in this role
                    </label>
                  </div>

                  <div className="mb-0">
                    <label className="form-label small fw-semibold text-dark">Description</label>
                    <textarea
                      className="form-control form-control-sm"
                      rows="3"
                      placeholder="Describe your core responsibilities and accomplishments..."
                      value={expForm.description}
                      onChange={(e) => setExpForm((f) => ({ ...f, description: e.target.value }))}
                      maxLength={2000}
                    />
                  </div>
                </div>

                <div className="modal-footer border-top">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() => setShowExpModal(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-sm btn-primary">
                    Save Position
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* EDUCATION MODAL */}
      {/* ========================================================= */}
      {showEduModal && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header border-bottom">
                <h5 className="modal-title fw-bold text-dark">
                  {editingEduIndex !== null ? "Edit Education" : "Add Education"}
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowEduModal(false)}
                />
              </div>

              <form onSubmit={handleSaveEduItem}>
                <div className="modal-body p-4">
                  <div className="mb-3">
                    <label className="form-label small fw-semibold text-dark">
                      Institution / University <span className="text-danger">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="e.g., Stanford University"
                      value={eduForm.institution}
                      onChange={(e) => setEduForm((f) => ({ ...f, institution: e.target.value }))}
                      required
                    />
                  </div>

                  <div className="row g-2 mb-3">
                    <div className="col-6">
                      <label className="form-label small fw-semibold text-dark">Degree</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="e.g., Bachelor of Science"
                        value={eduForm.degree}
                        onChange={(e) => setEduForm((f) => ({ ...f, degree: e.target.value }))}
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold text-dark">Field of Study</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="e.g., Computer Science"
                        value={eduForm.fieldOfStudy}
                        onChange={(e) => setEduForm((f) => ({ ...f, fieldOfStudy: e.target.value }))}
                      />
                    </div>
                  </div>

                  <div className="row g-2 mb-3">
                    <div className="col-6">
                      <label className="form-label small fw-semibold text-dark">Start Date</label>
                      <input
                        type="date"
                        className="form-control form-control-sm"
                        value={eduForm.startDate}
                        onChange={(e) => setEduForm((f) => ({ ...f, startDate: e.target.value }))}
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold text-dark">End Date</label>
                      <input
                        type="date"
                        className="form-control form-control-sm"
                        value={eduForm.endDate}
                        onChange={(e) => setEduForm((f) => ({ ...f, endDate: e.target.value }))}
                      />
                    </div>
                  </div>

                  <div className="mb-3">
                    <label className="form-label small fw-semibold text-dark">Grade / GPA</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="e.g., 3.8 / 4.0 or First Class Honors"
                      value={eduForm.grade}
                      onChange={(e) => setEduForm((f) => ({ ...f, grade: e.target.value }))}
                    />
                  </div>

                  <div className="mb-0">
                    <label className="form-label small fw-semibold text-dark">Description</label>
                    <textarea
                      className="form-control form-control-sm"
                      rows="2"
                      placeholder="Activities, societies, key coursework..."
                      value={eduForm.description}
                      onChange={(e) => setEduForm((f) => ({ ...f, description: e.target.value }))}
                      maxLength={1000}
                    />
                  </div>
                </div>

                <div className="modal-footer border-top">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() => setShowEduModal(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-sm btn-primary">
                    Save Education
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
