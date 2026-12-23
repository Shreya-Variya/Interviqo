import { useState, useEffect, useCallback, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import usePageTitle from "../../hooks/usePageTitle";
import { useToast } from "../../hooks/useToast";
import { useAuth } from "../../hooks/useAuth";
import {
  getJobs,
  getJobById,
  createJob,
  updateJob,
  deleteJob,
  publishJob,
  closeJob,
  reopenJob,
  archiveJob,
  updateJobStatus,
  getJobOverview,
} from "../../services/jobService";
import { getJobCategories } from "../../services/categoryService";
import { getSkills } from "../../services/skillService";

const EMPLOYMENT_TYPES = [
  { value: "FULL_TIME", label: "Full Time" },
  { value: "PART_TIME", label: "Part Time" },
  { value: "CONTRACT", label: "Contract" },
  { value: "INTERNSHIP", label: "Internship" },
];

const WORKPLACE_TYPES = [
  { value: "ONSITE", label: "Onsite" },
  { value: "REMOTE", label: "Remote" },
  { value: "HYBRID", label: "Hybrid" },
];

const JOB_STATUSES = [
  { value: "DRAFT", label: "Draft", badgeClass: "bg-warning-subtle text-warning border-warning-subtle" },
  { value: "PUBLISHED", label: "Published", badgeClass: "bg-success-subtle text-success border-success-subtle" },
  { value: "CLOSED", label: "Closed", badgeClass: "bg-danger-subtle text-danger border-danger-subtle" },
  { value: "ARCHIVED", label: "Archived", badgeClass: "bg-secondary-subtle text-secondary border-secondary-subtle" },
];

const COMMON_DEPARTMENTS = [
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
  "General",
];

const INITIAL_FORM = {
  title: "",
  categoryId: "",
  department: "Engineering",
  employmentType: "FULL_TIME",
  workplaceType: "REMOTE",
  location: "Remote",
  experienceMin: 0,
  experienceMax: "",
  salaryMin: "",
  salaryMax: "",
  requiredSkills: [],
  preferredSkills: [],
  description: "",
  responsibilities: "",
  requirements: "",
  status: "DRAFT",
};

/**
 * Interactive Tag Input with Autocomplete Suggestions
 */
function SkillTagInput({
  label,
  skills = [],
  onChange,
  suggestions = [],
  placeholder = "Add a skill...",
  disabled = false,
  badgeVariant = "primary",
}) {
  const [inputValue, setInputValue] = useState("");

  const handleAddSkill = (skillName) => {
    const trimmed = skillName.trim();
    if (!trimmed) return;
    if (!skills.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      onChange([...skills, trimmed]);
    }
    setInputValue("");
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      handleAddSkill(inputValue);
    }
  };

  const handleRemoveSkill = (indexToRemove) => {
    onChange(skills.filter((_, idx) => idx !== indexToRemove));
  };

  const availableSuggestions = suggestions.filter(
    (s) => !skills.some((sel) => sel.toLowerCase() === s.name.toLowerCase())
  );

  return (
    <div className="col-12">
      <label className="form-label small fw-semibold text-dark mb-1 d-flex justify-content-between align-items-center">
        <span>{label}</span>
        <span className="text-muted fw-normal" style={{ fontSize: "11px" }}>
          Press Enter or comma to add
        </span>
      </label>

      <div
        className="form-control d-flex flex-wrap align-items-center gap-1 p-2"
        style={{ minHeight: "42px", height: "auto" }}
      >
        {skills.map((skill, idx) => (
          <span
            key={idx}
            className={`badge bg-${badgeVariant}-subtle text-${badgeVariant} border border-${badgeVariant}-subtle d-inline-flex align-items-center gap-1 px-2 py-1`}
            style={{ fontSize: "12px" }}
          >
            {skill}
            {!disabled && (
              <i
                className="bi bi-x cursor-pointer ms-1"
                style={{ cursor: "pointer", fontSize: "13px" }}
                onClick={() => handleRemoveSkill(idx)}
              />
            )}
          </span>
        ))}

        <input
          type="text"
          className="border-0 shadow-none flex-grow-1 p-1 small"
          style={{ outline: "none", minWidth: "120px", background: "transparent" }}
          placeholder={skills.length === 0 ? placeholder : "Add another skill..."}
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            if (inputValue.trim()) handleAddSkill(inputValue);
          }}
          disabled={disabled}
        />
      </div>

      {availableSuggestions.length > 0 && (
        <div className="mt-1 d-flex flex-wrap align-items-center gap-1">
          <span className="text-muted small me-1" style={{ fontSize: "11px" }}>
            Suggested:
          </span>
          {availableSuggestions.slice(0, 8).map((s) => (
            <button
              key={s._id || s.name}
              type="button"
              className="btn btn-sm btn-outline-secondary py-0 px-2 rounded-pill"
              style={{ fontSize: "11px" }}
              onClick={() => handleAddSkill(s.name)}
              disabled={disabled}
            >
              + {s.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function JobManagement({ embedded = false, onMutated = null }) {
  usePageTitle(embedded ? null : "Job Management");
  const { user } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  // Overview metrics state
  const [overview, setOverview] = useState({
    total: 0,
    published: 0,
    draft: 0,
    closed: 0,
    archived: 0,
    byWorkplaceType: {},
    byEmploymentType: {},
  });

  // Read initial filter values from URL params (use defaults in embedded mode)
  const initialSearch = embedded ? "" : searchParams.get("search") || "";
  const initialStatus = embedded ? "ALL" : searchParams.get("status") || "ALL";
  const initialDept = embedded ? "ALL" : searchParams.get("department") || "ALL";
  const initialCategory = embedded ? "ALL" : searchParams.get("categoryId") || "ALL";
  const initialWorkplace = embedded ? "ALL" : searchParams.get("workplaceType") || "ALL";
  const initialEmployment = embedded ? "ALL" : searchParams.get("employmentType") || "ALL";
  const initialLocation = embedded ? "" : searchParams.get("location") || "";
  const initialSkills = embedded ? "" : searchParams.get("skills") || "";
  const initialExpMin = embedded ? "" : searchParams.get("experienceMin") || "";
  const initialExpMax = embedded ? "" : searchParams.get("experienceMax") || "";
  const initialSalMin = embedded ? "" : searchParams.get("salaryMin") || "";
  const initialSalMax = embedded ? "" : searchParams.get("salaryMax") || "";
  const initialSortBy = embedded ? "createdAt" : searchParams.get("sortBy") || "createdAt";
  const initialSortOrder = embedded ? "desc" : searchParams.get("sortOrder") || "desc";
  const initialPage = embedded ? 1 : parseInt(searchParams.get("page"), 10) || 1;
  const initialLimit = embedded ? 10 : parseInt(searchParams.get("limit"), 10) || 10;

  // Search & Filter State
  const [search, setSearch] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [departmentFilter, setDepartmentFilter] = useState(initialDept);
  const [categoryFilter, setCategoryFilter] = useState(initialCategory);
  const [workplaceFilter, setWorkplaceFilter] = useState(initialWorkplace);
  const [employmentFilter, setEmploymentFilter] = useState(initialEmployment);
  const [locationFilter, setLocationFilter] = useState(initialLocation);
  const [skillsFilter, setSkillsFilter] = useState(initialSkills);
  const [experienceMinFilter, setExperienceMinFilter] = useState(initialExpMin);
  const [experienceMaxFilter, setExperienceMaxFilter] = useState(initialExpMax);
  const [salaryMinFilter, setSalaryMinFilter] = useState(initialSalMin);
  const [salaryMaxFilter, setSalaryMaxFilter] = useState(initialSalMax);
  const [sortBy, setSortBy] = useState(initialSortBy);
  const [sortOrder, setSortOrder] = useState(initialSortOrder);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(
    Boolean(
      initialLocation ||
        initialSkills ||
        initialExpMin ||
        initialExpMax ||
        initialSalMin ||
        initialSalMax ||
        initialCategory !== "ALL" ||
        initialWorkplace !== "ALL" ||
        initialEmployment !== "ALL"
    )
  );

  // Job Categories & Platform Skills State
  const [categories, setCategories] = useState([]);
  const [availableSkills, setAvailableSkills] = useState([]);

  // Fetch active categories and platform skills on mount
  useEffect(() => {
    let isMounted = true;
    const fetchCatalog = async () => {
      try {
        const [catRes, skillRes] = await Promise.all([
          getJobCategories({ isActive: true }).catch(() => null),
          getSkills({ isActive: true, limit: 100 }).catch(() => null),
        ]);
        if (!isMounted) return;
        if (catRes?.data?.categories) {
          setCategories(catRes.data.categories);
        } else if (Array.isArray(catRes?.categories)) {
          setCategories(catRes.categories);
        }
        if (skillRes?.data?.skills) {
          setAvailableSkills(skillRes.data.skills);
        } else if (Array.isArray(skillRes?.skills)) {
          setAvailableSkills(skillRes.skills);
        }
      } catch (err) {
        console.error("Error loading categories or skills catalog:", err);
      }
    };
    fetchCatalog();
    return () => {
      isMounted = false;
    };
  }, []);

  // Fetch company-scoped job overview metrics
  const fetchOverview = useCallback(async () => {
    try {
      const res = await getJobOverview();
      if (res.success && res.data) {
        setOverview(res.data);
      }
    } catch (err) {
      console.error("Error loading job overview:", err);
    }
  }, []);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  // Pagination & Job List State
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({
    total: 0,
    page: initialPage,
    limit: initialLimit,
    totalPages: 1,
  });

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showStatusConfirmModal, setShowStatusConfirmModal] = useState(false);
  const [statusActionConfig, setStatusActionConfig] = useState(null);
  const [selectedJob, setSelectedJob] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Forms
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [formErrors, setFormErrors] = useState({});
  const firstInputRef = useRef(null);

  // Auto-open create modal if navigated with ?action=create
  useEffect(() => {
    if (searchParams.get("action") === "create") {
      setShowCreateModal(true);
      const newParams = new URLSearchParams(searchParams);
      newParams.delete("action");
      setSearchParams(newParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // Debounce search input (350ms)
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
    }, 350);
    return () => clearTimeout(handler);
  }, [search]);

  // Fetch Jobs from backend with active filters
  const fetchJobs = useCallback(
    async (pageNumber = 1) => {
      setLoading(true);
      try {
        const query = {
          page: pageNumber,
          limit: pagination.limit,
          search: debouncedSearch.trim() || undefined,
          status: statusFilter !== "ALL" ? statusFilter : undefined,
          categoryId: categoryFilter !== "ALL" ? categoryFilter : undefined,
          department:
            departmentFilter !== "ALL" && departmentFilter.trim()
              ? departmentFilter.trim()
              : undefined,
          workplaceType: workplaceFilter !== "ALL" ? workplaceFilter : undefined,
          employmentType: employmentFilter !== "ALL" ? employmentFilter : undefined,
          location: locationFilter.trim() || undefined,
          skills: skillsFilter.trim() || undefined,
          experienceMin: experienceMinFilter !== "" ? Number(experienceMinFilter) : undefined,
          experienceMax: experienceMaxFilter !== "" ? Number(experienceMaxFilter) : undefined,
          salaryMin: salaryMinFilter !== "" ? Number(salaryMinFilter) : undefined,
          salaryMax: salaryMaxFilter !== "" ? Number(salaryMaxFilter) : undefined,
          sortBy,
          sortOrder,
        };

        const res = await getJobs(query);
        if (res.success) {
          setJobs(res.jobs || res.data || []);
          if (res.pagination) {
            setPagination(res.pagination);
          } else if (res.total !== undefined) {
            setPagination({
              total: res.total,
              page: res.page || pageNumber,
              limit: res.limit || pagination.limit,
              totalPages:
                res.totalPages || Math.ceil(res.total / (res.limit || pagination.limit)) || 1,
            });
          }
        }
      } catch (err) {
        showToast(
          err.response?.data?.message || "Failed to load job listings",
          "error"
        );
      } finally {
        setLoading(false);
      }
    },
    [
      pagination.limit,
      debouncedSearch,
      statusFilter,
      departmentFilter,
      categoryFilter,
      workplaceFilter,
      employmentFilter,
      locationFilter,
      skillsFilter,
      experienceMinFilter,
      experienceMaxFilter,
      salaryMinFilter,
      salaryMaxFilter,
      sortBy,
      sortOrder,
      showToast,
    ]
  );

  // Sync state to URL search parameters (only in standalone page mode)
  useEffect(() => {
    if (embedded) return;

    const params = {};
    if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
    if (statusFilter !== "ALL") params.status = statusFilter;
    if (categoryFilter !== "ALL") params.categoryId = categoryFilter;
    if (departmentFilter !== "ALL" && departmentFilter.trim()) params.department = departmentFilter.trim();
    if (workplaceFilter !== "ALL") params.workplaceType = workplaceFilter;
    if (employmentFilter !== "ALL") params.employmentType = employmentFilter;
    if (locationFilter.trim()) params.location = locationFilter.trim();
    if (skillsFilter.trim()) params.skills = skillsFilter.trim();
    if (experienceMinFilter !== "") params.experienceMin = experienceMinFilter;
    if (experienceMaxFilter !== "") params.experienceMax = experienceMaxFilter;
    if (salaryMinFilter !== "") params.salaryMin = salaryMinFilter;
    if (salaryMaxFilter !== "") params.salaryMax = salaryMaxFilter;
    if (sortBy !== "createdAt") params.sortBy = sortBy;
    if (sortOrder !== "desc") params.sortOrder = sortOrder;
    if (pagination.page > 1) params.page = pagination.page;
    if (pagination.limit !== 10) params.limit = pagination.limit;

    setSearchParams(params, { replace: true });
  }, [
    embedded,
    debouncedSearch,
    statusFilter,
    departmentFilter,
    categoryFilter,
    workplaceFilter,
    employmentFilter,
    locationFilter,
    skillsFilter,
    experienceMinFilter,
    experienceMaxFilter,
    salaryMinFilter,
    salaryMaxFilter,
    sortBy,
    sortOrder,
    pagination.page,
    pagination.limit,
    setSearchParams,
  ]);

  // When any filter or search changes, reset page to 1 and fetch
  const isFirstMount = useRef(true);
  useEffect(() => {
    if (isFirstMount.current) {
      isFirstMount.current = false;
      fetchJobs(pagination.page);
      return;
    }
    setPagination((prev) => ({ ...prev, page: 1 }));
    fetchJobs(1);
  }, [
    debouncedSearch,
    statusFilter,
    departmentFilter,
    categoryFilter,
    workplaceFilter,
    employmentFilter,
    locationFilter,
    skillsFilter,
    experienceMinFilter,
    experienceMaxFilter,
    salaryMinFilter,
    salaryMaxFilter,
    sortBy,
    sortOrder,
    pagination.limit,
  ]);

  // Page navigation handler
  const handlePageChange = (newPage) => {
    setPagination((prev) => ({ ...prev, page: newPage }));
    fetchJobs(newPage);
  };

  // Limit change handler
  const handleLimitChange = (newLimit) => {
    setPagination((prev) => ({ ...prev, limit: newLimit, page: 1 }));
  };

  // Clear all filters handler
  const handleClearFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setStatusFilter("ALL");
    setDepartmentFilter("ALL");
    setCategoryFilter("ALL");
    setWorkplaceFilter("ALL");
    setEmploymentFilter("ALL");
    setLocationFilter("");
    setSkillsFilter("");
    setExperienceMinFilter("");
    setExperienceMaxFilter("");
    setSalaryMinFilter("");
    setSalaryMaxFilter("");
    setSortBy("createdAt");
    setSortOrder("desc");
    setPagination((prev) => ({ ...prev, page: 1 }));
    if (!embedded) {
      setSearchParams({}, { replace: true });
    }
  };

  // Active filter count
  const activeFilterCount = [
    search.trim() ? 1 : 0,
    statusFilter !== "ALL" ? 1 : 0,
    departmentFilter !== "ALL" && departmentFilter.trim() ? 1 : 0,
    categoryFilter !== "ALL" ? 1 : 0,
    workplaceFilter !== "ALL" ? 1 : 0,
    employmentFilter !== "ALL" ? 1 : 0,
    locationFilter.trim() ? 1 : 0,
    skillsFilter.trim() ? 1 : 0,
    experienceMinFilter !== "" ? 1 : 0,
    experienceMaxFilter !== "" ? 1 : 0,
    salaryMinFilter !== "" ? 1 : 0,
    salaryMaxFilter !== "" ? 1 : 0,
  ].reduce((a, b) => a + b, 0);

  // Handle Form Input Change
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (formErrors[name]) {
      setFormErrors((prev) => ({ ...prev, [name]: null }));
    }
  };

  // Client Validation
  const validateForm = () => {
    const errors = {};
    if (!formData.title?.trim() || formData.title.trim().length < 3) {
      errors.title = "Job title must be at least 3 characters";
    }
    if (formData.title?.trim().length > 120) {
      errors.title = "Job title cannot exceed 120 characters";
    }
    if (!formData.description?.trim() || formData.description.trim().length < 10) {
      errors.description = "Job description must be at least 10 characters";
    }
    if (!formData.department?.trim()) {
      errors.department = "Department is required";
    }

    const expMin = Number(formData.experienceMin) || 0;
    const expMax = formData.experienceMax !== "" ? Number(formData.experienceMax) : null;
    if (expMin < 0) errors.experienceMin = "Minimum experience cannot be negative";
    if (expMax !== null && expMax < expMin) {
      errors.experienceMax = "Maximum experience must be ≥ minimum experience";
    }

    const salMin = formData.salaryMin !== "" ? Number(formData.salaryMin) : null;
    const salMax = formData.salaryMax !== "" ? Number(formData.salaryMax) : null;
    if (salMin !== null && salMin < 0) errors.salaryMin = "Salary cannot be negative";
    if (salMin !== null && salMax !== null && salMax < salMin) {
      errors.salaryMax = "Maximum salary must be ≥ minimum salary";
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Open Create Modal
  const handleOpenCreate = () => {
    setFormData(INITIAL_FORM);
    setFormErrors({});
    setShowCreateModal(true);
    setTimeout(() => firstInputRef.current?.focus(), 150);
  };

  // Submit Create
  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setIsSubmitting(true);
    try {
      const payload = {
        title: formData.title.trim(),
        categoryId: formData.categoryId ? formData.categoryId : undefined,
        department: formData.department.trim() || "General",
        employmentType: formData.employmentType,
        workplaceType: formData.workplaceType,
        location: formData.location.trim() || "Remote",
        experienceMin: Number(formData.experienceMin) || 0,
        experienceMax: formData.experienceMax !== "" ? Number(formData.experienceMax) : null,
        salaryMin: formData.salaryMin !== "" ? Number(formData.salaryMin) : null,
        salaryMax: formData.salaryMax !== "" ? Number(formData.salaryMax) : null,
        requiredSkills: formData.requiredSkills,
        preferredSkills: formData.preferredSkills,
        description: formData.description.trim(),
        responsibilities: formData.responsibilities.trim(),
        requirements: formData.requirements.trim(),
        status: formData.status,
      };

      const res = await createJob(payload);
      if (res.success) {
        showToast("Job requisition created successfully", "success");
        setShowCreateModal(false);
        fetchJobs(1);
        fetchOverview();
        onMutated?.();
      }
    } catch (err) {
      if (err.response?.data?.errors) {
        const backendErrors = {};
        err.response.data.errors.forEach((e) => {
          backendErrors[e.field] = e.message;
        });
        setFormErrors(backendErrors);
      } else {
        showToast(err.response?.data?.message || "Failed to create job", "error");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open Edit Modal
  const handleOpenEdit = (job) => {
    setSelectedJob(job);
    const parseSkills = (s) => {
      if (Array.isArray(s)) return s;
      if (typeof s === "string" && s.trim()) return s.split(",").map((item) => item.trim()).filter(Boolean);
      return [];
    };

    setFormData({
      title: job.title || "",
      categoryId: job.categoryId?._id || job.categoryId || "",
      department: job.department || "General",
      employmentType: job.employmentType || "FULL_TIME",
      workplaceType: job.workplaceType || "REMOTE",
      location: job.location || "Remote",
      experienceMin: job.experienceMin ?? 0,
      experienceMax: job.experienceMax ?? "",
      salaryMin: job.salaryMin ?? "",
      salaryMax: job.salaryMax ?? "",
      requiredSkills: parseSkills(job.requiredSkills),
      preferredSkills: parseSkills(job.preferredSkills),
      description: job.description || "",
      responsibilities: job.responsibilities || "",
      requirements: job.requirements || "",
      status: job.status || "DRAFT",
    });
    setFormErrors({});
    setShowEditModal(true);
  };

  // Submit Edit
  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm() || !selectedJob) return;

    setIsSubmitting(true);
    try {
      const payload = {
        title: formData.title.trim(),
        categoryId: formData.categoryId ? formData.categoryId : undefined,
        department: formData.department.trim(),
        employmentType: formData.employmentType,
        workplaceType: formData.workplaceType,
        location: formData.location.trim(),
        experienceMin: Number(formData.experienceMin) || 0,
        experienceMax: formData.experienceMax !== "" ? Number(formData.experienceMax) : null,
        salaryMin: formData.salaryMin !== "" ? Number(formData.salaryMin) : null,
        salaryMax: formData.salaryMax !== "" ? Number(formData.salaryMax) : null,
        requiredSkills: formData.requiredSkills,
        preferredSkills: formData.preferredSkills,
        description: formData.description.trim(),
        responsibilities: formData.responsibilities.trim(),
        requirements: formData.requirements.trim(),
        status: formData.status,
      };

      const res = await updateJob(selectedJob._id, payload);
      if (res.success) {
        showToast("Job updated successfully", "success");
        setShowEditModal(false);
        fetchJobs(pagination.page);
        fetchOverview();
        onMutated?.();
      }
    } catch (err) {
      if (err.response?.data?.errors) {
        const backendErrors = {};
        err.response.data.errors.forEach((e) => {
          backendErrors[e.field] = e.message;
        });
        setFormErrors(backendErrors);
      } else {
        showToast(err.response?.data?.message || "Failed to update job", "error");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open View Details Modal
  const handleOpenView = async (job) => {
    try {
      const res = await getJobById(job._id);
      setSelectedJob(res.data || job);
      setShowViewModal(true);
    } catch {
      setSelectedJob(job);
      setShowViewModal(true);
    }
  };

  // Open Delete Modal
  const handleOpenDelete = (job) => {
    setSelectedJob(job);
    setShowDeleteModal(true);
  };

  // Confirm Delete
  const handleConfirmDelete = async () => {
    if (!selectedJob) return;

    setIsSubmitting(true);
    try {
      const res = await deleteJob(selectedJob._id);
      if (res.success) {
        showToast("Job requisition deleted successfully", "success");
        setShowDeleteModal(false);
        fetchJobs(1);
        fetchOverview();
        onMutated?.();
      }
    } catch (err) {
      showToast(err.response?.data?.message || "Failed to delete job", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open Status Confirmation Modal
  const handleOpenStatusModal = (job, action) => {
    setSelectedJob(job);
    if (action === "publish") {
      setStatusActionConfig({
        action: "publish",
        targetStatus: "PUBLISHED",
        title: "Publish Job Requisition",
        message: `Are you sure you want to publish "${job.title}"? Once published, this requisition will become active and available for candidate applications and evaluations.`,
        confirmButtonText: "Publish Job",
        confirmButtonClass: "btn-success",
        icon: "bi-send-check",
        variant: "success",
      });
    } else if (action === "close") {
      setStatusActionConfig({
        action: "close",
        targetStatus: "CLOSED",
        title: "Close Job Requisition",
        message: `Are you sure you want to close "${job.title}"? Candidate applications will be paused. You can reopen this requisition at any time.`,
        confirmButtonText: "Close Requisition",
        confirmButtonClass: "btn-warning",
        icon: "bi-x-circle",
        variant: "warning",
      });
    } else if (action === "reopen") {
      setStatusActionConfig({
        action: "reopen",
        targetStatus: "PUBLISHED",
        title: "Reopen Job Requisition",
        message: `Are you sure you want to reopen "${job.title}"? The requisition will be reactivated while preserving its original publication date.`,
        confirmButtonText: "Reopen Requisition",
        confirmButtonClass: "btn-success",
        icon: "bi-arrow-clockwise",
        variant: "success",
      });
    } else if (action === "archive") {
      setStatusActionConfig({
        action: "archive",
        targetStatus: "ARCHIVED",
        title: "Archive Job Requisition",
        message: `Are you sure you want to archive "${job.title}"? Archived requisitions are locked and cannot be published or reopened without an authorized restoration workflow.`,
        confirmButtonText: "Archive Requisition",
        confirmButtonClass: "btn-danger",
        icon: "bi-archive",
        variant: "danger",
      });
    }
    setShowStatusConfirmModal(true);
  };

  // Confirm Status Change
  const handleConfirmStatusChange = async () => {
    if (!selectedJob || !statusActionConfig) return;

    setIsSubmitting(true);
    try {
      let res;
      if (statusActionConfig.action === "publish") {
        res = await publishJob(selectedJob._id);
      } else if (statusActionConfig.action === "close") {
        res = await closeJob(selectedJob._id);
      } else if (statusActionConfig.action === "reopen") {
        res = await reopenJob(selectedJob._id);
      } else if (statusActionConfig.action === "archive") {
        res = await archiveJob(selectedJob._id);
      }

      if (res?.success) {
        showToast(res.message || "Job status updated successfully", "success");
        setShowStatusConfirmModal(false);
        if (showViewModal && res.data) {
          setSelectedJob(res.data);
        }
        fetchJobs(pagination.page);
        fetchOverview();
        onMutated?.();
      }
    } catch (err) {
      showToast(
        err.response?.data?.message || "Failed to update job status",
        "error"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Status Badge Helper
  const getStatusBadge = (status) => {
    const config = JOB_STATUSES.find((s) => s.value === status) || {
      label: status,
      badgeClass: "bg-light text-dark border",
    };
    return (
      <span className={`badge border px-2 py-1 ${config.badgeClass}`} style={{ fontSize: "11px" }}>
        {config.label}
      </span>
    );
  };

  return (
    <div className={embedded ? "iq-embedded-management" : "iq-page-content"}>
      {/* Header (Standalone vs Embedded) */}
      {!embedded ? (
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
          <div>
            <h1 className="h4 fw-bold mb-1 text-dark">Job Postings & Requisitions</h1>
            <p className="text-muted small mb-0">
              Create, publish, and manage hiring requisitions across your organization.
            </p>
          </div>

          <button
            type="button"
            className="iq-btn iq-btn-primary btn-sm d-inline-flex align-items-center gap-2"
            onClick={handleOpenCreate}
          >
            <i className="bi bi-plus-lg" />
            <span>Post New Job</span>
          </button>
        </div>
      ) : (
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
          <div>
            <h3 className="h6 fw-bold mb-1 text-dark">Job Postings & Requisitions Directory</h3>
            <p className="text-muted small mb-0">
              Active hiring requisitions, qualification requirements, and publication statuses.
            </p>
          </div>

          <button
            type="button"
            className="iq-btn iq-btn-primary btn-sm d-inline-flex align-items-center gap-2"
            onClick={handleOpenCreate}
          >
            <i className="bi bi-plus-lg" />
            <span>Post Job</span>
          </button>
        </div>
      )}

      {/* Interactive Job Statistics Overview Pills */}
      <div className="row g-2 mb-3">
        <div className="col-6 col-sm-4 col-md-2">
          <div
            className={`p-2 rounded border text-center transition-all ${
              statusFilter === "ALL"
                ? "bg-primary text-white shadow-sm border-primary"
                : "bg-light text-dark"
            }`}
            style={{ cursor: "pointer" }}
            onClick={() => setStatusFilter("ALL")}
            title="Filter all requisitions"
          >
            <div className="small fw-semibold" style={{ fontSize: "11px" }}>Total Jobs</div>
            <div className="fs-5 fw-bold mb-0">{overview.total || 0}</div>
          </div>
        </div>

        <div className="col-6 col-sm-4 col-md-2">
          <div
            className={`p-2 rounded border text-center transition-all ${
              statusFilter === "PUBLISHED"
                ? "bg-success text-white shadow-sm border-success"
                : "bg-success-subtle text-success border-success-subtle"
            }`}
            style={{ cursor: "pointer" }}
            onClick={() => setStatusFilter("PUBLISHED")}
            title="Filter published requisitions"
          >
            <div className="small fw-semibold" style={{ fontSize: "11px" }}>Published</div>
            <div className="fs-5 fw-bold mb-0">{overview.published || 0}</div>
          </div>
        </div>

        <div className="col-6 col-sm-4 col-md-2">
          <div
            className={`p-2 rounded border text-center transition-all ${
              statusFilter === "DRAFT"
                ? "bg-warning text-dark shadow-sm border-warning"
                : "bg-warning-subtle text-warning border-warning-subtle"
            }`}
            style={{ cursor: "pointer" }}
            onClick={() => setStatusFilter("DRAFT")}
            title="Filter draft requisitions"
          >
            <div className="small fw-semibold" style={{ fontSize: "11px" }}>Drafts</div>
            <div className="fs-5 fw-bold mb-0">{overview.draft || 0}</div>
          </div>
        </div>

        <div className="col-6 col-sm-4 col-md-2">
          <div
            className={`p-2 rounded border text-center transition-all ${
              statusFilter === "CLOSED"
                ? "bg-danger text-white shadow-sm border-danger"
                : "bg-danger-subtle text-danger border-danger-subtle"
            }`}
            style={{ cursor: "pointer" }}
            onClick={() => setStatusFilter("CLOSED")}
            title="Filter closed requisitions"
          >
            <div className="small fw-semibold" style={{ fontSize: "11px" }}>Closed</div>
            <div className="fs-5 fw-bold mb-0">{overview.closed || 0}</div>
          </div>
        </div>

        <div className="col-6 col-sm-4 col-md-2">
          <div
            className={`p-2 rounded border text-center transition-all ${
              statusFilter === "ARCHIVED"
                ? "bg-secondary text-white shadow-sm border-secondary"
                : "bg-secondary-subtle text-secondary border-secondary-subtle"
            }`}
            style={{ cursor: "pointer" }}
            onClick={() => setStatusFilter("ARCHIVED")}
            title="Filter archived requisitions"
          >
            <div className="small fw-semibold" style={{ fontSize: "11px" }}>Archived</div>
            <div className="fs-5 fw-bold mb-0">{overview.archived || 0}</div>
          </div>
        </div>

        <div className="col-6 col-sm-4 col-md-2">
          <div className="p-2 rounded border text-center bg-light text-muted">
            <div className="small fw-semibold" style={{ fontSize: "11px" }}>Remote Roles</div>
            <div className="fs-5 fw-bold mb-0 text-dark">{overview.byWorkplaceType?.REMOTE || 0}</div>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="iq-card mb-4 shadow-sm border-0">
        <div className="p-3">
          {/* Primary Filter Row */}
          <div className="row g-2 align-items-center">
            {/* Search */}
            <div className="col-12 col-md-4">
              <div className="input-group input-group-sm">
                <span className="input-group-text bg-light border-end-0 text-muted">
                  <i className="bi bi-search" />
                </span>
                <input
                  type="text"
                  className="form-control border-start-0 ps-0"
                  placeholder="Search title, skills, keywords..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {search && (
                  <button
                    className="btn btn-outline-secondary border-start-0"
                    type="button"
                    onClick={() => setSearch("")}
                    title="Clear search"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>

            {/* Status Filter */}
            <div className="col-6 col-md-2">
              <select
                className="form-select form-select-sm"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="ALL">All Statuses</option>
                {JOB_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Department Filter */}
            <div className="col-6 col-md-2">
              <select
                className="form-select form-select-sm"
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
              >
                <option value="ALL">All Departments</option>
                {COMMON_DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>

            {/* Sort Field & Order */}
            <div className="col-7 col-md-2 d-flex gap-1">
              <select
                className="form-select form-select-sm"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
              >
                <option value="createdAt">Date Created</option>
                <option value="updatedAt">Last Updated</option>
                <option value="title">Job Title</option>
                <option value="department">Department</option>
                <option value="status">Status</option>
                <option value="experienceMin">Min Exp</option>
                <option value="salaryMin">Min Salary</option>
                <option value="salaryMax">Max Salary</option>
              </select>
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm px-2"
                onClick={() => setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))}
                title={`Sort ${sortOrder === "asc" ? "Descending" : "Ascending"}`}
              >
                <i className={`bi bi-sort-${sortOrder === "asc" ? "down" : "up"}`} />
              </button>
            </div>

            {/* Advanced Filters Toggle & Reset Button */}
            <div className="col-5 col-md-2 d-flex gap-1 justify-content-end">
              <button
                type="button"
                className={`btn btn-sm ${
                  showAdvancedFilters || activeFilterCount > 0
                    ? "btn-primary"
                    : "btn-outline-secondary"
                } d-inline-flex align-items-center gap-1`}
                onClick={() => setShowAdvancedFilters((prev) => !prev)}
                title="Toggle More Filters"
              >
                <i className="bi bi-funnel" />
                <span>Filters</span>
                {activeFilterCount > 0 && (
                  <span className="badge bg-white text-primary rounded-pill px-1" style={{ fontSize: "10px" }}>
                    {activeFilterCount}
                  </span>
                )}
              </button>

              {activeFilterCount > 0 && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger px-2"
                  onClick={handleClearFilters}
                  title="Clear all filters"
                >
                  <i className="bi bi-x-circle" />
                </button>
              )}
            </div>
          </div>

          {/* Secondary / Advanced Filters Panel */}
          {showAdvancedFilters && (
            <div className="mt-3 pt-3 border-top bg-light p-3 rounded">
              <div className="row g-2">
                {/* Category Filter */}
                <div className="col-6 col-md-2">
                  <label className="form-label text-muted small mb-1" style={{ fontSize: "11px" }}>
                    Category
                  </label>
                  <select
                    className="form-select form-select-sm"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                  >
                    <option value="ALL">All Categories</option>
                    {categories.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Workplace Filter */}
                <div className="col-6 col-md-2">
                  <label className="form-label text-muted small mb-1" style={{ fontSize: "11px" }}>
                    Workplace
                  </label>
                  <select
                    className="form-select form-select-sm"
                    value={workplaceFilter}
                    onChange={(e) => setWorkplaceFilter(e.target.value)}
                  >
                    <option value="ALL">All Workplaces</option>
                    {WORKPLACE_TYPES.map((w) => (
                      <option key={w.value} value={w.value}>
                        {w.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Employment Type */}
                <div className="col-6 col-md-2">
                  <label className="form-label text-muted small mb-1" style={{ fontSize: "11px" }}>
                    Employment
                  </label>
                  <select
                    className="form-select form-select-sm"
                    value={employmentFilter}
                    onChange={(e) => setEmploymentFilter(e.target.value)}
                  >
                    <option value="ALL">All Types</option>
                    {EMPLOYMENT_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Location Filter */}
                <div className="col-6 col-md-2">
                  <label className="form-label text-muted small mb-1" style={{ fontSize: "11px" }}>
                    Location
                  </label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    placeholder="e.g. Remote, Mumbai..."
                    value={locationFilter}
                    onChange={(e) => setLocationFilter(e.target.value)}
                  />
                </div>

                {/* Skills Filter */}
                <div className="col-6 col-md-2">
                  <label className="form-label text-muted small mb-1" style={{ fontSize: "11px" }}>
                    Required Skill
                  </label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    placeholder="e.g. React, Node..."
                    value={skillsFilter}
                    onChange={(e) => setSkillsFilter(e.target.value)}
                  />
                </div>

                {/* Experience Range */}
                <div className="col-6 col-md-1">
                  <label className="form-label text-muted small mb-1" style={{ fontSize: "11px" }}>
                    Min Exp
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="form-control form-control-sm"
                    placeholder="0"
                    value={experienceMinFilter}
                    onChange={(e) => setExperienceMinFilter(e.target.value)}
                  />
                </div>
                <div className="col-6 col-md-1">
                  <label className="form-label text-muted small mb-1" style={{ fontSize: "11px" }}>
                    Max Exp
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="form-control form-control-sm"
                    placeholder="Max"
                    value={experienceMaxFilter}
                    onChange={(e) => setExperienceMaxFilter(e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Active Filter Chips / Clear All */}
          {activeFilterCount > 0 && (
            <div className="d-flex flex-wrap align-items-center gap-1 mt-2 pt-2 border-top">
              <span className="text-muted small me-1" style={{ fontSize: "11px" }}>
                Active filters:
              </span>
              {search && (
                <span className="badge bg-light text-dark border d-inline-flex align-items-center gap-1">
                  Keyword: "{search}"
                  <i
                    className="bi bi-x cursor-pointer"
                    style={{ cursor: "pointer" }}
                    onClick={() => setSearch("")}
                  />
                </span>
              )}
              {statusFilter !== "ALL" && (
                <span className="badge bg-light text-dark border d-inline-flex align-items-center gap-1">
                  Status: {statusFilter}
                  <i
                    className="bi bi-x cursor-pointer"
                    style={{ cursor: "pointer" }}
                    onClick={() => setStatusFilter("ALL")}
                  />
                </span>
              )}
              {departmentFilter !== "ALL" && (
                <span className="badge bg-light text-dark border d-inline-flex align-items-center gap-1">
                  Dept: {departmentFilter}
                  <i
                    className="bi bi-x cursor-pointer"
                    style={{ cursor: "pointer" }}
                    onClick={() => setDepartmentFilter("ALL")}
                  />
                </span>
              )}
              {categoryFilter !== "ALL" && (
                <span className="badge bg-light text-dark border d-inline-flex align-items-center gap-1">
                  Category: {categories.find((c) => c._id === categoryFilter)?.name || "Selected"}
                  <i
                    className="bi bi-x cursor-pointer"
                    style={{ cursor: "pointer" }}
                    onClick={() => setCategoryFilter("ALL")}
                  />
                </span>
              )}
              {workplaceFilter !== "ALL" && (
                <span className="badge bg-light text-dark border d-inline-flex align-items-center gap-1">
                  Workplace: {workplaceFilter}
                  <i
                    className="bi bi-x cursor-pointer"
                    style={{ cursor: "pointer" }}
                    onClick={() => setWorkplaceFilter("ALL")}
                  />
                </span>
              )}
              {employmentFilter !== "ALL" && (
                <span className="badge bg-light text-dark border d-inline-flex align-items-center gap-1">
                  Type: {employmentFilter}
                  <i
                    className="bi bi-x cursor-pointer"
                    style={{ cursor: "pointer" }}
                    onClick={() => setEmploymentFilter("ALL")}
                  />
                </span>
              )}
              {locationFilter && (
                <span className="badge bg-light text-dark border d-inline-flex align-items-center gap-1">
                  Location: {locationFilter}
                  <i
                    className="bi bi-x cursor-pointer"
                    style={{ cursor: "pointer" }}
                    onClick={() => setLocationFilter("")}
                  />
                </span>
              )}
              {skillsFilter && (
                <span className="badge bg-light text-dark border d-inline-flex align-items-center gap-1">
                  Skill: {skillsFilter}
                  <i
                    className="bi bi-x cursor-pointer"
                    style={{ cursor: "pointer" }}
                    onClick={() => setSkillsFilter("")}
                  />
                </span>
              )}
              {(experienceMinFilter || experienceMaxFilter) && (
                <span className="badge bg-light text-dark border d-inline-flex align-items-center gap-1">
                  Exp: {experienceMinFilter || 0} - {experienceMaxFilter || "any"} yrs
                  <i
                    className="bi bi-x cursor-pointer"
                    style={{ cursor: "pointer" }}
                    onClick={() => {
                      setExperienceMinFilter("");
                      setExperienceMaxFilter("");
                    }}
                  />
                </span>
              )}
              {(salaryMinFilter || salaryMaxFilter) && (
                <span className="badge bg-light text-dark border d-inline-flex align-items-center gap-1">
                  Salary: ₹{salaryMinFilter || 0} - ₹{salaryMaxFilter || "any"}
                  <i
                    className="bi bi-x cursor-pointer"
                    style={{ cursor: "pointer" }}
                    onClick={() => {
                      setSalaryMinFilter("");
                      setSalaryMaxFilter("");
                    }}
                  />
                </span>
              )}

              <button
                type="button"
                className="btn btn-link btn-sm text-danger p-0 ms-auto text-decoration-none"
                style={{ fontSize: "11px" }}
                onClick={handleClearFilters}
              >
                Clear all filters
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Jobs Table Card */}
      <div className="iq-card shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light small">
              <tr>
                <th className="ps-3" style={{ minWidth: "220px" }}>Job Requisition</th>
                <th style={{ minWidth: "140px" }}>Department & Type</th>
                <th style={{ minWidth: "130px" }}>Experience & Comp</th>
                <th style={{ minWidth: "160px" }}>Skills</th>
                <th style={{ minWidth: "100px" }}>Status</th>
                <th style={{ minWidth: "120px" }}>Created</th>
                <th className="text-end pe-3" style={{ minWidth: "120px" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="7" className="text-center py-5">
                    <div className="spinner-border spinner-border-sm text-primary me-2" role="status" />
                    <span className="text-muted small">Loading job requisitions...</span>
                  </td>
                </tr>
              ) : jobs.length === 0 ? (
                <tr>
                  <td colSpan="7" className="text-center py-5">
                    <div className="text-muted mb-2" style={{ fontSize: "2rem" }}>💼</div>
                    <h6 className="fw-semibold text-dark">
                      {activeFilterCount > 0 ? "No Matching Job Postings" : "No Job Postings Found"}
                    </h6>
                    <p className="text-muted small mb-3">
                      {activeFilterCount > 0
                        ? "No jobs match your current search and filter criteria. Try adjusting your parameters or clearing filters."
                        : "Start building your hiring pipeline by posting your first job."}
                    </p>
                    {activeFilterCount > 0 ? (
                      <button
                        type="button"
                        className="btn btn-outline-secondary btn-sm d-inline-flex align-items-center gap-2"
                        onClick={handleClearFilters}
                      >
                        <i className="bi bi-x-circle" /> Clear All Filters
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="iq-btn iq-btn-primary btn-sm"
                        onClick={handleOpenCreate}
                      >
                        <i className="bi bi-plus-lg me-1" /> Post Job
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                jobs.map((job) => (
                  <tr key={job._id}>
                    {/* Title & Location */}
                    <td className="ps-3">
                      <div
                        className="fw-semibold text-dark cursor-pointer text-primary-hover"
                        style={{ cursor: "pointer" }}
                        onClick={() => handleOpenView(job)}
                      >
                        {job.title}
                      </div>
                      <div className="text-muted small d-flex align-items-center gap-1">
                        <i className="bi bi-geo-alt" style={{ fontSize: "11px" }} />
                        <span>{job.location || "Remote"}</span>
                        <span>•</span>
                        <span>{job.workplaceType}</span>
                      </div>
                    </td>

                    {/* Department & Employment Type */}
                    <td>
                      <div className="fw-medium text-dark small">{job.department || "General"}</div>
                      <div className="d-flex flex-wrap align-items-center gap-1 mt-1">
                        <span className="badge bg-light text-muted border" style={{ fontSize: "10px" }}>
                          {job.employmentType?.replace("_", " ")}
                        </span>
                        {job.categoryId?.name && (
                          <span className="badge bg-info-subtle text-info border border-info-subtle" style={{ fontSize: "10px" }}>
                            {job.categoryId.name}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Experience & Salary */}
                    <td>
                      <div className="small text-dark">
                        {job.experienceMin || 0}
                        {job.experienceMax ? ` - ${job.experienceMax}` : "+"} yrs
                      </div>
                      <div className="text-muted small" style={{ fontSize: "11px" }}>
                        {job.salaryMin || job.salaryMax ? (
                          <>
                            {job.salaryMin ? `₹${job.salaryMin.toLocaleString("en-IN")}` : "₹0"}
                            {job.salaryMax ? ` - ₹${job.salaryMax.toLocaleString("en-IN")}` : "+"}
                          </>
                        ) : (
                          "Competitive"
                        )}
                      </div>
                    </td>

                    {/* Skills */}
                    <td>
                      <div className="d-flex flex-wrap gap-1">
                        {job.requiredSkills?.slice(0, 3).map((skill, idx) => (
                          <span
                            key={idx}
                            className="badge bg-primary-subtle text-primary border border-primary-subtle"
                            style={{ fontSize: "10px" }}
                          >
                            {skill}
                          </span>
                        ))}
                        {job.requiredSkills?.length > 3 && (
                          <span className="badge bg-light text-muted border" style={{ fontSize: "10px" }}>
                            +{job.requiredSkills.length - 3}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Status */}
                    <td>{getStatusBadge(job.status)}</td>

                    {/* Created Date */}
                    <td>
                      <div className="small text-dark">
                        {new Date(job.createdAt).toLocaleDateString()}
                      </div>
                      <div className="text-muted" style={{ fontSize: "10px" }}>
                        by {job.createdBy?.firstName || "Team"}
                      </div>
                    </td>

                    {/* Actions */}
                    <td className="text-end pe-3">
                      <div className="btn-group btn-group-sm">
                        {/* Publish Action (for DRAFT) */}
                        {job.status === "DRAFT" && (
                          <button
                            type="button"
                            className="btn btn-outline-success"
                            onClick={() => handleOpenStatusModal(job, "publish")}
                            title="Publish Requisition"
                          >
                            <i className="bi bi-send-check" />
                          </button>
                        )}

                        {/* Close Action (for PUBLISHED) */}
                        {job.status === "PUBLISHED" && (
                          <button
                            type="button"
                            className="btn btn-outline-warning"
                            onClick={() => handleOpenStatusModal(job, "close")}
                            title="Close Requisition"
                          >
                            <i className="bi bi-x-circle" />
                          </button>
                        )}

                        {/* Reopen Action (for CLOSED) */}
                        {job.status === "CLOSED" && (
                          <button
                            type="button"
                            className="btn btn-outline-success"
                            onClick={() => handleOpenStatusModal(job, "reopen")}
                            title="Reopen Requisition"
                          >
                            <i className="bi bi-arrow-clockwise" />
                          </button>
                        )}

                        {/* Archive Action (for DRAFT or CLOSED) */}
                        {(job.status === "DRAFT" || job.status === "CLOSED") && (
                          <button
                            type="button"
                            className="btn btn-outline-secondary"
                            onClick={() => handleOpenStatusModal(job, "archive")}
                            title="Archive Requisition"
                          >
                            <i className="bi bi-archive" />
                          </button>
                        )}

                        {/* View Details */}
                        <button
                          type="button"
                          className="btn btn-outline-secondary"
                          onClick={() => handleOpenView(job)}
                          title="View Details"
                        >
                          <i className="bi bi-eye" />
                        </button>

                        {/* Edit (permitted for DRAFT, PUBLISHED, CLOSED) */}
                        {job.status !== "ARCHIVED" && (
                          <button
                            type="button"
                            className="btn btn-outline-primary"
                            onClick={() => handleOpenEdit(job)}
                            title="Edit Job"
                          >
                            <i className="bi bi-pencil" />
                          </button>
                        )}

                        {/* Delete (subject to business reference rules; only DRAFT or CLOSED) */}
                        {(job.status === "DRAFT" || job.status === "CLOSED") && (
                          <button
                            type="button"
                            className="btn btn-outline-danger"
                            onClick={() => handleOpenDelete(job)}
                            title="Delete Job"
                          >
                            <i className="bi bi-trash" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {pagination.total > 0 && (
          <div className="p-3 border-top d-flex flex-wrap align-items-center justify-content-between gap-3 bg-light-subtle">
            {/* Left: Showing Range */}
            <div className="text-muted small">
              Showing{" "}
              <strong className="text-dark">
                {(pagination.page - 1) * pagination.limit + 1}
              </strong>{" "}
              to{" "}
              <strong className="text-dark">
                {Math.min(pagination.page * pagination.limit, pagination.total)}
              </strong>{" "}
              of <strong className="text-dark">{pagination.total}</strong> requisitions
            </div>

            {/* Right: Per-Page Selector & Navigation Button Group */}
            <div className="d-flex flex-wrap align-items-center gap-3">
              {/* Rows Per Page Dropdown */}
              <div className="d-flex align-items-center gap-2">
                <span className="text-muted small text-nowrap">Per page:</span>
                <select
                  className="form-select form-select-sm"
                  style={{ width: "auto", minWidth: "75px" }}
                  value={pagination.limit}
                  onChange={(e) => handleLimitChange(Number(e.target.value))}
                  aria-label="Requisitions per page"
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
              </div>

              {/* Navigation Buttons */}
              <div className="btn-group btn-group-sm" role="group" aria-label="Job pagination">
                <button
                  type="button"
                  className="btn btn-outline-secondary d-inline-flex align-items-center gap-1"
                  disabled={pagination.page <= 1 || loading}
                  onClick={() => handlePageChange(pagination.page - 1)}
                  title="Previous page"
                >
                  <i className="bi bi-chevron-left" />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  className="btn btn-outline-secondary disabled fw-semibold text-dark px-3"
                  tabIndex="-1"
                  aria-disabled="true"
                >
                  Page {pagination.page} of {pagination.totalPages}
                </button>
                <button
                  type="button"
                  className="btn btn-outline-secondary d-inline-flex align-items-center gap-1"
                  disabled={pagination.page >= pagination.totalPages || loading}
                  onClick={() => handlePageChange(pagination.page + 1)}
                  title="Next page"
                >
                  <span>Next</span>
                  <i className="bi bi-chevron-right" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* MODAL 1: Create Job Requisition                                  */}
      {/* ================================================================= */}
      {showCreateModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-dialog-centered modal-lg">
            <div className="modal-content shadow border-0">
              <div className="modal-header border-bottom px-4 py-3">
                <h5 className="modal-title fw-bold">Post New Job Requisition</h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowCreateModal(false)}
                  disabled={isSubmitting}
                />
              </div>

              <form onSubmit={handleCreateSubmit} noValidate>
                <div className="modal-body p-4" style={{ maxHeight: "75vh", overflowY: "auto" }}>
                  <p className="text-muted small mb-3">
                    Configure your requisition details. Defaults to <strong>Draft</strong> status so you can review before publishing.
                  </p>

                  <div className="row g-3">
                    {/* Title */}
                    <div className="col-12">
                      <label className="form-label small fw-semibold text-dark">
                        Job Title <span className="text-danger">*</span>
                      </label>
                      <input
                        ref={firstInputRef}
                        type="text"
                        name="title"
                        className={`iq-form-control ${formErrors.title ? "is-invalid" : ""}`}
                        placeholder="e.g. Senior Full-Stack Engineer"
                        value={formData.title}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                      />
                      {formErrors.title && <div className="invalid-feedback small">{formErrors.title}</div>}
                    </div>

                    {/* Category & Department */}
                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold text-dark">
                        Job Category
                      </label>
                      <select
                        name="categoryId"
                        className={`iq-form-control ${formErrors.categoryId ? "is-invalid" : ""}`}
                        value={formData.categoryId || ""}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                      >
                        <option value="">Select Category (Optional)</option>
                        {categories.map((c) => (
                          <option key={c._id} value={c._id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                      {formErrors.categoryId && <div className="invalid-feedback small">{formErrors.categoryId}</div>}
                    </div>

                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold text-dark">
                        Department <span className="text-danger">*</span>
                      </label>
                      <select
                        name="department"
                        className={`iq-form-control ${formErrors.department ? "is-invalid" : ""}`}
                        value={formData.department}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                      >
                        <option value="">Select Department</option>
                        {COMMON_DEPARTMENTS.map((dept) => (
                          <option key={dept} value={dept}>
                            {dept}
                          </option>
                        ))}
                        {formData.department && !COMMON_DEPARTMENTS.includes(formData.department) && (
                          <option value={formData.department}>{formData.department}</option>
                        )}
                      </select>
                      {formErrors.department && <div className="invalid-feedback small">{formErrors.department}</div>}
                    </div>

                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold text-dark">Employment Type</label>
                      <select
                        name="employmentType"
                        className="iq-form-control"
                        value={formData.employmentType}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                      >
                        {EMPLOYMENT_TYPES.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Workplace Type & Location */}
                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold text-dark">Workplace Type</label>
                      <select
                        name="workplaceType"
                        className="iq-form-control"
                        value={formData.workplaceType}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                      >
                        {WORKPLACE_TYPES.map((w) => (
                          <option key={w.value} value={w.value}>
                            {w.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold text-dark">Location</label>
                      <input
                        type="text"
                        name="location"
                        className={`iq-form-control ${formErrors.location ? "is-invalid" : ""}`}
                        placeholder="e.g. San Francisco, CA / Remote"
                        value={formData.location}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                      />
                    </div>

                    {/* Experience Range */}
                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold text-dark">Min Experience (Years)</label>
                      <input
                        type="number"
                        name="experienceMin"
                        className={`iq-form-control ${formErrors.experienceMin ? "is-invalid" : ""}`}
                        placeholder="e.g. 2"
                        value={formData.experienceMin}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                      />
                      {formErrors.experienceMin && <div className="invalid-feedback small">{formErrors.experienceMin}</div>}
                    </div>

                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold text-dark">Max Experience (Years)</label>
                      <input
                        type="number"
                        name="experienceMax"
                        className={`iq-form-control ${formErrors.experienceMax ? "is-invalid" : ""}`}
                        placeholder="e.g. 5"
                        value={formData.experienceMax}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                      />
                      {formErrors.experienceMax && <div className="invalid-feedback small">{formErrors.experienceMax}</div>}
                    </div>

                    {/* Salary Range */}
                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold text-dark">Min Salary (₹)</label>
                      <input
                        type="number"
                        name="salaryMin"
                        className={`iq-form-control ${formErrors.salaryMin ? "is-invalid" : ""}`}
                        placeholder="e.g. 500000"
                        value={formData.salaryMin}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                      />
                      {formErrors.salaryMin && <div className="invalid-feedback small">{formErrors.salaryMin}</div>}
                    </div>

                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold text-dark">Max Salary (₹)</label>
                      <input
                        type="number"
                        name="salaryMax"
                        className={`iq-form-control ${formErrors.salaryMax ? "is-invalid" : ""}`}
                        placeholder="e.g. 1200000"
                        value={formData.salaryMax}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                      />
                      {formErrors.salaryMax && <div className="invalid-feedback small">{formErrors.salaryMax}</div>}
                    </div>

                    {/* Required Skills */}
                    <SkillTagInput
                      label="Required Skills"
                      skills={formData.requiredSkills}
                      onChange={(newSkills) => setFormData((prev) => ({ ...prev, requiredSkills: newSkills }))}
                      suggestions={availableSkills}
                      placeholder="e.g. React, Node.js, TypeScript..."
                      disabled={isSubmitting}
                      badgeVariant="primary"
                    />

                    {/* Preferred Skills */}
                    <SkillTagInput
                      label="Preferred Skills"
                      skills={formData.preferredSkills}
                      onChange={(newSkills) => setFormData((prev) => ({ ...prev, preferredSkills: newSkills }))}
                      suggestions={availableSkills}
                      placeholder="e.g. Docker, AWS, GraphQL..."
                      disabled={isSubmitting}
                      badgeVariant="secondary"
                    />

                    {/* Description */}
                    <div className="col-12">
                      <label className="form-label small fw-semibold text-dark">
                        Job Description <span className="text-danger">*</span>
                      </label>
                      <textarea
                        rows="4"
                        name="description"
                        className={`iq-form-control ${formErrors.description ? "is-invalid" : ""}`}
                        placeholder="e.g. We are seeking a talented engineer to lead full-stack platform development..."
                        value={formData.description}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                        style={{ height: "auto" }}
                      />
                      {formErrors.description && <div className="invalid-feedback small">{formErrors.description}</div>}
                    </div>

                    {/* Responsibilities */}
                    <div className="col-12">
                      <label className="form-label small fw-semibold text-dark">Key Responsibilities</label>
                      <textarea
                        rows="3"
                        name="responsibilities"
                        className="iq-form-control"
                        placeholder="e.g. Design robust APIs, maintain high unit test coverage, mentor peers..."
                        value={formData.responsibilities}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                        style={{ height: "auto" }}
                      />
                    </div>

                    {/* Requirements */}
                    <div className="col-12">
                      <label className="form-label small fw-semibold text-dark">Candidate Requirements</label>
                      <textarea
                        rows="3"
                        name="requirements"
                        className="iq-form-control"
                        placeholder="e.g. Bachelor's in CS or equivalent, 3+ years experience with React..."
                        value={formData.requirements}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                        style={{ height: "auto" }}
                      />
                    </div>

                    {/* Status */}
                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold text-dark">Initial Status</label>
                      <select
                        name="status"
                        className="iq-form-control"
                        value={formData.status}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                      >
                        {JOB_STATUSES.map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="modal-footer border-top bg-light px-4 py-3">
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm"
                    onClick={() => setShowCreateModal(false)}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="iq-btn iq-btn-primary btn-sm d-inline-flex align-items-center gap-2"
                    disabled={isSubmitting}
                  >
                    {isSubmitting && <span className="spinner-border spinner-border-sm" />}
                    <span>{formData.status === "PUBLISHED" ? "Publish Job" : "Save as Draft"}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 2: Edit Job Requisition                                    */}
      {/* ================================================================= */}
      {showEditModal && selectedJob && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-dialog-centered modal-lg">
            <div className="modal-content shadow border-0">
              <div className="modal-header border-bottom px-4 py-3">
                <h5 className="modal-title fw-bold">Edit Job Requisition</h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowEditModal(false)}
                  disabled={isSubmitting}
                />
              </div>

              <form onSubmit={handleEditSubmit} noValidate>
                <div className="modal-body p-4" style={{ maxHeight: "75vh", overflowY: "auto" }}>
                  <div className="row g-3">
                    <div className="col-12">
                      <label className="form-label small fw-semibold text-dark">
                        Job Title <span className="text-danger">*</span>
                      </label>
                      <input
                        type="text"
                        name="title"
                        className={`iq-form-control ${formErrors.title ? "is-invalid" : ""}`}
                        value={formData.title}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                      />
                      {formErrors.title && <div className="invalid-feedback small">{formErrors.title}</div>}
                    </div>

                    {/* Category & Department */}
                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold text-dark">
                        Job Category
                      </label>
                      <select
                        name="categoryId"
                        className={`iq-form-control ${formErrors.categoryId ? "is-invalid" : ""}`}
                        value={formData.categoryId || ""}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                      >
                        <option value="">Select Category (Optional)</option>
                        {categories.map((c) => (
                          <option key={c._id} value={c._id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                      {formErrors.categoryId && <div className="invalid-feedback small">{formErrors.categoryId}</div>}
                    </div>

                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold text-dark">
                        Department <span className="text-danger">*</span>
                      </label>
                      <select
                        name="department"
                        className={`iq-form-control ${formErrors.department ? "is-invalid" : ""}`}
                        value={formData.department}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                      >
                        <option value="">Select Department</option>
                        {COMMON_DEPARTMENTS.map((dept) => (
                          <option key={dept} value={dept}>
                            {dept}
                          </option>
                        ))}
                        {formData.department && !COMMON_DEPARTMENTS.includes(formData.department) && (
                          <option value={formData.department}>{formData.department}</option>
                        )}
                      </select>
                      {formErrors.department && <div className="invalid-feedback small">{formErrors.department}</div>}
                    </div>

                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold text-dark">Employment Type</label>
                      <select
                        name="employmentType"
                        className="iq-form-control"
                        value={formData.employmentType}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                      >
                        {EMPLOYMENT_TYPES.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold text-dark">Workplace Type</label>
                      <select
                        name="workplaceType"
                        className="iq-form-control"
                        value={formData.workplaceType}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                      >
                        {WORKPLACE_TYPES.map((w) => (
                          <option key={w.value} value={w.value}>
                            {w.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold text-dark">Location</label>
                      <input
                        type="text"
                        name="location"
                        className="iq-form-control"
                        value={formData.location}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                      />
                    </div>

                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold text-dark">Min Experience (Years)</label>
                      <input
                        type="number"
                        name="experienceMin"
                        className={`iq-form-control ${formErrors.experienceMin ? "is-invalid" : ""}`}
                        value={formData.experienceMin}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                      />
                      {formErrors.experienceMin && <div className="invalid-feedback small">{formErrors.experienceMin}</div>}
                    </div>

                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold text-dark">Max Experience (Years)</label>
                      <input
                        type="number"
                        name="experienceMax"
                        className={`iq-form-control ${formErrors.experienceMax ? "is-invalid" : ""}`}
                        value={formData.experienceMax}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                      />
                      {formErrors.experienceMax && <div className="invalid-feedback small">{formErrors.experienceMax}</div>}
                    </div>

                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold text-dark">Min Salary (₹)</label>
                      <input
                        type="number"
                        name="salaryMin"
                        className={`iq-form-control ${formErrors.salaryMin ? "is-invalid" : ""}`}
                        placeholder="e.g. 500000"
                        value={formData.salaryMin}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                      />
                    </div>

                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold text-dark">Max Salary (₹)</label>
                      <input
                        type="number"
                        name="salaryMax"
                        className={`iq-form-control ${formErrors.salaryMax ? "is-invalid" : ""}`}
                        placeholder="e.g. 1200000"
                        value={formData.salaryMax}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                      />
                      {formErrors.salaryMax && <div className="invalid-feedback small">{formErrors.salaryMax}</div>}
                    </div>

                    {/* Required Skills */}
                    <SkillTagInput
                      label="Required Skills"
                      skills={formData.requiredSkills}
                      onChange={(newSkills) => setFormData((prev) => ({ ...prev, requiredSkills: newSkills }))}
                      suggestions={availableSkills}
                      placeholder="e.g. React, Node.js, TypeScript..."
                      disabled={isSubmitting}
                      badgeVariant="primary"
                    />

                    {/* Preferred Skills */}
                    <SkillTagInput
                      label="Preferred Skills"
                      skills={formData.preferredSkills}
                      onChange={(newSkills) => setFormData((prev) => ({ ...prev, preferredSkills: newSkills }))}
                      suggestions={availableSkills}
                      placeholder="e.g. Docker, AWS, GraphQL..."
                      disabled={isSubmitting}
                      badgeVariant="secondary"
                    />

                    <div className="col-12">
                      <label className="form-label small fw-semibold text-dark">
                        Job Description <span className="text-danger">*</span>
                      </label>
                      <textarea
                        rows="4"
                        name="description"
                        className={`iq-form-control ${formErrors.description ? "is-invalid" : ""}`}
                        value={formData.description}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                        style={{ height: "auto" }}
                      />
                      {formErrors.description && <div className="invalid-feedback small">{formErrors.description}</div>}
                    </div>

                    <div className="col-12">
                      <label className="form-label small fw-semibold text-dark">Responsibilities</label>
                      <textarea
                        rows="3"
                        name="responsibilities"
                        className="iq-form-control"
                        value={formData.responsibilities}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                        style={{ height: "auto" }}
                      />
                    </div>

                    <div className="col-12">
                      <label className="form-label small fw-semibold text-dark">Requirements</label>
                      <textarea
                        rows="3"
                        name="requirements"
                        className="iq-form-control"
                        value={formData.requirements}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                        style={{ height: "auto" }}
                      />
                    </div>

                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold text-dark">Requisition Status</label>
                      <select
                        name="status"
                        className="iq-form-control"
                        value={formData.status}
                        onChange={handleInputChange}
                        disabled={isSubmitting}
                      >
                        {JOB_STATUSES.map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="modal-footer border-top bg-light px-4 py-3">
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm"
                    onClick={() => setShowEditModal(false)}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="iq-btn iq-btn-primary btn-sm d-inline-flex align-items-center gap-2"
                    disabled={isSubmitting}
                  >
                    {isSubmitting && <span className="spinner-border spinner-border-sm" />}
                    <span>Save Changes</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 3: View Job Details                                        */}
      {/* ================================================================= */}
      {showViewModal && selectedJob && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-dialog-centered modal-lg">
            <div className="modal-content shadow border-0">
              <div className="modal-header border-bottom px-4 py-3">
                <div>
                  <h5 className="modal-title fw-bold mb-1">{selectedJob.title}</h5>
                  <div className="d-flex align-items-center gap-2">
                    <span className="badge bg-light text-dark border small">{selectedJob.department}</span>
                    {selectedJob.categoryId?.name && (
                      <span className="badge bg-info-subtle text-info border border-info-subtle small">
                        {selectedJob.categoryId.name}
                      </span>
                    )}
                    <span>•</span>
                    <span className="text-muted small">{selectedJob.location} ({selectedJob.workplaceType})</span>
                    <span>•</span>
                    {getStatusBadge(selectedJob.status)}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowViewModal(false)}
                />
              </div>

              <div className="modal-body p-4" style={{ maxHeight: "75vh", overflowY: "auto" }}>
                {/* Meta Highlights Row */}
                <div className="row g-3 p-3 bg-light rounded-3 mb-4">
                  <div className="col-6 col-sm-3">
                    <span className="text-muted small d-block">Employment</span>
                    <span className="fw-semibold text-dark">{selectedJob.employmentType?.replace("_", " ")}</span>
                  </div>
                  <div className="col-6 col-sm-3">
                    <span className="text-muted small d-block">Experience</span>
                    <span className="fw-semibold text-dark">
                      {selectedJob.experienceMin || 0}{selectedJob.experienceMax ? ` - ${selectedJob.experienceMax}` : "+"} Years
                    </span>
                  </div>
                  <div className="col-6 col-sm-3">
                    <span className="text-muted small d-block">Compensation</span>
                    <span className="fw-semibold text-dark">
                      {selectedJob.salaryMin || selectedJob.salaryMax ? (
                        `₹${(selectedJob.salaryMin || 0).toLocaleString("en-IN")} - ₹${(selectedJob.salaryMax || 0).toLocaleString("en-IN")}`
                      ) : (
                        "Competitive"
                      )}
                    </span>
                  </div>
                  <div className="col-6 col-sm-3">
                    <span className="text-muted small d-block">Published</span>
                    <span className="fw-semibold text-dark">
                      {selectedJob.publishedAt ? new Date(selectedJob.publishedAt).toLocaleDateString() : "Unpublished"}
                    </span>
                  </div>
                </div>

                {/* Description */}
                <div className="mb-4">
                  <h6 className="fw-bold text-dark mb-2">Description</h6>
                  <p className="text-secondary small mb-0" style={{ whiteSpace: "pre-line" }}>
                    {selectedJob.description}
                  </p>
                </div>

                {/* Responsibilities */}
                {selectedJob.responsibilities && (
                  <div className="mb-4">
                    <h6 className="fw-bold text-dark mb-2">Key Responsibilities</h6>
                    <p className="text-secondary small mb-0" style={{ whiteSpace: "pre-line" }}>
                      {selectedJob.responsibilities}
                    </p>
                  </div>
                )}

                {/* Requirements */}
                {selectedJob.requirements && (
                  <div className="mb-4">
                    <h6 className="fw-bold text-dark mb-2">Requirements & Qualifications</h6>
                    <p className="text-secondary small mb-0" style={{ whiteSpace: "pre-line" }}>
                      {selectedJob.requirements}
                    </p>
                  </div>
                )}

                {/* Skills */}
                <div className="mb-4">
                  <h6 className="fw-bold text-dark mb-2">Required Skills</h6>
                  <div className="d-flex flex-wrap gap-2">
                    {selectedJob.requiredSkills?.length ? (
                      selectedJob.requiredSkills.map((skill, idx) => (
                        <span key={idx} className="badge bg-primary-subtle text-primary border border-primary-subtle px-2 py-1">
                          {skill}
                        </span>
                      ))
                    ) : (
                      <span className="text-muted small">No specific skills listed</span>
                    )}
                  </div>
                </div>

                {selectedJob.preferredSkills?.length > 0 && (
                  <div className="mb-4">
                    <h6 className="fw-bold text-dark mb-2">Preferred Skills</h6>
                    <div className="d-flex flex-wrap gap-2">
                      {selectedJob.preferredSkills.map((skill, idx) => (
                        <span key={idx} className="badge bg-light text-dark border px-2 py-1">
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Audit Meta */}
                <div className="border-top pt-3 text-muted small" style={{ fontSize: "11px" }}>
                  Posted by <strong>{selectedJob.createdBy?.firstName} {selectedJob.createdBy?.lastName}</strong> ({selectedJob.createdBy?.email}) on {new Date(selectedJob.createdAt).toLocaleString()}
                </div>
              </div>

              <div className="modal-footer border-top bg-light px-4 py-3 d-flex flex-wrap justify-content-between gap-2">
                <div className="d-flex flex-wrap align-items-center gap-2">
                  {selectedJob.status === "DRAFT" && (
                    <button
                      type="button"
                      className="btn btn-success btn-sm d-inline-flex align-items-center gap-1"
                      onClick={() => handleOpenStatusModal(selectedJob, "publish")}
                    >
                      <i className="bi bi-send-check" /> Publish Requisition
                    </button>
                  )}
                  {selectedJob.status === "PUBLISHED" && (
                    <button
                      type="button"
                      className="btn btn-warning btn-sm d-inline-flex align-items-center gap-1"
                      onClick={() => handleOpenStatusModal(selectedJob, "close")}
                    >
                      <i className="bi bi-x-circle" /> Close Requisition
                    </button>
                  )}
                  {selectedJob.status === "CLOSED" && (
                    <button
                      type="button"
                      className="btn btn-success btn-sm d-inline-flex align-items-center gap-1"
                      onClick={() => handleOpenStatusModal(selectedJob, "reopen")}
                    >
                      <i className="bi bi-arrow-clockwise" /> Reopen Requisition
                    </button>
                  )}
                  {(selectedJob.status === "DRAFT" || selectedJob.status === "CLOSED") && (
                    <button
                      type="button"
                      className="btn btn-outline-secondary btn-sm d-inline-flex align-items-center gap-1"
                      onClick={() => handleOpenStatusModal(selectedJob, "archive")}
                    >
                      <i className="bi bi-archive" /> Archive
                    </button>
                  )}
                  {selectedJob.status === "ARCHIVED" && (
                    <span className="badge bg-secondary-subtle text-secondary border small px-2 py-1">
                      <i className="bi bi-lock me-1" /> Requisition is locked & archived
                    </span>
                  )}
                </div>

                <div className="d-flex align-items-center gap-2">
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm"
                    onClick={() => setShowViewModal(false)}
                  >
                    Close
                  </button>
                  {selectedJob.status !== "ARCHIVED" && (
                    <button
                      type="button"
                      className="iq-btn iq-btn-primary btn-sm d-inline-flex align-items-center gap-1"
                      onClick={() => {
                        setShowViewModal(false);
                        handleOpenEdit(selectedJob);
                      }}
                    >
                      <i className="bi bi-pencil" /> Edit Job
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 4: Delete Confirmation                                     */}
      {/* ================================================================= */}
      {showDeleteModal && selectedJob && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-dialog-centered modal-sm">
            <div className="modal-content shadow border-0">
              <div className="modal-header border-bottom px-4 py-3">
                <h5 className="modal-title fw-bold text-danger">Delete Requisition</h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowDeleteModal(false)}
                  disabled={isSubmitting}
                />
              </div>

              <div className="modal-body p-4 text-center">
                <div className="text-danger mb-3" style={{ fontSize: "2.5rem" }}>
                  <i className="bi bi-exclamation-triangle" />
                </div>
                <h6 className="fw-bold text-dark">Are you sure?</h6>
                <p className="text-muted small mb-0">
                  You are about to delete <strong>{selectedJob.title}</strong>. This action cannot be undone.
                </p>
              </div>

              <div className="modal-footer border-top bg-light px-4 py-3 justify-content-center">
                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm"
                  onClick={() => setShowDeleteModal(false)}
                  disabled={isSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm d-inline-flex align-items-center gap-2"
                  onClick={handleConfirmDelete}
                  disabled={isSubmitting}
                >
                  {isSubmitting && <span className="spinner-border spinner-border-sm" />}
                  <span>Delete Requisition</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 5: Status Change Confirmation                              */}
      {/* ================================================================= */}
      {showStatusConfirmModal && selectedJob && statusActionConfig && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content shadow border-0">
              <div className="modal-header border-bottom px-4 py-3">
                <h5 className="modal-title fw-bold d-flex align-items-center gap-2">
                  <i className={`bi ${statusActionConfig.icon || "bi-info-circle"} text-${statusActionConfig.variant || "primary"}`} />
                  {statusActionConfig.title}
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowStatusConfirmModal(false)}
                  disabled={isSubmitting}
                />
              </div>

              <div className="modal-body p-4">
                <p className="text-dark mb-3">{statusActionConfig.message}</p>
                <div className="p-3 bg-light rounded-3 small border">
                  <div className="mb-1"><strong>Position:</strong> {selectedJob.title}</div>
                  <div className="mb-1"><strong>Department:</strong> {selectedJob.department || "General"}</div>
                  <div className="d-flex align-items-center gap-2 mt-2">
                    <span className="text-muted">Transition:</span>
                    {getStatusBadge(selectedJob.status)}
                    <i className="bi bi-arrow-right text-muted" />
                    {getStatusBadge(statusActionConfig.targetStatus)}
                  </div>
                </div>
              </div>

              <div className="modal-footer border-top bg-light px-4 py-3">
                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm"
                  onClick={() => setShowStatusConfirmModal(false)}
                  disabled={isSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${statusActionConfig.confirmButtonClass || "btn-primary"} d-inline-flex align-items-center gap-2`}
                  onClick={handleConfirmStatusChange}
                  disabled={isSubmitting}
                >
                  {isSubmitting && <span className="spinner-border spinner-border-sm" />}
                  <span>{statusActionConfig.confirmButtonText || "Confirm"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
