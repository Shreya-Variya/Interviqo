import { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import usePageTitle from "../../hooks/usePageTitle";
import { useToast } from "../../hooks/useToast";
import { useAuth } from "../../hooks/useAuth";
import {
  getCandidateJobs,
  getCandidateJobById,
  applyToJob,
} from "../../services/candidateJobService";
import { getJobCategories } from "../../services/categoryService";

const EMPLOYMENT_TYPES = [
  { value: "ALL", label: "All Employment Types" },
  { value: "FULL_TIME", label: "Full Time" },
  { value: "PART_TIME", label: "Part Time" },
  { value: "CONTRACT", label: "Contract" },
  { value: "INTERNSHIP", label: "Internship" },
];

const WORKPLACE_TYPES = [
  { value: "ALL", label: "All Workplace Types" },
  { value: "ONSITE", label: "Onsite" },
  { value: "REMOTE", label: "Remote" },
  { value: "HYBRID", label: "Hybrid" },
];

const COMMON_DEPARTMENTS = [
  "ALL",
  "Engineering",
  "Product",
  "Design",
  "Marketing",
  "Sales",
  "Human Resources",
  "Finance",
  "Operations",
  "Quality Assurance",
  "Data & Analytics",
  "Information Technology",
  "Legal",
  "Customer Support",
];

export default function CandidateJobs() {
  usePageTitle("Explore Careers & Open Roles");
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Search & Filter State
  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [categoryId, setCategoryId] = useState(searchParams.get("categoryId") || "ALL");
  const [department, setDepartment] = useState(searchParams.get("department") || "ALL");
  const [employmentType, setEmploymentType] = useState(searchParams.get("employmentType") || "ALL");
  const [workplaceType, setWorkplaceType] = useState(searchParams.get("workplaceType") || "ALL");
  const [location, setLocation] = useState(searchParams.get("location") || "");
  const [experienceMin, setExperienceMin] = useState(searchParams.get("experienceMin") || "");
  const [sortBy, setSortBy] = useState(searchParams.get("sortBy") || "publishedAt");
  const [sortOrder, setSortOrder] = useState(searchParams.get("sortOrder") || "desc");
  const [page, setPage] = useState(parseInt(searchParams.get("page"), 10) || 1);

  // Data State
  const [jobs, setJobs] = useState([]);
  const [categories, setCategories] = useState([]);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 9,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  });
  const [loading, setLoading] = useState(true);

  // Modal State
  const [selectedJob, setSelectedJob] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false);

  // Apply Modal State
  const [applyJobTarget, setApplyJobTarget] = useState(null);
  const [showApplyModal, setShowApplyModal] = useState(false);
  const [resumeFile, setResumeFile] = useState(null);
  const [coverLetter, setCoverLetter] = useState("");
  const [applySubmitting, setApplySubmitting] = useState(false);
  const [applyError, setApplyError] = useState("");
  const [applySuccessModal, setApplySuccessModal] = useState(null);

  // Fetch Categories for Filter Dropdown
  useEffect(() => {
    let isMounted = true;
    getJobCategories({ isActive: true, limit: 100 })
      .then((res) => {
        if (isMounted && res.success) {
          setCategories(res.data?.categories || res.data || []);
        }
      })
      .catch((err) => {
        console.error("Failed to load job categories:", err);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  // Fetch Jobs function
  const fetchJobs = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        page,
        limit: 9,
        sortBy,
        sortOrder,
      };

      if (search.trim()) params.search = search.trim();
      if (categoryId && categoryId !== "ALL") params.categoryId = categoryId;
      if (department && department !== "ALL") params.department = department;
      if (employmentType && employmentType !== "ALL") params.employmentType = employmentType;
      if (workplaceType && workplaceType !== "ALL") params.workplaceType = workplaceType;
      if (location.trim()) params.location = location.trim();
      if (experienceMin !== "") params.experienceMin = experienceMin;

      const res = await getCandidateJobs(params);
      if (res.success) {
        setJobs(res.data.jobs || []);
        setPagination(
          res.data.pagination || {
            total: 0,
            page: 1,
            limit: 9,
            totalPages: 1,
            hasNextPage: false,
            hasPrevPage: false,
          }
        );
      }
    } catch (err) {
      console.error("Error loading candidate jobs:", err);
      showToast(err.response?.data?.message || "Failed to load open positions", "error");
    } finally {
      setLoading(false);
    }
  }, [search, categoryId, department, employmentType, workplaceType, location, experienceMin, sortBy, sortOrder, page, showToast]);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  // Sync state to search params
  useEffect(() => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (categoryId !== "ALL") params.set("categoryId", categoryId);
    if (department !== "ALL") params.set("department", department);
    if (employmentType !== "ALL") params.set("employmentType", employmentType);
    if (workplaceType !== "ALL") params.set("workplaceType", workplaceType);
    if (location) params.set("location", location);
    if (experienceMin) params.set("experienceMin", experienceMin);
    if (sortBy !== "publishedAt") params.set("sortBy", sortBy);
    if (sortOrder !== "desc") params.set("sortOrder", sortOrder);
    if (page > 1) params.set("page", page.toString());

    setSearchParams(params, { replace: true });
  }, [search, categoryId, department, employmentType, workplaceType, location, experienceMin, sortBy, sortOrder, page, setSearchParams]);

  // Handle View Job Details
  const handleViewDetails = async (jobId) => {
    setDetailsLoading(true);
    setShowDetailsModal(true);
    try {
      const res = await getCandidateJobById(jobId);
      if (res.success) {
        setSelectedJob(res.data);
      }
    } catch (err) {
      console.error("Failed to load job details:", err);
      showToast(err.response?.data?.message || "Failed to fetch job details", "error");
      setShowDetailsModal(false);
    } finally {
      setDetailsLoading(false);
    }
  };

  // Trigger Apply Flow
  const handleInitiateApply = (job) => {
    // Check if user is logged in
    if (!user) {
      navigate(`/login?redirect=${encodeURIComponent(`/candidate/jobs?selected=${job._id}`)}`);
      return;
    }

    // Role check
    if (user.role !== "CANDIDATE") {
      showToast("Only Candidate accounts can submit job applications. Please sign in as a Candidate.", "warning");
      return;
    }

    // Check if already applied
    if (job.hasApplied) {
      showToast("You have already applied for this position.", "info");
      return;
    }

    setApplyJobTarget(job);
    setResumeFile(null);
    setCoverLetter("");
    setApplyError("");
    setShowApplyModal(true);
  };

  // Handle Resume File Selection
  const handleResumeChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Check format
    const validExtensions = [".pdf", ".doc", ".docx"];
    const fileExt = file.name.substring(file.name.lastIndexOf(".")).toLowerCase();
    if (!validExtensions.includes(fileExt)) {
      setApplyError("Invalid resume format. Only PDF, DOC, and DOCX files are accepted.");
      return;
    }

    // Check size: max 5MB
    if (file.size > 5 * 1024 * 1024) {
      setApplyError("File size exceeds 5MB limit. Please upload a smaller file.");
      return;
    }

    setApplyError("");
    setResumeFile(file);
  };

  // Submit Application
  const handleSubmitApplication = async (e) => {
    e.preventDefault();
    if (!applyJobTarget) return;

    if (!resumeFile) {
      setApplyError("Please select a resume file (PDF, DOC, or DOCX).");
      return;
    }

    if (coverLetter.length > 5000) {
      setApplyError("Cover letter must be under 5000 characters.");
      return;
    }

    setApplySubmitting(true);
    setApplyError("");

    try {
      const formData = new FormData();
      formData.append("resume", resumeFile);
      if (coverLetter.trim()) {
        formData.append("coverLetter", coverLetter.trim());
      }

      const res = await applyToJob(applyJobTarget._id, formData);
      if (res.success) {
        setShowApplyModal(false);
        setApplySuccessModal({
          job: applyJobTarget,
          application: res.data,
        });

        // Update local state to reflect that candidate applied
        setJobs((prevJobs) =>
          prevJobs.map((j) =>
            j._id === applyJobTarget._id
              ? { ...j, hasApplied: true, myApplication: { applicationStatus: "APPLIED" } }
              : j
          )
        );

        if (selectedJob && selectedJob._id === applyJobTarget._id) {
          setSelectedJob((prev) => ({
            ...prev,
            hasApplied: true,
            myApplication: { applicationStatus: "APPLIED" },
          }));
        }

        showToast("Job application submitted successfully!", "success");
      }
    } catch (err) {
      console.error("Application error:", err);
      const msg = err.response?.data?.message || "Failed to submit job application";
      setApplyError(msg);
      showToast(msg, "error");
    } finally {
      setApplySubmitting(false);
    }
  };

  const handleResetFilters = () => {
    setSearch("");
    setCategoryId("ALL");
    setDepartment("ALL");
    setEmploymentType("ALL");
    setWorkplaceType("ALL");
    setLocation("");
    setExperienceMin("");
    setSortBy("publishedAt");
    setSortOrder("desc");
    setPage(1);
  };

  // Format Salary
  const formatSalary = (min, max, currency = "INR") => {
    if (!min && !max) return null;
    const currSymbol = "₹";
    if (min && max) {
      return `${currSymbol}${Number(min).toLocaleString("en-IN")} - ${currSymbol}${Number(max).toLocaleString("en-IN")}`;
    }
    if (min) return `From ${currSymbol}${Number(min).toLocaleString("en-IN")}`;
    return `Up to ${currSymbol}${Number(max).toLocaleString("en-IN")}`;
  };

  return (
    <div className="iq-page-content">
      {/* Header Banner */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div>
          <h1 className="h4 fw-bold mb-1 text-dark">Find Your Next Opportunity</h1>
          <p className="text-muted small mb-0">
            Browse verified openings, apply directly with your resume, and track interviews in real time.
          </p>
        </div>

        {user?.role === "CANDIDATE" && (
          <Link
            to="/candidate/applications"
            className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-2 text-decoration-none"
          >
            <i className="bi bi-folder-check" />
            <span>My Applications</span>
          </Link>
        )}
      </div>

      {/* Filter and Search Card */}
      <div className="iq-card p-3 p-md-4 mb-4">
        {/* Main Search Row */}
        <div className="row g-2 mb-3">
          <div className="col-12 col-md-5">
            <div className="input-group input-group-sm">
              <span className="input-group-text bg-white border-end-0 text-muted">
                <i className="bi bi-search" />
              </span>
              <input
                type="text"
                className="form-control border-start-0 ps-0"
                placeholder="Search by job title, skills, or keywords..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
              {search && (
                <button
                  type="button"
                  className="btn btn-outline-secondary border-start-0"
                  onClick={() => setSearch("")}
                >
                  <i className="bi bi-x" />
                </button>
              )}
            </div>
          </div>

          <div className="col-12 col-md-4">
            <div className="input-group input-group-sm">
              <span className="input-group-text bg-white border-end-0 text-muted">
                <i className="bi bi-geo-alt" />
              </span>
              <input
                type="text"
                className="form-control border-start-0 ps-0"
                placeholder="City, state, or remote..."
                value={location}
                onChange={(e) => {
                  setLocation(e.target.value);
                  setPage(1);
                }}
              />
              {location && (
                <button
                  type="button"
                  className="btn btn-outline-secondary border-start-0"
                  onClick={() => setLocation("")}
                >
                  <i className="bi bi-x" />
                </button>
              )}
            </div>
          </div>

          <div className="col-12 col-md-3">
            <select
              className="form-select form-select-sm"
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">All Categories</option>
              {categories.map((cat) => (
                <option key={cat._id} value={cat._id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Secondary Filter Row */}
        <div className="row g-2 align-items-center">
          <div className="col-6 col-md-3">
            <select
              className="form-select form-select-sm"
              value={workplaceType}
              onChange={(e) => {
                setWorkplaceType(e.target.value);
                setPage(1);
              }}
            >
              {WORKPLACE_TYPES.map((w) => (
                <option key={w.value} value={w.value}>
                  {w.label}
                </option>
              ))}
            </select>
          </div>

          <div className="col-6 col-md-3">
            <select
              className="form-select form-select-sm"
              value={employmentType}
              onChange={(e) => {
                setEmploymentType(e.target.value);
                setPage(1);
              }}
            >
              {EMPLOYMENT_TYPES.map((eType) => (
                <option key={eType.value} value={eType.value}>
                  {eType.label}
                </option>
              ))}
            </select>
          </div>

          <div className="col-6 col-md-2">
            <select
              className="form-select form-select-sm"
              value={department}
              onChange={(e) => {
                setDepartment(e.target.value);
                setPage(1);
              }}
            >
              {COMMON_DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept === "ALL" ? "All Departments" : dept}
                </option>
              ))}
            </select>
          </div>

          <div className="col-6 col-md-2">
            <select
              className="form-select form-select-sm"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
            >
              <option value="publishedAt">Most Recent</option>
              <option value="title">Job Title</option>
              <option value="experienceMin">Experience</option>
              <option value="salaryMin">Salary</option>
            </select>
          </div>

          <div className="col-12 col-md-2 text-md-end">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary w-100"
              onClick={handleResetFilters}
            >
              <i className="bi bi-arrow-counterclockwise me-1" />
              Reset Filters
            </button>
          </div>
        </div>

        {/* Results Counter */}
        <div className="d-flex align-items-center justify-content-between mt-3 pt-2 border-top small text-muted">
          <span>
            Showing <strong className="text-dark">{jobs.length}</strong> of{" "}
            <strong className="text-dark">{pagination.total}</strong> active openings
          </span>
          {loading && (
            <span className="spinner-border spinner-border-sm text-primary" role="status" />
          )}
        </div>
      </div>

      {/* Jobs Grid */}
      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary mb-3" role="status" />
          <p className="text-muted small">Loading available career opportunities...</p>
        </div>
      ) : jobs.length === 0 ? (
        <div className="iq-card p-5 text-center">
          <div className="iq-icon-pill iq-icon-pill-primary mx-auto mb-3" style={{ width: 56, height: 56 }}>
            <i className="bi bi-briefcase fs-3" />
          </div>
          <h2 className="h5 fw-bold text-dark mb-1">No Jobs Match Your Criteria</h2>
          <p className="text-muted small mb-3">
            Try adjusting your search terms, removing filters, or browsing other departments.
          </p>
          <div>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={handleResetFilters}
            >
              Clear All Filters
            </button>
          </div>
        </div>
      ) : (
        <div className="row g-3 mb-4">
          {jobs.map((job) => {
            const salaryText = formatSalary(job.salaryMin, job.salaryMax, job.salaryCurrency);
            return (
              <div key={job._id} className="col-12 col-md-6 col-lg-4">
                <div className="iq-card p-3 p-md-4 h-100 d-flex flex-column justify-content-between position-relative shadow-sm hover-shadow transition">
                  {/* Top: Company & Badges */}
                  <div>
                    <div className="d-flex align-items-start justify-content-between gap-2 mb-2">
                      <div className="d-flex align-items-center gap-2">
                        <div
                          className="rounded bg-primary-subtle text-primary fw-bold d-flex align-items-center justify-content-center"
                          style={{ width: 42, height: 42, fontSize: "16px" }}
                        >
                          {job.companyId?.name?.[0]?.toUpperCase() || "C"}
                        </div>
                        <div>
                          <div className="fw-semibold text-dark text-truncate" style={{ maxWidth: 160 }}>
                            {job.companyId?.name || "Verified Company"}
                          </div>
                          <span className="text-muted small d-block" style={{ fontSize: "11px" }}>
                            {job.department || "General"}
                          </span>
                        </div>
                      </div>

                      {/* Applied Status Badge */}
                      {job.hasApplied && (
                        <span className="badge rounded-pill bg-success-subtle text-success border border-success-subtle px-2 py-1">
                          <i className="bi bi-check2-circle me-1" />
                          Applied
                        </span>
                      )}
                    </div>

                    {/* Job Title */}
                    <h2 className="h6 fw-bold text-dark mb-2 text-truncate" title={job.title}>
                      {job.title}
                    </h2>

                    {/* Meta Pills */}
                    <div className="d-flex flex-wrap gap-1 mb-3">
                      <span className="badge bg-light text-dark border small fw-normal">
                        <i className="bi bi-geo-alt me-1 text-muted" />
                        {job.location || "Remote"}
                      </span>
                      <span className="badge bg-light text-dark border small fw-normal">
                        {job.workplaceType}
                      </span>
                      <span className="badge bg-light text-dark border small fw-normal">
                        {job.employmentType?.replace("_", " ")}
                      </span>
                    </div>

                    {/* Salary */}
                    {salaryText && (
                      <div className="small fw-semibold text-success mb-2">
                        <i className="bi bi-cash me-1" />
                        {salaryText}
                      </div>
                    )}

                    {/* Description snippet */}
                    <p
                      className="text-muted small mb-3 line-clamp-2"
                      style={{
                        display: "-webkit-box",
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: "vertical",
                        overflow: "hidden",
                        minHeight: 38,
                      }}
                    >
                      {job.description || "No description provided."}
                    </p>

                    {/* Required Skills tags */}
                    {job.requiredSkills && job.requiredSkills.length > 0 && (
                      <div className="d-flex flex-wrap gap-1 mb-3">
                        {job.requiredSkills.slice(0, 3).map((skill, idx) => (
                          <span
                            key={idx}
                            className="badge rounded-pill bg-primary-subtle text-primary border border-primary-subtle small fw-normal"
                            style={{ fontSize: "11px" }}
                          >
                            {skill}
                          </span>
                        ))}
                        {job.requiredSkills.length > 3 && (
                          <span className="badge rounded-pill bg-light text-muted border small fw-normal">
                            +{job.requiredSkills.length - 3}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Actions Bottom Bar */}
                  <div className="pt-3 border-top d-flex align-items-center justify-content-between gap-2 mt-auto">
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary flex-grow-1"
                      onClick={() => handleViewDetails(job._id)}
                    >
                      View Details
                    </button>

                    {job.hasApplied ? (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-success flex-grow-1 d-inline-flex align-items-center justify-content-center gap-1"
                        disabled
                      >
                        <i className="bi bi-check2" />
                        Applied
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary flex-grow-1 d-inline-flex align-items-center justify-content-center gap-1"
                        onClick={() => handleInitiateApply(job)}
                      >
                        Apply Now
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination Controls */}
      {pagination.totalPages > 1 && (
        <div className="d-flex align-items-center justify-content-between p-3 iq-card">
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            disabled={!pagination.hasPrevPage}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            <i className="bi bi-chevron-left me-1" />
            Previous
          </button>

          <span className="small text-muted">
            Page <strong className="text-dark">{pagination.page}</strong> of{" "}
            <strong className="text-dark">{pagination.totalPages}</strong>
          </span>

          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            disabled={!pagination.hasNextPage}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
            <i className="bi bi-chevron-right ms-1" />
          </button>
        </div>
      )}

      {/* ========================================================= */}
      {/* JOB DETAILS MODAL */}
      {/* ========================================================= */}
      {showDetailsModal && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
        >
          <div className="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable">
            <div className="modal-content border-0 shadow">
              <div className="modal-header border-bottom">
                <div>
                  <h2 className="modal-title h5 fw-bold text-dark mb-1">
                    {detailsLoading ? "Loading details..." : selectedJob?.title}
                  </h2>
                  {selectedJob && (
                    <div className="text-muted small">
                      {selectedJob.companyId?.name} • {selectedJob.location} • {selectedJob.department}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowDetailsModal(false)}
                />
              </div>

              <div className="modal-body p-4">
                {detailsLoading || !selectedJob ? (
                  <div className="text-center py-5">
                    <div className="spinner-border text-primary" role="status" />
                  </div>
                ) : (
                  <div>
                    {/* Meta Overview */}
                    <div className="row g-2 mb-4 p-3 bg-light rounded border">
                      <div className="col-6 col-md-3">
                        <span className="small text-muted d-block">Workplace</span>
                        <strong className="text-dark">{selectedJob.workplaceType}</strong>
                      </div>
                      <div className="col-6 col-md-3">
                        <span className="small text-muted d-block">Employment</span>
                        <strong className="text-dark">{selectedJob.employmentType?.replace("_", " ")}</strong>
                      </div>
                      <div className="col-6 col-md-3">
                        <span className="small text-muted d-block">Experience</span>
                        <strong className="text-dark">
                          {selectedJob.experienceMin || 0} - {selectedJob.experienceMax || 0} yrs
                        </strong>
                      </div>
                      <div className="col-6 col-md-3">
                        <span className="small text-muted d-block">Compensation</span>
                        <strong className="text-success">
                          {formatSalary(selectedJob.salaryMin, selectedJob.salaryMax, selectedJob.salaryCurrency) || "Negotiable"}
                        </strong>
                      </div>
                    </div>

                    {/* Description */}
                    <div className="mb-4">
                      <h3 className="h6 fw-bold text-dark mb-2">Role Overview</h3>
                      <p className="text-muted small" style={{ whiteSpace: "pre-line", lineHeight: 1.6 }}>
                        {selectedJob.description}
                      </p>
                    </div>

                    {/* Responsibilities */}
                    {selectedJob.responsibilities && (
                      <div className="mb-4">
                        <h3 className="h6 fw-bold text-dark mb-2">Key Responsibilities</h3>
                        <p className="text-muted small" style={{ whiteSpace: "pre-line", lineHeight: 1.6 }}>
                          {selectedJob.responsibilities}
                        </p>
                      </div>
                    )}

                    {/* Requirements */}
                    {selectedJob.requirements && (
                      <div className="mb-4">
                        <h3 className="h6 fw-bold text-dark mb-2">Candidate Requirements</h3>
                        <p className="text-muted small" style={{ whiteSpace: "pre-line", lineHeight: 1.6 }}>
                          {selectedJob.requirements}
                        </p>
                      </div>
                    )}

                    {/* Skills */}
                    <div className="mb-4">
                      <h3 className="h6 fw-bold text-dark mb-2">Required Skills</h3>
                      <div className="d-flex flex-wrap gap-1 mb-3">
                        {selectedJob.requiredSkills?.map((s, idx) => (
                          <span
                            key={idx}
                            className="badge rounded-pill bg-primary-subtle text-primary border border-primary-subtle px-2 py-1"
                          >
                            {s}
                          </span>
                        ))}
                      </div>

                      {selectedJob.preferredSkills?.length > 0 && (
                        <>
                          <h3 className="h6 fw-bold text-dark mb-2">Preferred Skills</h3>
                          <div className="d-flex flex-wrap gap-1">
                            {selectedJob.preferredSkills.map((s, idx) => (
                              <span
                                key={idx}
                                className="badge rounded-pill bg-secondary-subtle text-secondary border border-secondary-subtle px-2 py-1"
                              >
                                {s}
                              </span>
                            ))}
                          </div>
                        </>
                      )}
                    </div>

                    {/* Company Information */}
                    {selectedJob.companyId && (
                      <div className="p-3 bg-light rounded border">
                        <h3 className="h6 fw-bold text-dark mb-1">About {selectedJob.companyId.name}</h3>
                        <p className="text-muted small mb-1">
                          Industry: {selectedJob.companyId.industry || "Technology"} • Location: {selectedJob.companyId.location || "Global"}
                        </p>
                        {selectedJob.companyId.description && (
                          <p className="text-muted small mb-0">{selectedJob.companyId.description}</p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="modal-footer border-top d-flex align-items-center justify-content-between">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  onClick={() => setShowDetailsModal(false)}
                >
                  Close
                </button>

                {selectedJob && (
                  selectedJob.hasApplied ? (
                    <button type="button" className="btn btn-sm btn-success" disabled>
                      <i className="bi bi-check2-circle me-1" />
                      Application Submitted
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => {
                        setShowDetailsModal(false);
                        handleInitiateApply(selectedJob);
                      }}
                    >
                      Apply for this Position
                    </button>
                  )
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* APPLY MODAL */}
      {/* ========================================================= */}
      {showApplyModal && applyJobTarget && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header border-bottom">
                <div>
                  <h2 className="modal-title h5 fw-bold text-dark mb-0">Apply for Position</h2>
                  <span className="text-muted small">
                    {applyJobTarget.title} • {applyJobTarget.companyId?.name}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowApplyModal(false)}
                  disabled={applySubmitting}
                />
              </div>

              <form onSubmit={handleSubmitApplication}>
                <div className="modal-body p-4">
                  {/* Candidate Identity verification card */}
                  <div className="p-3 bg-light rounded border mb-3">
                    <span className="small text-muted d-block">Submitting As Candidate:</span>
                    <strong className="text-dark">
                      {user?.firstName} {user?.lastName}
                    </strong>
                    <div className="small text-muted">{user?.email}</div>
                  </div>

                  {/* Error Alert */}
                  {applyError && (
                    <div className="alert alert-danger py-2 px-3 small d-flex align-items-center gap-2 mb-3">
                      <i className="bi bi-exclamation-triangle-fill" />
                      <span>{applyError}</span>
                    </div>
                  )}

                  {/* Resume Upload File Input */}
                  <div className="mb-3">
                    <label className="form-label small fw-semibold text-dark mb-1">
                      Resume / Curriculum Vitae <span className="text-danger">*</span>
                    </label>
                    <div className="border border-dashed rounded p-3 text-center bg-white">
                      <input
                        type="file"
                        id="resumeUploadInput"
                        className="d-none"
                        accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                        onChange={handleResumeChange}
                        disabled={applySubmitting}
                      />
                      <label
                        htmlFor="resumeUploadInput"
                        className="cursor-pointer mb-0 d-block"
                        style={{ cursor: "pointer" }}
                      >
                        <i className="bi bi-cloud-arrow-up fs-2 text-primary d-block mb-1" />
                        <span className="small fw-semibold text-primary d-block">
                          Click to browse or upload resume
                        </span>
                        <span className="text-muted small" style={{ fontSize: "11px" }}>
                          Supported formats: PDF, DOC, DOCX (Max 5MB)
                        </span>
                      </label>

                      {resumeFile && (
                        <div className="mt-3 p-2 bg-light rounded border d-flex align-items-center justify-content-between text-start">
                          <div className="d-flex align-items-center gap-2 text-truncate">
                            <i className="bi bi-file-earmark-pdf text-danger fs-5" />
                            <div className="text-truncate">
                              <span className="fw-semibold small text-dark d-block text-truncate">
                                {resumeFile.name}
                              </span>
                              <span className="text-muted small" style={{ fontSize: "11px" }}>
                                {(resumeFile.size / 1024 / 1024).toFixed(2)} MB
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="btn btn-sm btn-link text-danger p-0"
                            onClick={() => setResumeFile(null)}
                            title="Remove file"
                          >
                            <i className="bi bi-trash" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Cover Letter Input */}
                  <div className="mb-3">
                    <div className="d-flex align-items-center justify-content-between mb-1">
                      <label className="form-label small fw-semibold text-dark mb-0">
                        Cover Letter <span className="text-muted fw-normal">(Optional)</span>
                      </label>
                      <span className="text-muted small" style={{ fontSize: "11px" }}>
                        {coverLetter.length} / 5000
                      </span>
                    </div>
                    <textarea
                      className="form-control form-control-sm"
                      rows="4"
                      maxLength={5000}
                      placeholder="Highlight relevant experience, achievements, and why you are interested in this position..."
                      value={coverLetter}
                      onChange={(e) => setCoverLetter(e.target.value)}
                      disabled={applySubmitting}
                    />
                  </div>

                  <div className="p-2 bg-light-subtle rounded border small text-muted" style={{ fontSize: "11px" }}>
                    <i className="bi bi-info-circle me-1" />
                    By submitting, your resume and profile details will be shared with{" "}
                    <strong>{applyJobTarget.companyId?.name}</strong> recruitment team.
                  </div>
                </div>

                <div className="modal-footer border-top">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() => setShowApplyModal(false)}
                    disabled={applySubmitting}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-sm btn-primary d-inline-flex align-items-center gap-2"
                    disabled={applySubmitting || !resumeFile}
                  >
                    {applySubmitting ? (
                      <>
                        <span className="spinner-border spinner-border-sm" role="status" />
                        <span>Submitting...</span>
                      </>
                    ) : (
                      <>
                        <i className="bi bi-send" />
                        <span>Submit Application</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* SUCCESS CONFIRMATION MODAL */}
      {/* ========================================================= */}
      {applySuccessModal && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow text-center p-4">
              <div
                className="rounded-circle bg-success-subtle text-success d-flex align-items-center justify-content-center mx-auto mb-3"
                style={{ width: 64, height: 64 }}
              >
                <i className="bi bi-check-lg fs-1" />
              </div>

              <h2 className="h5 fw-bold text-dark mb-1">Application Submitted!</h2>
              <p className="text-muted small mb-3">
                Your application for <strong>{applySuccessModal.job.title}</strong> at{" "}
                <strong>{applySuccessModal.job.companyId?.name}</strong> has been successfully received.
              </p>

              <div className="p-3 bg-light rounded border text-start mb-4 small">
                <div className="d-flex justify-content-between mb-1">
                  <span className="text-muted">Status:</span>
                  <span className="badge bg-primary-subtle text-primary">APPLIED</span>
                </div>
                <div className="d-flex justify-content-between mb-1">
                  <span className="text-muted">Application ID:</span>
                  <span className="font-monospace text-dark">{applySuccessModal.application?._id}</span>
                </div>
                <div className="d-flex justify-content-between">
                  <span className="text-muted">Submitted At:</span>
                  <span className="text-dark">
                    {new Date(applySuccessModal.application?.appliedAt || Date.now()).toLocaleDateString()}
                  </span>
                </div>
              </div>

              <div className="d-flex gap-2 justify-content-center">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  onClick={() => setApplySuccessModal(null)}
                >
                  Continue Browsing
                </button>
                <Link
                  to="/candidate/applications"
                  className="btn btn-sm btn-primary text-decoration-none"
                  onClick={() => setApplySuccessModal(null)}
                >
                  View My Applications
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
