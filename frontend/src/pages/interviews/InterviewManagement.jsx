import { useState, useEffect, useCallback, useMemo } from "react";
import { useSearchParams, Link } from "react-router-dom";
import usePageTitle from "../../hooks/usePageTitle";
import { useToast } from "../../hooks/useToast";
import {
  getCompanyInterviews,
  scheduleInterview,
  getInterviewById,
  updateInterview,
  getEligibleApplications,
  assignInterviewers,
  removeInterviewer,
  rescheduleInterview,
  cancelInterview,
  getInterviewHistory,
  sendInterviewNotification,
  sendInterviewReminder,
  getInterviewsCalendar,
} from "../../services/interviewService";
import {
  getInterviewers,
  getAvailableInterviewers,
  getInterviewerSchedule,
} from "../../services/interviewerService";
import { getJobs } from "../../services/jobService";
import EvaluationSummaryModal from "../../components/evaluations/EvaluationSummaryModal";
import RecordingSessionModal from "../../components/recordings/RecordingSessionModal";
import InterviewSummaryModal from "../../components/interviews/InterviewSummaryModal";

const INITIAL_SCHEDULE_FORM = {
  applicationId: "",
  title: "",
  description: "",
  interviewType: "ONLINE",
  scheduledAt: "",
  duration: 45,
  timezone: "Asia/Kolkata",
  meetingLink: "",
  location: "",
  interviewers: [],
  instructions: "",
};

export default function InterviewManagement({ embedded = false }) {
  usePageTitle(embedded ? null : "Interview Management & Scheduling");
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  // Listing state
  const [interviews, setInterviews] = useState([]);
  const [stats, setStats] = useState({
    total: 0,
    scheduled: 0,
    inProgress: 0,
    completed: 0,
    cancelled: 0,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [jobIdFilter, setJobIdFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("scheduledAt");
  const [sortOrder, setSortOrder] = useState("asc");
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  });

  // Calendar View states
  const [viewMode, setViewMode] = useState("list"); // "list" | "calendar"
  const [calendarDate, setCalendarDate] = useState(new Date());
  const [calendarEvents, setCalendarEvents] = useState([]);
  const [calendarGrouped, setCalendarGrouped] = useState({});
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [selectedCalendarDay, setSelectedCalendarDay] = useState(() => {
    const today = new Date();
    return today.toISOString().split("T")[0];
  });

  // Reference data for modals
  const [eligibleApps, setEligibleApps] = useState([]);
  const [availableInterviewers, setAvailableInterviewers] = useState([]);
  const [companyJobs, setCompanyJobs] = useState([]);
  const [loadingRefs, setLoadingRefs] = useState(false);

  // Modal states
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [selectedInterview, setSelectedInterview] = useState(null);
  const [scheduleForm, setScheduleForm] = useState(INITIAL_SCHEDULE_FORM);
  const [editForm, setEditForm] = useState({});
  const [formErrors, setFormErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [openActionId, setOpenActionId] = useState(null);
  const [selectedSummaryAppId, setSelectedSummaryAppId] = useState(null);
  const [showEvaluationSummary, setShowEvaluationSummary] = useState(false);
  const [selectedRecordingInterviewId, setSelectedRecordingInterviewId] = useState(null);
  const [showRecordingModal, setShowRecordingModal] = useState(false);
  const [selectedSummaryInterview, setSelectedSummaryInterview] = useState(null);
  const [showAiSummaryModal, setShowAiSummaryModal] = useState(false);

  // Close row action dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (!e.target.closest(".interview-action-dropdown")) {
        setOpenActionId(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Module B: Interviewer Availability & Scheduling states
  const [interviewerSearch, setInterviewerSearch] = useState("");
  const [availabilityMap, setAvailabilityMap] = useState({});
  const [loadingAvailability, setLoadingAvailability] = useState(false);
  const [selectedInterviewerForSchedule, setSelectedInterviewerForSchedule] = useState(null);
  const [interviewerScheduleData, setInterviewerScheduleData] = useState(null);
  const [loadingSchedule, setLoadingSchedule] = useState(false);
  const [showInterviewerScheduleModal, setShowInterviewerScheduleModal] = useState(false);
  const [assigningInterviewerId, setAssigningInterviewerId] = useState("");
  const [assigningLoading, setAssigningLoading] = useState(false);
  const [removingInterviewerId, setRemovingInterviewerId] = useState(null);

  // Module C: Rescheduling, Cancellation & Audit History states
  const [showRescheduleModal, setShowRescheduleModal] = useState(false);
  const [rescheduleInterviewTarget, setRescheduleInterviewTarget] = useState(null);
  const [rescheduleForm, setRescheduleForm] = useState({
    scheduledAt: "",
    duration: 45,
    timezone: "Asia/Kolkata",
    interviewType: "ONLINE",
    meetingLink: "",
    location: "",
    instructions: "",
    rescheduleReason: "",
  });
  const [reschedulingLoading, setReschedulingLoading] = useState(false);
  const [rescheduleError, setRescheduleError] = useState("");

  const [showCancelModal, setShowCancelModal] = useState(false);
  const [interviewToCancel, setInterviewToCancel] = useState(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancellingLoading, setCancellingLoading] = useState(false);
  const [cancelError, setCancelError] = useState("");

  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [selectedInterviewForHistory, setSelectedInterviewForHistory] = useState(null);
  const [historyData, setHistoryData] = useState(null);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Fetch interviews list
  const fetchInterviews = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getCompanyInterviews({
        page,
        limit,
        search: search.trim() || undefined,
        status: statusFilter,
        interviewType: typeFilter,
        jobId: jobIdFilter !== "ALL" ? jobIdFilter : undefined,
        sortBy,
        sortOrder,
      });

      if (res.success) {
        setInterviews(res.data.interviews || []);
        setPagination(
          res.data.pagination || {
            total: 0,
            page: 1,
            limit: 10,
            totalPages: 1,
            hasNextPage: false,
            hasPrevPage: false,
          }
        );
        if (res.data.stats) {
          setStats(res.data.stats);
        }
      }
    } catch (err) {
      showToast(err.response?.data?.message || "Failed to load interviews", "error");
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, statusFilter, typeFilter, jobIdFilter, sortBy, sortOrder, showToast]);

  useEffect(() => {
    fetchInterviews();
  }, [fetchInterviews]);

  // Fetch calendar interviews for the selected month
  const fetchCalendarData = useCallback(async (targetDate) => {
    setCalendarLoading(true);
    try {
      const d = targetDate || calendarDate;
      const res = await getInterviewsCalendar({
        month: d.getMonth() + 1,
        year: d.getFullYear(),
        jobId: jobIdFilter !== "ALL" ? jobIdFilter : undefined,
      });

      if (res.success) {
        setCalendarEvents(res.data.events || []);
        setCalendarGrouped(res.data.groupedByDate || {});
      }
    } catch (err) {
      console.error("Failed to load calendar interviews:", err);
    } finally {
      setCalendarLoading(false);
    }
  }, [calendarDate, jobIdFilter]);

  useEffect(() => {
    if (viewMode === "calendar") {
      fetchCalendarData(calendarDate);
    }
  }, [viewMode, calendarDate, jobIdFilter, fetchCalendarData]);

  const handlePrevMonth = () => {
    setCalendarDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCalendarDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const handleGoToday = () => {
    const today = new Date();
    setCalendarDate(today);
    setSelectedCalendarDay(today.toISOString().split("T")[0]);
  };

  // Load supporting reference data (interviewers, jobs, eligible candidates)
  const loadReferenceData = useCallback(async () => {
    setLoadingRefs(true);
    try {
      const [appsRes, interviewersRes, jobsRes] = await Promise.all([
        getEligibleApplications(),
        getInterviewers({ limit: 100, status: "ACTIVE" }),
        getJobs({ limit: 100 }),
      ]);

      if (appsRes.success) {
        setEligibleApps(appsRes.data.applications || []);
      }
      if (interviewersRes.success) {
        setAvailableInterviewers(interviewersRes.data.interviewers || []);
      }
      if (jobsRes.success) {
        setCompanyJobs(jobsRes.data.jobs || []);
      }
    } catch (err) {
      console.error("Failed to load reference data:", err);
    } finally {
      setLoadingRefs(false);
    }
  }, []);

  useEffect(() => {
    loadReferenceData();
  }, [loadReferenceData]);

  // Slot availability check
  const fetchAvailabilityForSlot = useCallback(
    async (scheduledAt, duration, excludeInterviewId = null) => {
      if (!scheduledAt) return;
      const parsed = new Date(scheduledAt);
      if (isNaN(parsed.getTime())) return;

      setLoadingAvailability(true);
      try {
        const res = await getAvailableInterviewers({
          scheduledAt: parsed.toISOString(),
          duration: Number(duration) || 45,
          excludeInterviewId: excludeInterviewId || undefined,
        });

        if (res.success && Array.isArray(res.data?.interviewers)) {
          const map = {};
          for (const int of res.data.interviewers) {
            map[int._id] = {
              isAvailable: int.isAvailable,
              conflicts: int.conflicts || [],
              conflictMessage: int.conflictMessage,
            };
          }
          setAvailabilityMap(map);
        }
      } catch (err) {
        console.error("Availability check failed:", err);
      } finally {
        setLoadingAvailability(false);
      }
    },
    []
  );

  // Re-check availability when scheduling time/duration changes
  useEffect(() => {
    if (showScheduleModal && scheduleForm.scheduledAt) {
      const timer = setTimeout(() => {
        fetchAvailabilityForSlot(scheduleForm.scheduledAt, scheduleForm.duration);
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [showScheduleModal, scheduleForm.scheduledAt, scheduleForm.duration, fetchAvailabilityForSlot]);

  // Re-check availability when editing time/duration
  useEffect(() => {
    if (showEditModal && editForm.scheduledAt && editForm._id) {
      const timer = setTimeout(() => {
        fetchAvailabilityForSlot(editForm.scheduledAt, editForm.duration, editForm._id);
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [showEditModal, editForm.scheduledAt, editForm.duration, editForm._id, fetchAvailabilityForSlot]);

  // Re-check availability when rescheduling time/duration (Module C)
  useEffect(() => {
    if (showRescheduleModal && rescheduleForm.scheduledAt && rescheduleInterviewTarget?._id) {
      const timer = setTimeout(() => {
        fetchAvailabilityForSlot(
          rescheduleForm.scheduledAt,
          rescheduleForm.duration,
          rescheduleInterviewTarget._id
        );
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [
    showRescheduleModal,
    rescheduleForm.scheduledAt,
    rescheduleForm.duration,
    rescheduleInterviewTarget?._id,
    fetchAvailabilityForSlot,
  ]);

  // View interviewer schedule
  const handleOpenInterviewerSchedule = async (interviewer) => {
    setSelectedInterviewerForSchedule(interviewer);
    setShowInterviewerScheduleModal(true);
    setLoadingSchedule(true);
    try {
      const res = await getInterviewerSchedule(interviewer._id);
      if (res.success) {
        setInterviewerScheduleData(res.data);
      }
    } catch (err) {
      showToast(err.response?.data?.message || "Failed to load interviewer schedule", "error");
    } finally {
      setLoadingSchedule(false);
    }
  };

  // Assign interviewer to currently inspected interview
  const handleAssignInterviewer = async () => {
    if (!assigningInterviewerId || !selectedInterview) return;
    setAssigningLoading(true);
    try {
      const res = await assignInterviewers(selectedInterview._id, {
        interviewerId: assigningInterviewerId,
      });
      if (res.success) {
        showToast("Interviewer assigned successfully!", "success");
        setSelectedInterview(res.data.interview);
        setAssigningInterviewerId("");
        fetchInterviews();
      }
    } catch (err) {
      const msg = err.response?.data?.message || "Failed to assign interviewer";
      showToast(msg, "error");
    } finally {
      setAssigningLoading(false);
    }
  };

  // Remove interviewer from currently inspected interview
  const handleRemoveInterviewer = async (interviewerId) => {
    if (!selectedInterview) return;
    const ok = window.confirm("Are you sure you want to remove this interviewer from the interview panel?");
    if (!ok) return;

    setRemovingInterviewerId(interviewerId);
    try {
      const res = await removeInterviewer(selectedInterview._id, interviewerId);
      if (res.success) {
        showToast("Interviewer removed successfully", "success");
        setSelectedInterview(res.data.interview);
        fetchInterviews();
      }
    } catch (err) {
      showToast(err.response?.data?.message || "Failed to remove interviewer", "error");
    } finally {
      setRemovingInterviewerId(null);
    }
  };

  // Auto-open schedule modal if URL has ?action=schedule
  useEffect(() => {
    const action = searchParams.get("action");
    const prefillAppId = searchParams.get("applicationId");
    if (action === "schedule") {
      setShowScheduleModal(true);
      if (prefillAppId) {
        setScheduleForm((prev) => ({ ...prev, applicationId: prefillAppId }));
      }
      searchParams.delete("action");
      searchParams.delete("applicationId");
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // Calculate default min scheduledAt (now + 5 minutes formatted as YYYY-MM-DDTHH:mm)
  const minScheduledAt = useMemo(() => {
    const d = new Date(Date.now() + 5 * 60000);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  }, []);

  // Selected application display info
  const selectedAppInfo = useMemo(() => {
    if (!scheduleForm.applicationId) return null;
    return eligibleApps.find((a) => a._id === scheduleForm.applicationId) || null;
  }, [scheduleForm.applicationId, eligibleApps]);

  // Form input handlers for Scheduling
  const handleScheduleInputChange = (e) => {
    const { name, value } = e.target;
    setScheduleForm((prev) => {
      const next = { ...prev, [name]: value };
      // Auto-set suggested title when application is selected
      if (name === "applicationId" && !prev.title) {
        const found = eligibleApps.find((a) => a._id === value);
        if (found) {
          next.title = `Technical Interview - ${found.jobId?.title || "Requisition"}`;
        }
      }
      return next;
    });

    if (formErrors[name]) {
      setFormErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

  const toggleInterviewerSelection = (interviewerId) => {
    setScheduleForm((prev) => {
      const exists = prev.interviewers.includes(interviewerId);
      const updated = exists
        ? prev.interviewers.filter((id) => id !== interviewerId)
        : [...prev.interviewers, interviewerId];
      return { ...prev, interviewers: updated };
    });
  };

  // Validate Schedule Form
  const validateSchedule = () => {
    const errors = {};
    if (!scheduleForm.applicationId) {
      errors.applicationId = "Please select a candidate application";
    }
    if (!scheduleForm.title?.trim() || scheduleForm.title.trim().length < 2) {
      errors.title = "Title must be at least 2 characters";
    }
    if (!scheduleForm.scheduledAt) {
      errors.scheduledAt = "Please select interview date and time";
    } else {
      const scheduledTime = new Date(scheduleForm.scheduledAt).getTime();
      if (scheduledTime < Date.now()) {
        errors.scheduledAt = "Scheduled time must be in the future";
      }
    }
    if (scheduleForm.interviewType === "IN_PERSON" && !scheduleForm.location?.trim()) {
      errors.location = "Physical location is required for in-person interviews";
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Submit Schedule Form
  const handleScheduleSubmit = async (e) => {
    e.preventDefault();
    if (!validateSchedule()) return;

    setSubmitting(true);
    try {
      const res = await scheduleInterview({
        applicationId: scheduleForm.applicationId,
        title: scheduleForm.title.trim(),
        description: scheduleForm.description.trim(),
        interviewType: scheduleForm.interviewType,
        scheduledAt: new Date(scheduleForm.scheduledAt).toISOString(),
        duration: Number(scheduleForm.duration),
        timezone: scheduleForm.timezone,
        meetingLink:
          scheduleForm.interviewType === "ONLINE" && scheduleForm.meetingLink?.trim()
            ? scheduleForm.meetingLink.trim()
            : null,
        location: scheduleForm.interviewType === "IN_PERSON" ? scheduleForm.location.trim() : null,
        interviewers: scheduleForm.interviewers,
        instructions: scheduleForm.instructions.trim(),
      });

      if (res.success) {
        showToast("Interview scheduled successfully! Notifications have been dispatched.", "success");
        setShowScheduleModal(false);
        setScheduleForm(INITIAL_SCHEDULE_FORM);
        fetchInterviews();
        loadReferenceData();
        window.dispatchEvent(new CustomEvent("interviqo:notification-refresh"));
        window.dispatchEvent(new CustomEvent("interviqo:interview-updated"));
      }
    } catch (err) {
      showToast(err.response?.data?.message || "Failed to schedule interview", "error");
    } finally {
      setSubmitting(false);
    }
  };

  // Open Details Modal
  const handleOpenDetails = async (interview) => {
    setSelectedInterview(interview);
    setShowDetailsModal(true);
    try {
      const res = await getInterviewById(interview._id);
      if (res.success) {
        setSelectedInterview(res.data.interview);
      }
    } catch (err) {
      console.error("Failed to load interview details:", err);
    }
  };

  // Open Edit / Reschedule Modal
  const handleOpenEdit = (interview) => {
    setSelectedInterview(interview);
    const localDate = new Date(interview.scheduledAt);
    localDate.setMinutes(localDate.getMinutes() - localDate.getTimezoneOffset());

    setEditForm({
      title: interview.title || "",
      description: interview.description || "",
      interviewType: interview.interviewType || "ONLINE",
      scheduledAt: localDate.toISOString().slice(0, 16),
      duration: interview.duration || 45,
      timezone: interview.timezone || "Asia/Kolkata",
      meetingLink: interview.meetingLink || "",
      location: interview.location || "",
      interviewers: interview.interviewers?.map((i) => (typeof i === "object" ? i._id : i)) || [],
      instructions: interview.instructions || "",
      status: interview.status || "SCHEDULED",
      note: "",
    });
    setFormErrors({});
    setShowEditModal(true);
  };

  // Submit Edit Form
  const handleEditSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        title: editForm.title.trim(),
        description: editForm.description.trim(),
        interviewType: editForm.interviewType,
        scheduledAt: new Date(editForm.scheduledAt).toISOString(),
        duration: Number(editForm.duration),
        timezone: editForm.timezone,
        meetingLink:
          editForm.interviewType === "ONLINE" && editForm.meetingLink?.trim()
            ? editForm.meetingLink.trim()
            : null,
        location: editForm.interviewType === "IN_PERSON" ? editForm.location.trim() : null,
        interviewers: editForm.interviewers,
        instructions: editForm.instructions.trim(),
        status: editForm.status,
        note: editForm.note.trim() || undefined,
      };

      const res = await updateInterview(selectedInterview._id, payload);
      if (res.success) {
        showToast("Interview updated successfully", "success");
        setShowEditModal(false);
        fetchInterviews();
        window.dispatchEvent(new CustomEvent("interviqo:notification-refresh"));
        window.dispatchEvent(new CustomEvent("interviqo:interview-updated"));
      }
    } catch (err) {
      showToast(err.response?.data?.message || "Failed to update interview", "error");
    } finally {
      setSubmitting(false);
    }
  };

  // Quick Status Actions
  const handleQuickStatusChange = async (interview, newStatus) => {
    try {
      const res = await updateInterview(interview._id, {
        status: newStatus,
        note: `Status changed to ${newStatus}`,
      });
      if (res.success) {
        showToast(`Interview marked as ${newStatus}`, "success");
        fetchInterviews();
        window.dispatchEvent(new CustomEvent("interviqo:notification-refresh"));
        window.dispatchEvent(new CustomEvent("interviqo:interview-updated"));
      }
    } catch (err) {
      showToast(err.response?.data?.message || `Failed to change status to ${newStatus}`, "error");
    }
  };

  // Module C: Open Reschedule Modal
  const handleOpenReschedule = (interview) => {
    setRescheduleInterviewTarget(interview);
    const localDate = new Date(interview.scheduledAt);
    localDate.setMinutes(localDate.getMinutes() - localDate.getTimezoneOffset());

    setRescheduleForm({
      scheduledAt: localDate.toISOString().slice(0, 16),
      duration: interview.duration || 45,
      timezone: interview.timezone || "Asia/Kolkata",
      interviewType: interview.interviewType || "ONLINE",
      meetingLink: interview.meetingLink || "",
      location: interview.location || "",
      instructions: interview.instructions || "",
      rescheduleReason: "",
    });
    setRescheduleError("");
    setShowRescheduleModal(true);
  };

  // Module C: Submit Reschedule Form
  const handleRescheduleSubmit = async (e) => {
    e.preventDefault();
    if (!rescheduleInterviewTarget) return;

    if (!rescheduleForm.scheduledAt) {
      setRescheduleError("Please select a new date and time");
      return;
    }
    const chosenDate = new Date(rescheduleForm.scheduledAt);
    if (chosenDate.getTime() < Date.now() - 60000) {
      setRescheduleError("Cannot reschedule interview to a past date/time");
      return;
    }
    if (rescheduleForm.interviewType === "IN_PERSON" && !rescheduleForm.location?.trim()) {
      setRescheduleError("Location is required for in-person interviews");
      return;
    }

    setReschedulingLoading(true);
    setRescheduleError("");
    try {
      const payload = {
        scheduledAt: chosenDate.toISOString(),
        duration: Number(rescheduleForm.duration),
        timezone: rescheduleForm.timezone,
        interviewType: rescheduleForm.interviewType,
        meetingLink:
          rescheduleForm.interviewType === "ONLINE" && rescheduleForm.meetingLink?.trim()
            ? rescheduleForm.meetingLink.trim()
            : null,
        location:
          rescheduleForm.interviewType === "IN_PERSON" ? rescheduleForm.location.trim() : null,
        instructions: rescheduleForm.instructions?.trim() || "",
        rescheduleReason: rescheduleForm.rescheduleReason?.trim() || "",
      };

      const res = await rescheduleInterview(rescheduleInterviewTarget._id, payload);
      if (res.success) {
        showToast("Interview rescheduled successfully. Notifications sent.", "success");
        setShowRescheduleModal(false);
        setRescheduleInterviewTarget(null);
        fetchInterviews();
        window.dispatchEvent(new CustomEvent("interviqo:notification-refresh"));
        window.dispatchEvent(new CustomEvent("interviqo:interview-updated"));
        if (showDetailsModal && selectedInterview?._id === rescheduleInterviewTarget._id) {
          handleOpenDetails(res.data.interview);
        }
      }
    } catch (err) {
      const errMsg =
        err.response?.data?.message || "Failed to reschedule interview. Check conflict status.";
      setRescheduleError(errMsg);
      showToast(errMsg, "error");
    } finally {
      setReschedulingLoading(false);
    }
  };

  // Module C: Open Cancel Modal
  const handleOpenCancel = (interview) => {
    setInterviewToCancel(interview);
    setCancelReason("");
    setCancelError("");
    setShowCancelModal(true);
  };

  // Module C: Submit Cancellation Form
  const handleCancelSubmit = async (e) => {
    e.preventDefault();
    if (!interviewToCancel) return;

    const trimmedReason = cancelReason.trim();
    if (!trimmedReason || trimmedReason.length < 3) {
      setCancelError("Cancellation reason is mandatory and must be at least 3 characters");
      return;
    }

    setCancellingLoading(true);
    setCancelError("");
    try {
      const res = await cancelInterview(interviewToCancel._id, {
        cancellationReason: trimmedReason,
      });
      if (res.success) {
        showToast("Interview cancelled and assigned interviewer slots released.", "success");
        setShowCancelModal(false);
        setInterviewToCancel(null);
        setCancelReason("");
        fetchInterviews();
        window.dispatchEvent(new CustomEvent("interviqo:notification-refresh"));
        window.dispatchEvent(new CustomEvent("interviqo:interview-updated"));
        if (showDetailsModal && selectedInterview?._id === interviewToCancel._id) {
          setShowDetailsModal(false);
        }
      }
    } catch (err) {
      const errMsg = err.response?.data?.message || "Failed to cancel interview";
      setCancelError(errMsg);
      showToast(errMsg, "error");
    } finally {
      setCancellingLoading(false);
    }
  };

  // Module C: Open Audit History Timeline
  const handleOpenHistory = async (interview) => {
    setSelectedInterviewForHistory(interview);
    setShowHistoryModal(true);
    setLoadingHistory(true);
    setHistoryData(null);
    try {
      const res = await getInterviewHistory(interview._id);
      if (res.success) {
        setHistoryData(res.data);
      }
    } catch (err) {
      showToast(err.response?.data?.message || "Failed to load interview history", "error");
    } finally {
      setLoadingHistory(false);
    }
  };

  // Module D: Manual Send Interview Notification
  const handleSendNotification = async (interview) => {
    try {
      const res = await sendInterviewNotification(interview._id);
      if (res.success) {
        showToast("Interview notification emails & in-app alerts dispatched successfully", "success");
      }
    } catch (err) {
      showToast(err.response?.data?.message || "Failed to send interview notification", "error");
    }
  };

  // Module D: Manual Send Interview Reminder
  const handleSendReminder = async (interview) => {
    try {
      const res = await sendInterviewReminder(interview._id);
      if (res.success) {
        showToast("Interview reminder emails & in-app alerts dispatched successfully", "success");
      }
    } catch (err) {
      showToast(err.response?.data?.message || "Failed to trigger interview reminder", "error");
    }
  };

  // Calendar weeks matrix calculation
  const calendarWeeks = useMemo(() => {
    const calendarYear = calendarDate.getFullYear();
    const calendarMonth = calendarDate.getMonth();
    const firstDayOfWeek = new Date(calendarYear, calendarMonth, 1).getDay();
    const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();

    const weeks = [];
    let currentWeek = [];

    for (let i = 0; i < firstDayOfWeek; i++) {
      currentWeek.push(null);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dayStr = `${calendarYear}-${String(calendarMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      currentWeek.push({ day, dayStr });
      if (currentWeek.length === 7) {
        weeks.push(currentWeek);
        currentWeek = [];
      }
    }

    if (currentWeek.length > 0) {
      while (currentWeek.length < 7) {
        currentWeek.push(null);
      }
      weeks.push(currentWeek);
    }

    return weeks;
  }, [calendarDate]);

  // Interviews for currently selected calendar day filtered by current search & status
  const selectedDayInterviews = useMemo(() => {
    const list = calendarGrouped[selectedCalendarDay] || [];
    return list.filter((item) => {
      if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
      if (typeFilter !== "ALL" && item.interviewType !== typeFilter) return false;
      if (jobIdFilter !== "ALL" && (item.jobId?._id !== jobIdFilter && item.jobId !== jobIdFilter)) return false;
      if (search.trim()) {
        const term = search.toLowerCase();
        const candName = `${item.candidateId?.firstName || ""} ${item.candidateId?.lastName || ""}`.toLowerCase();
        const candEmail = (item.candidateId?.email || "").toLowerCase();
        const title = (item.title || "").toLowerCase();
        const jobTitle = (item.jobId?.title || "").toLowerCase();
        if (!candName.includes(term) && !candEmail.includes(term) && !title.includes(term) && !jobTitle.includes(term)) {
          return false;
        }
      }
      return true;
    });
  }, [calendarGrouped, selectedCalendarDay, statusFilter, typeFilter, jobIdFilter, search]);

  return (
    <div className={embedded ? "" : "iq-page-content"}>
      {/* Header Banner */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div>
          <h1 className="h4 fw-bold mb-1 text-dark">Interview Management & Scheduling</h1>
          <p className="text-muted small mb-0">
            Coordinate technical assessments, assign panel interviewers, and manage recruitment schedules.
          </p>
        </div>

        <div className="d-flex align-items-center gap-2">
          <div className="btn-group btn-group-sm" role="group" aria-label="View switch">
            <button
              type="button"
              className={`btn d-inline-flex align-items-center gap-1 ${
                viewMode === "list" ? "btn-primary text-white" : "btn-outline-secondary"
              }`}
              onClick={() => setViewMode("list")}
            >
              <i className="bi bi-list-ul" />
              <span>List</span>
            </button>
            <button
              type="button"
              className={`btn d-inline-flex align-items-center gap-1 ${
                viewMode === "calendar" ? "btn-primary text-white" : "btn-outline-secondary"
              }`}
              onClick={() => {
                setViewMode("calendar");
                fetchCalendarData(calendarDate);
              }}
            >
              <i className="bi bi-calendar3" />
              <span>Calendar</span>
            </button>
          </div>

          <button
            type="button"
            className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-2"
            onClick={() => {
              fetchInterviews();
              fetchCalendarData(calendarDate);
              loadReferenceData();
            }}
          >
            <i className="bi bi-arrow-clockwise" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            className="iq-btn iq-btn-primary btn-sm d-inline-flex align-items-center gap-2"
            onClick={() => {
              setScheduleForm(INITIAL_SCHEDULE_FORM);
              setFormErrors({});
              setShowScheduleModal(true);
            }}
          >
            <i className="bi bi-calendar-plus" />
            <span>Schedule Interview</span>
          </button>
        </div>
      </div>

      {/* 4 Stat Overview Widgets */}
      <div className="row g-3 mb-4">
        <div className="col-12 col-sm-6 col-xl-3">
          <div className="iq-card p-3 p-md-4 h-100">
            <div className="d-flex align-items-start justify-content-between mb-2">
              <div>
                <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px" }}>
                  Total Scheduled
                </span>
                <div className="fs-3 fw-bold text-dark mt-1 mb-0">{stats.total}</div>
              </div>
              <div className="iq-icon-pill iq-icon-pill-primary">
                <i className="bi bi-calendar-event" />
              </div>
            </div>
            <div className="pt-2 border-top small text-muted">Across all requisition pipelines</div>
          </div>
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <div className="iq-card p-3 p-md-4 h-100">
            <div className="d-flex align-items-start justify-content-between mb-2">
              <div>
                <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px" }}>
                  Upcoming Sessions
                </span>
                <div className="fs-3 fw-bold text-primary mt-1 mb-0">{stats.scheduled}</div>
              </div>
              <div className="iq-icon-pill iq-icon-pill-info">
                <i className="bi bi-clock-history" />
              </div>
            </div>
            <div className="pt-2 border-top small text-muted">Confirmed on calendar</div>
          </div>
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <div className="iq-card p-3 p-md-4 h-100">
            <div className="d-flex align-items-start justify-content-between mb-2">
              <div>
                <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px" }}>
                  Completed Rounds
                </span>
                <div className="fs-3 fw-bold text-success mt-1 mb-0">{stats.completed}</div>
              </div>
              <div className="iq-icon-pill iq-icon-pill-success">
                <i className="bi bi-check-circle" />
              </div>
            </div>
            <div className="pt-2 border-top small text-muted">Evaluations ready for review</div>
          </div>
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <div className="iq-card p-3 p-md-4 h-100">
            <div className="d-flex align-items-start justify-content-between mb-2">
              <div>
                <span className="small text-muted fw-semibold text-uppercase d-block" style={{ fontSize: "11px" }}>
                  Cancelled
                </span>
                <div className="fs-3 fw-bold text-secondary mt-1 mb-0">{stats.cancelled}</div>
              </div>
              <div className="iq-icon-pill iq-icon-pill-warning">
                <i className="bi bi-x-circle" />
              </div>
            </div>
            <div className="pt-2 border-top small text-muted">Withdrawn or cancelled</div>
          </div>
        </div>
      </div>

      {/* Filter and Search Panel */}
      <div className="iq-card p-3 p-md-4 mb-4">
        <div className="row g-2 align-items-center mb-3">
          <div className="col-12 col-md-4">
            <div className="input-group input-group-sm">
              <span className="input-group-text bg-white border-end-0 text-muted">
                <i className="bi bi-search" />
              </span>
              <input
                type="text"
                className="form-control border-start-0 ps-0"
                placeholder="Search round, candidate, or job..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>

          <div className="col-12 col-md-3">
            <select
              className="form-select form-select-sm"
              value={jobIdFilter}
              onChange={(e) => {
                setJobIdFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">All Requisitions</option>
              {companyJobs.map((j) => (
                <option key={j._id} value={j._id}>
                  {j.title} ({j.department || "General"})
                </option>
              ))}
            </select>
          </div>

          <div className="col-6 col-md-2">
            <select
              className="form-select form-select-sm"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">All Formats</option>
              <option value="ONLINE">Online Video</option>
              <option value="IN_PERSON">In-Person</option>
              <option value="PHONE">Phone Screen</option>
            </select>
          </div>

          <div className="col-6 col-md-3">
            <select
              className="form-select form-select-sm"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setSortOrder(e.target.value === "scheduledAt" ? "asc" : "desc");
              }}
            >
              <option value="scheduledAt">Sort by Date: Upcoming First</option>
              <option value="createdAt">Sort by Date: Recently Created</option>
              <option value="title">Sort by Interview Title</option>
            </select>
          </div>
        </div>

        {/* Status Filter Tabs */}
        <div className="d-flex flex-wrap gap-2 border-top pt-2">
          {["ALL", "SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"].map((st) => (
            <button
              key={st}
              type="button"
              className={`btn btn-sm ${
                statusFilter === st ? "btn-primary text-white" : "btn-light text-muted border"
              }`}
              style={{ fontSize: "12px" }}
              onClick={() => {
                setStatusFilter(st);
                setPage(1);
              }}
            >
              {st === "ALL"
                ? `All (${stats.total})`
                : st === "SCHEDULED"
                ? `Scheduled (${stats.scheduled})`
                : st === "IN_PROGRESS"
                ? `In Progress (${stats.inProgress})`
                : st === "COMPLETED"
                ? `Completed (${stats.completed})`
                : `Cancelled (${stats.cancelled})`}
            </button>
          ))}
        </div>
      </div>

      {/* Main Interviews Table & Listing */}
      {viewMode === "list" ? (
        <div className="iq-card p-3 p-md-4">
        {loading ? (
          <div className="text-center py-5 text-muted">
            <div className="spinner-border spinner-border-sm text-primary me-2" role="status" />
            Loading interviews...
          </div>
        ) : interviews.length === 0 ? (
          <div className="text-center py-5">
            <div className="iq-icon-pill iq-icon-pill-primary mx-auto mb-3" style={{ width: "54px", height: "54px" }}>
              <i className="bi bi-calendar-x fs-3" />
            </div>
            <h3 className="h6 fw-bold text-dark">No interviews found</h3>
            <p className="text-muted small mb-3">
              {search || statusFilter !== "ALL" || jobIdFilter !== "ALL"
                ? "No interviews match your filter criteria."
                : "No interview rounds scheduled yet. Select a shortlisted candidate to schedule an interview."}
            </p>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => {
                setScheduleForm(INITIAL_SCHEDULE_FORM);
                setShowScheduleModal(true);
              }}
            >
              <i className="bi bi-calendar-plus me-1" />
              Schedule Interview
            </button>
          </div>
        ) : (
          <>
            <div className="table-responsive" style={{ minHeight: "320px" }}>
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light small">
                  <tr>
                    <th>Date & Time</th>
                    <th>Interview Round</th>
                    <th>Candidate</th>
                    <th>Job Requisition</th>
                    <th>Format & Location</th>
                    <th>Panel</th>
                    <th>Status</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody className="small">
                  {interviews.map((iv) => {
                    const scheduledDate = new Date(iv.scheduledAt);
                    const isUpcoming = scheduledDate.getTime() > Date.now();
                    const statusClass =
                      iv.status === "SCHEDULED"
                        ? "bg-primary-subtle text-primary border-primary-subtle"
                        : iv.status === "IN_PROGRESS"
                        ? "bg-warning-subtle text-warning-emphasis border-warning-subtle"
                        : iv.status === "COMPLETED"
                        ? "bg-success-subtle text-success border-success-subtle"
                        : "bg-secondary-subtle text-secondary border-secondary-subtle";

                    return (
                      <tr key={iv._id}>
                        <td>
                          <div className="fw-bold text-dark">
                            {scheduledDate.toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </div>
                          <div className="text-muted" style={{ fontSize: "11px" }}>
                            <i className="bi bi-clock me-1" />
                            {scheduledDate.toLocaleTimeString("en-US", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}{" "}
                            ({iv.duration}m)
                          </div>
                        </td>

                        <td>
                          <div className="fw-semibold text-dark">{iv.title}</div>
                          {iv.description && (
                            <div className="text-muted text-truncate" style={{ maxWidth: "160px", fontSize: "11px" }}>
                              {iv.description}
                            </div>
                          )}
                        </td>

                        <td>
                          <div className="fw-semibold text-dark">
                            {iv.candidateId
                              ? `${iv.candidateId.firstName || ""} ${iv.candidateId.lastName || ""}`.trim() || iv.candidateId.email
                              : "—"}
                          </div>
                          <div className="text-muted" style={{ fontSize: "11px" }}>
                            {iv.candidateId?.email}
                          </div>
                        </td>

                        <td>
                          <div className="fw-medium text-dark">{iv.jobId?.title || "Requisition"}</div>
                          <div className="text-muted" style={{ fontSize: "11px" }}>
                            {iv.jobId?.department || "General"}
                          </div>
                        </td>

                        <td>
                          {iv.interviewType === "ONLINE" ? (
                            <div>
                              <span className="badge bg-info-subtle text-info border border-info-subtle mb-1">
                                <i className="bi bi-camera-video me-1" />
                                Online Video
                              </span>
                              {iv.meetingLink && !iv.meetingLink.startsWith("/interview-room") && (
                                <div>
                                  <a
                                    href={iv.meetingLink}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-decoration-none small text-primary"
                                    style={{ fontSize: "11px" }}
                                  >
                                    Join Link <i className="bi bi-box-arrow-up-right ms-1" />
                                  </a>
                                </div>
                              )}
                            </div>
                          ) : iv.interviewType === "IN_PERSON" ? (
                            <div>
                              <span className="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle mb-1">
                                <i className="bi bi-geo-alt me-1" />
                                In-Person
                              </span>
                              <div className="text-muted text-truncate" style={{ maxWidth: "150px", fontSize: "11px" }}>
                                {iv.location}
                              </div>
                            </div>
                          ) : (
                            <span className="badge bg-secondary-subtle text-secondary border border-secondary-subtle">
                              <i className="bi bi-telephone me-1" />
                              Phone
                            </span>
                          )}
                        </td>

                        <td>
                          {iv.interviewers?.length > 0 ? (
                            <div className="d-flex flex-wrap gap-1">
                              {iv.interviewers.map((int) => (
                                <span
                                  key={int._id}
                                  className="badge bg-light text-dark border px-2 py-1"
                                  style={{ fontSize: "11px" }}
                                  title={int.email}
                                >
                                  {int.firstName} {int.lastName?.[0]}.
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-muted" style={{ fontSize: "11px" }}>
                              Unassigned
                            </span>
                          )}
                        </td>

                        <td>
                          <span className={`badge rounded-pill border px-2 py-1 ${statusClass}`}>
                            {iv.status.replace("_", " ")}
                          </span>
                        </td>

                        <td className="text-end position-relative">
                          <div className="interview-action-dropdown d-inline-block text-start">
                            <button
                              className="btn btn-sm btn-white border shadow-xs d-inline-flex align-items-center gap-1.5 px-2.5 py-1 text-secondary fw-semibold"
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenActionId(openActionId === iv._id ? null : iv._id);
                              }}
                              aria-expanded={openActionId === iv._id}
                              style={{
                                fontSize: "12px",
                                borderRadius: "6px",
                                backgroundColor: "#ffffff",
                                borderColor: "#e2e8f0",
                              }}
                            >
                              <i className="bi bi-gear me-1 text-primary" style={{ fontSize: "12px" }} />
                              <span>Actions</span>
                              <i
                                className={`bi bi-chevron-${openActionId === iv._id ? "up" : "down"} text-muted`}
                                style={{ fontSize: "10px", marginLeft: "2px" }}
                              />
                            </button>

                            {openActionId === iv._id && (
                              <div
                                className="dropdown-menu dropdown-menu-end show border-0 py-1"
                                style={{
                                  display: "block",
                                  position: "absolute",
                                  right: 0,
                                  top: "100%",
                                  marginTop: "4px",
                                  minWidth: "210px",
                                  zIndex: 1060,
                                  backgroundColor: "#ffffff",
                                  borderRadius: "10px",
                                  boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.12), 0 8px 10px -6px rgba(0, 0, 0, 0.08)",
                                  border: "1px solid rgba(0, 0, 0, 0.08)",
                                }}
                              >
                                <div className="px-3 py-1.5 border-bottom mb-1 bg-light rounded-top">
                                  <span
                                    className="text-uppercase text-muted fw-bold"
                                    style={{ fontSize: "10px", letterSpacing: "0.5px" }}
                                  >
                                    Interview Actions
                                  </span>
                                </div>

                                <button
                                  className="dropdown-item py-1.5 px-3 small d-flex align-items-center gap-2"
                                  type="button"
                                  onClick={() => {
                                    setOpenActionId(null);
                                    handleOpenDetails(iv);
                                  }}
                                >
                                  <i className="bi bi-eye text-primary" style={{ width: "16px" }} />
                                  <span>View Details</span>
                                </button>

                                <button
                                  className="dropdown-item py-1.5 px-3 small d-flex align-items-center gap-2 text-warning-emphasis"
                                  type="button"
                                  onClick={() => {
                                    setOpenActionId(null);
                                    setSelectedSummaryAppId(iv.applicationId?._id || iv.applicationId);
                                    setShowEvaluationSummary(true);
                                  }}
                                >
                                  <i className="bi bi-bar-chart-fill text-warning" style={{ width: "16px" }} />
                                  <span>Evaluation Summary</span>
                                </button>

                                <button
                                  className="dropdown-item py-1.5 px-3 small d-flex align-items-center gap-2"
                                  style={{ color: "#d946ef" }}
                                  type="button"
                                  onClick={() => {
                                    setOpenActionId(null);
                                    setSelectedSummaryInterview(iv);
                                    setShowAiSummaryModal(true);
                                  }}
                                >
                                  <i className="bi bi-file-earmark-text-fill" style={{ width: "16px", color: "#d946ef" }} />
                                  <span>AI Interview Summary</span>
                                </button>

                                <button
                                  className="dropdown-item py-1.5 px-3 small d-flex align-items-center gap-2 text-danger"
                                  type="button"
                                  onClick={() => {
                                    setOpenActionId(null);
                                    setSelectedRecordingInterviewId(iv._id);
                                    setShowRecordingModal(true);
                                  }}
                                >
                                  <i className="bi bi-camera-reels-fill text-danger" style={{ width: "16px" }} />
                                  <span>Recordings & Session</span>
                                </button>

                                {iv.interviewType === "ONLINE" && iv.status !== "CANCELLED" && iv.status !== "COMPLETED" && (
                                  <Link
                                    to={`/interview-room/${iv._id}`}
                                    className="dropdown-item py-1.5 px-3 small d-flex align-items-center gap-2 text-primary fw-medium"
                                    onClick={() => setOpenActionId(null)}
                                  >
                                    <i className="bi bi-camera-video-fill text-primary" style={{ width: "16px" }} />
                                    <span>Enter Interview Room</span>
                                  </Link>
                                )}

                                <button
                                  className="dropdown-item py-1.5 px-3 small d-flex align-items-center gap-2"
                                  type="button"
                                  onClick={() => {
                                    setOpenActionId(null);
                                    handleOpenHistory(iv);
                                  }}
                                >
                                  <i className="bi bi-clock-history text-secondary" style={{ width: "16px" }} />
                                  <span>Audit History</span>
                                </button>

                                {iv.status !== "COMPLETED" && iv.status !== "CANCELLED" && (
                                  <>
                                    <div className="dropdown-divider my-1" />

                                    <button
                                      className="dropdown-item py-1.5 px-3 small d-flex align-items-center gap-2"
                                      type="button"
                                      onClick={() => {
                                        setOpenActionId(null);
                                        handleOpenReschedule(iv);
                                      }}
                                    >
                                      <i className="bi bi-calendar-event text-warning-emphasis" style={{ width: "16px" }} />
                                      <span>Reschedule Session</span>
                                    </button>

                                    <button
                                      className="dropdown-item py-1.5 px-3 small d-flex align-items-center gap-2"
                                      type="button"
                                      onClick={() => {
                                        setOpenActionId(null);
                                        handleOpenEdit(iv);
                                      }}
                                    >
                                      <i className="bi bi-pencil text-info" style={{ width: "16px" }} />
                                      <span>Edit Details</span>
                                    </button>

                                    {iv.status === "SCHEDULED" && (
                                      <>
                                        <button
                                          className="dropdown-item py-1.5 px-3 small d-flex align-items-center gap-2"
                                          type="button"
                                          onClick={() => {
                                            setOpenActionId(null);
                                            handleSendNotification(iv);
                                          }}
                                        >
                                          <i className="bi bi-send text-primary" style={{ width: "16px" }} />
                                          <span>Send Notification</span>
                                        </button>

                                        <button
                                          className="dropdown-item py-1.5 px-3 small d-flex align-items-center gap-2"
                                          type="button"
                                          onClick={() => {
                                            setOpenActionId(null);
                                            handleSendReminder(iv);
                                          }}
                                        >
                                          <i className="bi bi-bell text-info" style={{ width: "16px" }} />
                                          <span>Send Reminder</span>
                                        </button>
                                      </>
                                    )}

                                    <div className="dropdown-divider my-1" />

                                    {iv.status === "SCHEDULED" && (
                                      <button
                                        className="dropdown-item py-1.5 px-3 small d-flex align-items-center gap-2"
                                        type="button"
                                        onClick={() => {
                                          setOpenActionId(null);
                                          handleQuickStatusChange(iv, "IN_PROGRESS");
                                        }}
                                      >
                                        <i className="bi bi-play-circle text-warning" style={{ width: "16px" }} />
                                        <span>Mark In Progress</span>
                                      </button>
                                    )}

                                    <button
                                      className="dropdown-item py-1.5 px-3 small d-flex align-items-center gap-2"
                                      type="button"
                                      onClick={() => {
                                        setOpenActionId(null);
                                        handleQuickStatusChange(iv, "COMPLETED");
                                      }}
                                    >
                                      <i className="bi bi-check-circle text-success" style={{ width: "16px" }} />
                                      <span>Mark Completed</span>
                                    </button>

                                    <div className="dropdown-divider my-1" />

                                    <button
                                      className="dropdown-item py-1.5 px-3 small d-flex align-items-center gap-2 text-danger"
                                      type="button"
                                      onClick={() => {
                                        setOpenActionId(null);
                                        handleOpenCancel(iv);
                                      }}
                                    >
                                      <i className="bi bi-x-circle text-danger" style={{ width: "16px" }} />
                                      <span>Cancel Interview</span>
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {pagination.totalPages > 1 && (
              <div className="d-flex align-items-center justify-content-between pt-3 border-top mt-3 small text-muted">
                <div>
                  Showing page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
                </div>
                <div className="d-flex gap-1">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    disabled={!pagination.hasPrevPage}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    disabled={!pagination.hasNextPage}
                    onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
      ) : (
        <div className="iq-card p-3 p-md-4">
          {/* Calendar Month Header */}
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4 border-bottom pb-3">
            <div className="d-flex align-items-center gap-2">
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary"
                onClick={handlePrevMonth}
                title="Previous Month"
              >
                <i className="bi bi-chevron-left" />
              </button>
              <h2 className="h5 fw-bold mb-0 text-dark" style={{ minWidth: "180px", textAlign: "center" }}>
                {calendarDate.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
              </h2>
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary"
                onClick={handleNextMonth}
                title="Next Month"
              >
                <i className="bi bi-chevron-right" />
              </button>
              <button
                type="button"
                className="btn btn-sm btn-light border text-muted ms-2"
                onClick={handleGoToday}
              >
                Today
              </button>
            </div>

            {/* Legend */}
            <div className="d-flex flex-wrap align-items-center gap-2 small">
              <span className="badge bg-primary-subtle text-primary border border-primary-subtle px-2 py-1">
                ● Scheduled
              </span>
              <span className="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle px-2 py-1">
                ● In Progress
              </span>
              <span className="badge bg-success-subtle text-success border border-success-subtle px-2 py-1">
                ● Completed
              </span>
              <span className="badge bg-secondary-subtle text-secondary border border-secondary-subtle px-2 py-1">
                ● Cancelled
              </span>
            </div>
          </div>

          {calendarLoading ? (
            <div className="text-center py-5 text-muted">
              <div className="spinner-border spinner-border-sm text-primary me-2" role="status" />
              Loading calendar events...
            </div>
          ) : (
            <>
              {/* Calendar Grid */}
              <div className="table-responsive mb-4">
                <table className="table table-bordered mb-0" style={{ tableLayout: "fixed" }}>
                  <thead className="table-light text-center small">
                    <tr>
                      {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((dayName) => (
                        <th key={dayName} style={{ width: "14.28%", padding: "10px 4px" }} className="fw-semibold text-muted">
                          {dayName}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {calendarWeeks.map((week, wIdx) => (
                      <tr key={wIdx}>
                        {week.map((cell, cIdx) => {
                          if (!cell) {
                            return (
                              <td
                                key={cIdx}
                                className="bg-light bg-opacity-25"
                                style={{ height: "110px", verticalAlign: "top", padding: "6px" }}
                              />
                            );
                          }

                          const isToday = cell.dayStr === new Date().toISOString().split("T")[0];
                          const isSelected = cell.dayStr === selectedCalendarDay;
                          const dayEvents = (calendarGrouped[cell.dayStr] || []).filter((item) => {
                            if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
                            if (typeFilter !== "ALL" && item.interviewType !== typeFilter) return false;
                            if (jobIdFilter !== "ALL" && item.jobId?._id !== jobIdFilter && item.jobId !== jobIdFilter) return false;
                            return true;
                          });

                          return (
                            <td
                              key={cIdx}
                              onClick={() => setSelectedCalendarDay(cell.dayStr)}
                              style={{
                                height: "110px",
                                verticalAlign: "top",
                                padding: "6px",
                                cursor: "pointer",
                                backgroundColor: isSelected ? "rgba(13, 110, 253, 0.05)" : "transparent",
                                border: isSelected ? "2px solid #0d6efd" : undefined,
                                transition: "background-color 0.15s ease",
                              }}
                              className="position-relative"
                            >
                              <div className="d-flex align-items-center justify-content-between mb-1">
                                <span
                                  className={`small fw-bold px-1 rounded ${
                                    isToday
                                      ? "bg-primary text-white"
                                      : isSelected
                                      ? "text-primary fw-bolder"
                                      : "text-dark"
                                  }`}
                                  style={{ fontSize: "12px", minWidth: "22px", textAlign: "center" }}
                                >
                                  {cell.day}
                                </span>
                                {dayEvents.length > 0 && (
                                  <span className="badge rounded-pill bg-light text-primary border" style={{ fontSize: "10px" }}>
                                    {dayEvents.length}
                                  </span>
                                )}
                              </div>

                              {/* Event Pills */}
                              <div className="d-flex flex-column gap-1 overflow-hidden" style={{ maxHeight: "72px" }}>
                                {dayEvents.slice(0, 2).map((ev) => {
                                  const evTime = new Date(ev.scheduledAt).toLocaleTimeString([], {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  });
                                  const pillBg =
                                    ev.status === "SCHEDULED"
                                      ? "bg-primary-subtle text-primary border-primary-subtle"
                                      : ev.status === "IN_PROGRESS"
                                      ? "bg-warning-subtle text-warning-emphasis border-warning-subtle"
                                      : ev.status === "COMPLETED"
                                      ? "bg-success-subtle text-success border-success-subtle"
                                      : "bg-secondary-subtle text-secondary border-secondary-subtle";

                                  return (
                                    <div
                                      key={ev._id}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleOpenDetails(ev);
                                      }}
                                      className={`p-1 rounded border small text-truncate ${pillBg}`}
                                      style={{ fontSize: "10px", lineHeight: "1.2" }}
                                      title={`${ev.title} - ${ev.candidateId?.firstName || "Candidate"} (${evTime})`}
                                    >
                                      <i
                                        className={`bi me-1 ${
                                          ev.interviewType === "ONLINE"
                                            ? "bi-camera-video"
                                            : ev.interviewType === "PHONE"
                                            ? "bi-telephone"
                                            : "bi-geo-alt"
                                        }`}
                                      />
                                      <strong>{evTime}</strong> {ev.title}
                                    </div>
                                  );
                                })}

                                {dayEvents.length > 2 && (
                                  <div className="text-muted text-center small" style={{ fontSize: "9px" }}>
                                    +{dayEvents.length - 2} more
                                  </div>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Selected Day Agenda Section */}
              <div className="border-top pt-3">
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
                  <div>
                    <h3 className="h6 fw-bold mb-0 text-dark d-flex align-items-center gap-2">
                      <i className="bi bi-calendar-check text-primary" />
                      <span>
                        Schedule for{" "}
                        {new Date(selectedCalendarDay + "T00:00:00").toLocaleDateString("en-US", {
                          weekday: "long",
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </span>
                    </h3>
                    <p className="text-muted small mb-0">
                      {selectedDayInterviews.length} {selectedDayInterviews.length === 1 ? "round" : "rounds"} scheduled for this date
                    </p>
                  </div>

                  <button
                    type="button"
                    className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1"
                    onClick={() => {
                      setScheduleForm({
                        ...INITIAL_SCHEDULE_FORM,
                        scheduledAt: `${selectedCalendarDay}T10:00`,
                      });
                      setFormErrors({});
                      setShowScheduleModal(true);
                    }}
                  >
                    <i className="bi bi-plus-lg" />
                    <span>Schedule for this Day</span>
                  </button>
                </div>

                {selectedDayInterviews.length === 0 ? (
                  <div className="text-center py-4 bg-light rounded border text-muted small">
                    <i className="bi bi-calendar2-x fs-3 d-block mb-2 text-muted" />
                    No interview sessions scheduled for this date.
                  </div>
                ) : (
                  <div className="d-flex flex-column gap-3">
                    {selectedDayInterviews.map((iv) => {
                      const startTime = new Date(iv.scheduledAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      });
                      const candName =
                        iv.candidateId?.fullName ||
                        (iv.candidateId?.firstName
                          ? `${iv.candidateId.firstName} ${iv.candidateId.lastName || ""}`.trim()
                          : iv.candidateId?.email || "Candidate");

                      return (
                        <div
                          key={iv._id}
                          className="p-3 bg-light rounded border d-flex flex-wrap align-items-center justify-content-between gap-3"
                        >
                          <div className="d-flex align-items-start gap-3">
                            <div className="iq-icon-pill iq-icon-pill-primary">
                              <i
                                className={`bi ${
                                  iv.interviewType === "ONLINE"
                                    ? "bi-camera-video"
                                    : iv.interviewType === "PHONE"
                                    ? "bi-telephone"
                                    : "bi-geo-alt"
                                }`}
                              />
                            </div>
                            <div>
                              <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                                <span className="fw-bold text-dark">{iv.title}</span>
                                <span
                                  className={`badge rounded-pill border px-2 py-0.5 ${
                                    iv.status === "SCHEDULED"
                                      ? "bg-primary-subtle text-primary border-primary-subtle"
                                      : iv.status === "IN_PROGRESS"
                                      ? "bg-warning-subtle text-warning-emphasis border-warning-subtle"
                                      : iv.status === "COMPLETED"
                                      ? "bg-success-subtle text-success border-success-subtle"
                                      : "bg-secondary-subtle text-secondary border-secondary-subtle"
                                  }`}
                                  style={{ fontSize: "11px" }}
                                >
                                  {iv.status}
                                </span>
                              </div>

                              <div className="text-muted small mb-1">
                                <span className="fw-semibold text-dark">{candName}</span>
                                {iv.candidateId?.email && <span> ({iv.candidateId.email})</span>}
                                <span> • Requisition: <strong>{iv.jobId?.title || "Role"}</strong></span>
                              </div>

                              <div className="small text-muted d-flex flex-wrap align-items-center gap-3">
                                <span>
                                  <i className="bi bi-clock me-1" />
                                  {startTime} ({iv.duration} mins) [{iv.timezone}]
                                </span>
                                {iv.interviewers?.length > 0 && (
                                  <span>
                                    <i className="bi bi-people me-1" />
                                    Panel: {iv.interviewers.map((u) => u.firstName || u.email).join(", ")}
                                  </span>
                                )}
                                {iv.interviewType === "ONLINE" && iv.meetingLink && !iv.meetingLink.startsWith("/interview-room") && (
                                  <a
                                    href={iv.meetingLink}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-primary text-decoration-none fw-medium"
                                  >
                                    <i className="bi bi-box-arrow-up-right me-1" />
                                    Join Link
                                  </a>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="d-flex align-items-center gap-2">
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-secondary"
                              onClick={() => handleOpenDetails(iv)}
                            >
                              <i className="bi bi-eye me-1" />
                              Details
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-primary"
                              onClick={() => handleOpenReschedule(iv)}
                            >
                              <i className="bi bi-calendar-event me-1" />
                              Reschedule
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-secondary"
                              onClick={() => handleOpenInterviewerSchedule(iv)}
                            >
                              <i className="bi bi-person-check me-1" />
                              Panel
                            </button>
                            {iv.status !== "CANCELLED" && (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-danger"
                                onClick={() => handleOpenCancel(iv)}
                              >
                                <i className="bi bi-x-circle me-1" />
                                Cancel
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 1. SCHEDULE INTERVIEW MODAL                                              */}
      {/* ========================================================================= */}
      {showScheduleModal && (
        <div
          className="modal fade show d-block"
          style={{ backgroundColor: "rgba(0,0,0,0.5)", zIndex: 1050 }}
          tabIndex="-1"
          role="dialog"
          aria-modal="true"
        >
          <div className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
            <div className="modal-content shadow-lg border-0">
              <div className="modal-header border-bottom">
                <h5 className="modal-title fw-bold text-dark d-flex align-items-center gap-2">
                  <i className="bi bi-calendar-plus text-primary" />
                  <span>Schedule Interview Round</span>
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowScheduleModal(false)}
                />
              </div>

              <form onSubmit={handleScheduleSubmit}>
                <div className="modal-body p-4 custom-scroll" style={{ maxHeight: "70vh" }}>
                  {/* Step 1: Candidate / Application Selection */}
                  <div className="mb-3">
                    <label className="form-label fw-semibold small text-dark">
                      Select Shortlisted Candidate & Application <span className="text-danger">*</span>
                    </label>
                    <select
                      className={`form-select form-select-sm ${formErrors.applicationId ? "is-invalid" : ""}`}
                      name="applicationId"
                      value={scheduleForm.applicationId}
                      onChange={handleScheduleInputChange}
                    >
                      <option value="">-- Choose Candidate Application --</option>
                      {eligibleApps.map((app) => (
                        <option key={app._id} value={app._id}>
                          {app.candidateId
                            ? `${app.candidateId.firstName} ${app.candidateId.lastName} (${app.candidateId.email})`
                            : "Candidate"}{" "}
                          — {app.jobId?.title || "Requisition"} [{app.applicationStatus}]
                        </option>
                      ))}
                    </select>
                    {formErrors.applicationId && (
                      <div className="invalid-feedback small">{formErrors.applicationId}</div>
                    )}
                    {eligibleApps.length === 0 && !loadingRefs && (
                      <div className="form-text text-warning small mt-1">
                        <i className="bi bi-exclamation-triangle me-1" />
                        No candidates are currently in Shortlisted stage. Advance candidates to Shortlisted before scheduling.
                      </div>
                    )}
                  </div>

                  {/* Candidate & Job Summary Card */}
                  {selectedAppInfo && (
                    <div className="p-3 bg-light rounded border mb-3 small">
                      <div className="d-flex justify-content-between align-items-start mb-2">
                        <div>
                          <strong className="text-dark d-block">
                            {selectedAppInfo.candidateId?.firstName} {selectedAppInfo.candidateId?.lastName}
                          </strong>
                          <span className="text-muted">{selectedAppInfo.candidateId?.email}</span>
                          {selectedAppInfo.candidateId?.phone && (
                            <span className="text-muted ms-2">• {selectedAppInfo.candidateId.phone}</span>
                          )}
                        </div>
                        <span className="badge bg-success-subtle text-success border border-success-subtle">
                          {selectedAppInfo.applicationStatus}
                        </span>
                      </div>
                      <div className="text-muted pt-2 border-top">
                        Requisition: <strong>{selectedAppInfo.jobId?.title}</strong> ({selectedAppInfo.jobId?.department}) • {selectedAppInfo.jobId?.workplaceType}
                      </div>
                    </div>
                  )}

                  {/* Title & Description */}
                  <div className="mb-3">
                    <label className="form-label fw-semibold small text-dark">
                      Interview Title / Round Name <span className="text-danger">*</span>
                    </label>
                    <input
                      type="text"
                      className={`form-control form-control-sm ${formErrors.title ? "is-invalid" : ""}`}
                      name="title"
                      placeholder="e.g. Technical Screening, System Design Round, Culture Fit"
                      value={scheduleForm.title}
                      onChange={handleScheduleInputChange}
                    />
                    {formErrors.title && <div className="invalid-feedback small">{formErrors.title}</div>}
                  </div>

                  <div className="mb-3">
                    <label className="form-label fw-semibold small text-dark">Description</label>
                    <textarea
                      className="form-control form-control-sm"
                      name="description"
                      rows="2"
                      placeholder="Scope, objectives, and evaluation topics..."
                      value={scheduleForm.description}
                      onChange={handleScheduleInputChange}
                    />
                  </div>

                  {/* Format & Scheduling Details */}
                  <div className="row g-2 mb-3">
                    <div className="col-12 col-md-4">
                      <label className="form-label fw-semibold small text-dark">
                        Interview Format <span className="text-danger">*</span>
                      </label>
                      <select
                        className="form-select form-select-sm"
                        name="interviewType"
                        value={scheduleForm.interviewType}
                        onChange={handleScheduleInputChange}
                      >
                        <option value="ONLINE">Online Video (Google Meet, Zoom)</option>
                        <option value="IN_PERSON">In-Person (Office / Onsite)</option>
                        <option value="PHONE">Phone Call</option>
                      </select>
                    </div>

                    <div className="col-12 col-md-5">
                      <label className="form-label fw-semibold small text-dark">
                        Date & Time <span className="text-danger">*</span>
                      </label>
                      <input
                        type="datetime-local"
                        className={`form-control form-control-sm ${formErrors.scheduledAt ? "is-invalid" : ""}`}
                        name="scheduledAt"
                        min={minScheduledAt}
                        value={scheduleForm.scheduledAt}
                        onChange={handleScheduleInputChange}
                      />
                      {formErrors.scheduledAt && (
                        <div className="invalid-feedback small">{formErrors.scheduledAt}</div>
                      )}
                    </div>

                    <div className="col-12 col-md-3">
                      <label className="form-label fw-semibold small text-dark">Duration</label>
                      <select
                        className="form-select form-select-sm"
                        name="duration"
                        value={scheduleForm.duration}
                        onChange={handleScheduleInputChange}
                      >
                        <option value="15">15 mins</option>
                        <option value="30">30 mins</option>
                        <option value="45">45 mins</option>
                        <option value="60">60 mins (1 hr)</option>
                        <option value="90">90 mins</option>
                        <option value="120">120 mins (2 hrs)</option>
                      </select>
                    </div>
                  </div>

                  {/* Format Dependent Details */}
                  {scheduleForm.interviewType === "ONLINE" && (
                    <div className="mb-3">
                      <label className="form-label fw-semibold small text-dark">
                        Meeting Link <span className="text-muted fw-normal">(Optional - Interviqo Room is built-in)</span>
                      </label>
                      <div className="input-group input-group-sm">
                        <span className="input-group-text bg-white text-muted">
                          <i className="bi bi-camera-video" />
                        </span>
                        <input
                          type="url"
                          className={`form-control ${formErrors.meetingLink ? "is-invalid" : ""}`}
                          name="meetingLink"
                          placeholder="https://meet.google.com/xyz-abc or https://zoom.us/j/..."
                          value={scheduleForm.meetingLink}
                          onChange={handleScheduleInputChange}
                        />
                        {formErrors.meetingLink && (
                          <div className="invalid-feedback small">{formErrors.meetingLink}</div>
                        )}
                      </div>
                      <div className="form-text small">
                        This link will be included in the candidate and interviewer invitation emails.
                      </div>
                    </div>
                  )}

                  {scheduleForm.interviewType === "IN_PERSON" && (
                    <div className="mb-3">
                      <label className="form-label fw-semibold small text-dark">
                        Physical Location <span className="text-danger">*</span>
                      </label>
                      <div className="input-group input-group-sm">
                        <span className="input-group-text bg-white text-muted">
                          <i className="bi bi-geo-alt" />
                        </span>
                        <input
                          type="text"
                          className={`form-control ${formErrors.location ? "is-invalid" : ""}`}
                          name="location"
                          placeholder="Conference Room 3A, HQ Tech Park, Mumbai"
                          value={scheduleForm.location}
                          onChange={handleScheduleInputChange}
                        />
                        {formErrors.location && (
                          <div className="invalid-feedback small">{formErrors.location}</div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Assign Interview Panel Members */}
                  <div className="mb-3">
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <label className="form-label fw-semibold small text-dark mb-0">
                        Assign Panel Interviewers ({scheduleForm.interviewers.length} selected)
                      </label>
                      {loadingAvailability && (
                        <span className="small text-muted" style={{ fontSize: "11px" }}>
                          <span className="spinner-border spinner-border-sm me-1" style={{ width: "10px", height: "10px" }} />
                          Checking conflicts...
                        </span>
                      )}
                    </div>

                    {availableInterviewers.length === 0 ? (
                      <div className="form-text small text-muted">
                        No active interviewers provisioned. You can proceed without an assigned panel or add interviewers from the Interviewers section.
                      </div>
                    ) : (
                      <>
                        <div className="input-group input-group-sm mb-2">
                          <span className="input-group-text bg-white text-muted">
                            <i className="bi bi-search" />
                          </span>
                          <input
                            type="text"
                            className="form-control"
                            placeholder="Filter interviewers by name, email, or skill..."
                            value={interviewerSearch}
                            onChange={(e) => setInterviewerSearch(e.target.value)}
                          />
                          {interviewerSearch && (
                            <button
                              type="button"
                              className="btn btn-outline-secondary"
                              onClick={() => setInterviewerSearch("")}
                            >
                              <i className="bi bi-x" />
                            </button>
                          )}
                        </div>

                        <div className="p-2 border rounded bg-light" style={{ maxHeight: "170px", overflowY: "auto" }}>
                          {availableInterviewers
                            .filter((int) => {
                              if (!interviewerSearch.trim()) return true;
                              const term = interviewerSearch.toLowerCase();
                              const name = `${int.firstName || ""} ${int.lastName || ""}`.toLowerCase();
                              const email = (int.email || "").toLowerCase();
                              const skills = (int.skills || []).join(" ").toLowerCase();
                              return name.includes(term) || email.includes(term) || skills.includes(term);
                            })
                            .map((int) => {
                              const isSelected = scheduleForm.interviewers.includes(int._id);
                              const avail = availabilityMap[int._id];
                              const hasConflict = avail && !avail.isAvailable;

                              return (
                                <div
                                  key={int._id}
                                  className={`d-flex align-items-center justify-content-between p-2 mb-1 rounded border ${
                                    isSelected
                                      ? hasConflict
                                        ? "bg-warning-subtle border-warning"
                                        : "bg-white border-primary"
                                      : "bg-white border-light"
                                  }`}
                                >
                                  <div className="form-check form-check-sm mb-0 d-flex align-items-center gap-2">
                                    <input
                                      className="form-check-input mt-0"
                                      type="checkbox"
                                      id={`int_${int._id}`}
                                      checked={isSelected}
                                      onChange={() => toggleInterviewerSelection(int._id)}
                                    />
                                    <label
                                      className="form-check-label small text-dark cursor-pointer mb-0"
                                      htmlFor={`int_${int._id}`}
                                    >
                                      <strong>
                                        {int.firstName} {int.lastName}
                                      </strong>{" "}
                                      <span className="text-muted" style={{ fontSize: "11px" }}>
                                        ({int.email})
                                      </span>
                                      {int.skills?.length > 0 && (
                                        <span className="ms-1 badge bg-secondary-subtle text-secondary" style={{ fontSize: "10px" }}>
                                          {int.skills.slice(0, 2).join(", ")}
                                        </span>
                                      )}
                                    </label>
                                  </div>

                                  <div className="d-flex align-items-center gap-2">
                                    {scheduleForm.scheduledAt && avail && (
                                      avail.isAvailable ? (
                                        <span className="badge bg-success-subtle text-success border border-success-subtle" style={{ fontSize: "10px" }}>
                                          <i className="bi bi-check-circle me-1" />Available
                                        </span>
                                      ) : (
                                        <span
                                          className="badge bg-danger-subtle text-danger border border-danger-subtle"
                                          style={{ fontSize: "10px", cursor: "help" }}
                                          title={avail.conflictMessage}
                                        >
                                          <i className="bi bi-exclamation-triangle-fill me-1" />Conflict
                                        </span>
                                      )
                                    )}
                                    <button
                                      type="button"
                                      className="btn btn-link btn-xs p-0 text-decoration-none"
                                      style={{ fontSize: "11px" }}
                                      onClick={(e) => {
                                        e.preventDefault();
                                        handleOpenInterviewerSchedule(int);
                                      }}
                                      title="View schedule"
                                    >
                                      <i className="bi bi-calendar3" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                        </div>

                        {/* Selected Interviewers Conflict Alert */}
                        {scheduleForm.interviewers.some((id) => availabilityMap[id] && !availabilityMap[id].isAvailable) && (
                          <div className="alert alert-warning py-2 px-3 small mt-2 mb-0 d-flex align-items-start gap-2">
                            <i className="bi bi-exclamation-triangle-fill text-warning fs-6 mt-1 flex-shrink-0" />
                            <div>
                              <div className="fw-semibold">Scheduling Conflict Warning:</div>
                              <ul className="mb-0 ps-3">
                                {scheduleForm.interviewers
                                  .filter((id) => availabilityMap[id] && !availabilityMap[id].isAvailable)
                                  .map((id) => (
                                    <li key={id}>{availabilityMap[id].conflictMessage}</li>
                                  ))}
                              </ul>
                              <div className="text-muted mt-1" style={{ fontSize: "11px" }}>
                                Note: You may adjust the interview start time or duration to clear the conflict.
                              </div>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {/* Candidate Instructions */}
                  <div className="mb-2">
                    <label className="form-label fw-semibold small text-dark">
                      Candidate Preparation & Instructions
                    </label>
                    <textarea
                      className="form-control form-control-sm"
                      name="instructions"
                      rows="2"
                      placeholder="e.g. Please bring an ID card, prepare a 5-minute system architecture presentation..."
                      value={scheduleForm.instructions}
                      onChange={handleScheduleInputChange}
                    />
                  </div>
                </div>

                <div className="modal-footer border-top bg-light">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() => setShowScheduleModal(false)}
                    disabled={submitting}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="iq-btn iq-btn-primary btn-sm d-inline-flex align-items-center gap-2"
                    disabled={submitting}
                  >
                    {submitting ? (
                      <>
                        <span className="spinner-border spinner-border-sm" role="status" />
                        <span>Scheduling...</span>
                      </>
                    ) : (
                      <>
                        <i className="bi bi-calendar-check" />
                        <span>Confirm & Send Invites</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* 4. Interviewer Schedule & Calendar Modal */}
      {showInterviewerScheduleModal && (
        <div
          className="modal fade show d-block"
          style={{ backgroundColor: "rgba(0,0,0,0.55)" }}
          tabIndex="-1"
        >
          <div className="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable">
            <div className="modal-content shadow-lg border-0">
              <div className="modal-header bg-light border-bottom">
                <div className="d-flex align-items-center gap-2">
                  <div
                    className="rounded-circle bg-primary text-white d-flex align-items-center justify-content-center fw-bold"
                    style={{ width: "36px", height: "36px" }}
                  >
                    {selectedInterviewerForSchedule?.firstName?.[0] || "I"}
                    {selectedInterviewerForSchedule?.lastName?.[0] || ""}
                  </div>
                  <div>
                    <h5 className="modal-title fw-bold text-dark mb-0 fs-6">
                      {selectedInterviewerForSchedule?.firstName} {selectedInterviewerForSchedule?.lastName}'s Schedule
                    </h5>
                    <div className="text-muted small" style={{ fontSize: "11px" }}>
                      {selectedInterviewerForSchedule?.email}
                      {selectedInterviewerForSchedule?.skills?.length > 0 &&
                        ` • Skills: ${selectedInterviewerForSchedule.skills.join(", ")}`}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowInterviewerScheduleModal(false)}
                />
              </div>

              <div className="modal-body p-3">
                {loadingSchedule ? (
                  <div className="text-center py-5">
                    <div className="spinner-border text-primary" role="status">
                      <span className="visually-hidden">Loading schedule...</span>
                    </div>
                    <div className="text-muted small mt-2">Loading interviewer schedule...</div>
                  </div>
                ) : (
                  <>
                    {/* Stats metrics */}
                    <div className="row g-2 mb-3">
                      <div className="col-3">
                        <div className="p-2 border rounded bg-light text-center">
                          <div className="fw-bold text-dark fs-6">
                            {interviewerScheduleData?.stats?.total || 0}
                          </div>
                          <div className="text-muted small" style={{ fontSize: "10px" }}>Total Assigned</div>
                        </div>
                      </div>
                      <div className="col-3">
                        <div className="p-2 border rounded bg-info-subtle text-center">
                          <div className="fw-bold text-info-emphasis fs-6">
                            {interviewerScheduleData?.stats?.scheduled || 0}
                          </div>
                          <div className="text-info-emphasis small" style={{ fontSize: "10px" }}>Scheduled</div>
                        </div>
                      </div>
                      <div className="col-3">
                        <div className="p-2 border rounded bg-warning-subtle text-center">
                          <div className="fw-bold text-warning-emphasis fs-6">
                            {interviewerScheduleData?.stats?.inProgress || 0}
                          </div>
                          <div className="text-warning-emphasis small" style={{ fontSize: "10px" }}>In Progress</div>
                        </div>
                      </div>
                      <div className="col-3">
                        <div className="p-2 border rounded bg-success-subtle text-center">
                          <div className="fw-bold text-success-emphasis fs-6">
                            {interviewerScheduleData?.stats?.completed || 0}
                          </div>
                          <div className="text-success-emphasis small" style={{ fontSize: "10px" }}>Completed</div>
                        </div>
                      </div>
                    </div>

                    {/* Schedule List */}
                    <h6 className="fw-bold text-dark border-bottom pb-2 mb-2 small">
                      Scheduled & Upcoming Interviews
                    </h6>

                    {!interviewerScheduleData?.interviews || interviewerScheduleData.interviews.length === 0 ? (
                      <div className="text-center py-4 text-muted small">
                        <i className="bi bi-calendar-check fs-3 d-block mb-2 text-secondary" />
                        No interviews scheduled for this interviewer. They are currently completely free!
                      </div>
                    ) : (
                      <div className="table-responsive" style={{ minHeight: "320px" }}>
                        <table className="table table-sm table-hover align-middle mb-0">
                          <thead className="table-light small">
                            <tr>
                              <th>Round Title</th>
                              <th>Candidate</th>
                              <th>Requisition</th>
                              <th>Date & Time</th>
                              <th>Duration</th>
                              <th>Status</th>
                            </tr>
                          </thead>
                          <tbody className="small">
                            {interviewerScheduleData.interviews.map((iv) => (
                              <tr key={iv._id}>
                                <td>
                                  <span className="fw-semibold text-dark">{iv.title}</span>
                                </td>
                                <td>
                                  {iv.candidateId
                                    ? `${iv.candidateId.firstName || ""} ${iv.candidateId.lastName || ""}`
                                    : "Candidate"}
                                </td>
                                <td>{iv.jobId?.title || "Requisition"}</td>
                                <td>
                                  <div>{new Date(iv.scheduledAt).toLocaleDateString()}</div>
                                  <div className="text-muted" style={{ fontSize: "11px" }}>
                                    {new Date(iv.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  </div>
                                </td>
                                <td>{iv.duration} mins</td>
                                <td>
                                  <span
                                    className={`badge ${
                                      iv.status === "SCHEDULED"
                                        ? "bg-info-subtle text-info border border-info-subtle"
                                        : iv.status === "IN_PROGRESS"
                                        ? "bg-warning-subtle text-warning border border-warning-subtle"
                                        : iv.status === "COMPLETED"
                                        ? "bg-success-subtle text-success border border-success-subtle"
                                        : "bg-secondary-subtle text-secondary"
                                    }`}
                                  >
                                    {iv.status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="modal-footer border-top bg-light">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  onClick={() => setShowInterviewerScheduleModal(false)}
                >
                  Close Schedule
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. VIEW DETAILS MODAL                                                    */}
      {/* ========================================================================= */}
      {showDetailsModal && selectedInterview && (
        <div
          className="modal fade show d-block"
          style={{ backgroundColor: "rgba(0,0,0,0.5)", zIndex: 1050 }}
          tabIndex="-1"
          role="dialog"
          aria-modal="true"
        >
          <div className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
            <div className="modal-content shadow-lg border-0">
              <div className="modal-header border-bottom">
                <div>
                  <h5 className="modal-title fw-bold text-dark mb-0">{selectedInterview.title}</h5>
                  <span className="badge bg-primary-subtle text-primary border border-primary-subtle mt-1 small">
                    {selectedInterview.status?.replace("_", " ")}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowDetailsModal(false)}
                />
              </div>

              <div className="modal-body p-4 custom-scroll" style={{ maxHeight: "70vh" }}>
                {/* Cancellation Banner if CANCELLED */}
                {selectedInterview.status === "CANCELLED" && (
                  <div className="alert alert-danger d-flex align-items-start gap-2 mb-4">
                    <i className="bi bi-x-octagon-fill fs-5 mt-1 flex-shrink-0" />
                    <div>
                      <div className="fw-bold">This interview session has been cancelled</div>
                      <div className="small mt-1">
                        <strong>Reason:</strong> {selectedInterview.cancellationReason || "No specific reason recorded."}
                      </div>
                      {selectedInterview.cancelledAt && (
                        <div className="small text-muted mt-1">
                          Cancelled on {new Date(selectedInterview.cancelledAt).toLocaleString()}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Session Card */}
                <div className="p-3 bg-light rounded border mb-4">
                  <div className="row g-3 small">
                    <div className="col-12 col-md-6">
                      <span className="text-muted d-block">Scheduled Date & Time</span>
                      <strong className="text-dark fs-6">
                        {new Date(selectedInterview.scheduledAt).toLocaleString("en-US", {
                          weekday: "short",
                          month: "long",
                          day: "numeric",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </strong>
                      <div className="text-muted" style={{ fontSize: "11px" }}>
                        Timezone: {selectedInterview.timezone} • Duration: {selectedInterview.duration} mins
                      </div>
                    </div>

                    <div className="col-12 col-md-6">
                      <span className="text-muted d-block">Interview Format</span>
                      <strong className="text-dark">{selectedInterview.interviewType}</strong>
                      {selectedInterview.interviewType === "ONLINE" && (
                        <div className="mt-1">
                          <Link
                            to={`/interview-room/${selectedInterview._id}`}
                            className="btn btn-sm btn-primary py-1 px-3 d-inline-flex align-items-center gap-1.5"
                          >
                            <i className="bi bi-camera-video" />
                            <span>Enter Interview Room</span>
                          </Link>
                        </div>
                      )}
                      {selectedInterview.interviewType === "IN_PERSON" && selectedInterview.location && (
                        <div className="text-dark mt-1">
                          <i className="bi bi-geo-alt me-1 text-danger" />
                          {selectedInterview.location}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Candidate & Job Two-Column */}
                <div className="row g-3 mb-4">
                  <div className="col-12 col-md-6">
                    <div className="p-3 border rounded h-100">
                      <h6 className="fw-bold text-dark border-bottom pb-2 mb-2">Candidate Information</h6>
                      <div className="small">
                        <div className="fw-bold text-dark">
                          {selectedInterview.candidateId?.firstName} {selectedInterview.candidateId?.lastName}
                        </div>
                        <div className="text-muted">{selectedInterview.candidateId?.email}</div>
                        {selectedInterview.candidateId?.phone && (
                          <div className="text-muted">{selectedInterview.candidateId.phone}</div>
                        )}
                        {selectedInterview.candidateId?.location && (
                          <div className="text-muted" style={{ fontSize: "11px" }}>
                            Location: {selectedInterview.candidateId.location}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="col-12 col-md-6">
                    <div className="p-3 border rounded h-100">
                      <h6 className="fw-bold text-dark border-bottom pb-2 mb-2">Requisition Information</h6>
                      <div className="small">
                        <div className="fw-bold text-dark">{selectedInterview.jobId?.title}</div>
                        <div className="text-muted">
                          Department: {selectedInterview.jobId?.department || "General"}
                        </div>
                        <div className="text-muted">
                          Format: {selectedInterview.jobId?.workplaceType} • {selectedInterview.jobId?.location}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Panel Interviewers with Assignment & Removal */}
                <div className="mb-4">
                  <div className="d-flex justify-content-between align-items-center border-bottom pb-2 mb-2">
                    <h6 className="fw-bold text-dark mb-0">
                      Assigned Interview Panel ({selectedInterview.interviewers?.length || 0})
                    </h6>
                  </div>

                  {selectedInterview.interviewers?.length === 0 ? (
                    <p className="text-muted small mb-3">No panel interviewers assigned yet.</p>
                  ) : (
                    <div className="row g-2 mb-3">
                      {selectedInterview.interviewers.map((int) => (
                        <div key={int._id} className="col-12 col-md-6">
                          <div className="p-2 border rounded bg-light d-flex align-items-center justify-content-between">
                            <div className="d-flex align-items-center gap-2">
                              <div
                                className="rounded-circle bg-primary text-white d-flex align-items-center justify-content-center fw-bold"
                                style={{ width: "32px", height: "32px", fontSize: "12px" }}
                              >
                                {int.firstName?.[0] || ""}{int.lastName?.[0] || "I"}
                              </div>
                              <div className="small">
                                <div className="fw-bold text-dark">
                                  {int.firstName} {int.lastName}
                                </div>
                                <div className="text-muted" style={{ fontSize: "11px" }}>
                                  {int.email}
                                </div>
                                {int.skills?.length > 0 && (
                                  <div className="mt-1 d-flex flex-wrap gap-1">
                                    {int.skills.slice(0, 3).map((s, idx) => (
                                      <span key={idx} className="badge bg-secondary-subtle text-secondary" style={{ fontSize: "9px" }}>
                                        {s}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="d-flex flex-column gap-1">
                              <button
                                type="button"
                                className="btn btn-outline-info btn-xs py-0 px-2"
                                style={{ fontSize: "10px" }}
                                onClick={() => handleOpenInterviewerSchedule(int)}
                                title="View Interviewer Schedule"
                              >
                                <i className="bi bi-calendar3 me-1" />
                                Schedule
                              </button>
                              {selectedInterview.status === "SCHEDULED" && (
                                <button
                                  type="button"
                                  className="btn btn-outline-danger btn-xs py-0 px-2"
                                  style={{ fontSize: "10px" }}
                                  onClick={() => handleRemoveInterviewer(int._id)}
                                  disabled={removingInterviewerId === int._id}
                                  title="Remove interviewer from panel"
                                >
                                  {removingInterviewerId === int._id ? "Removing..." : (
                                    <>
                                      <i className="bi bi-trash me-1" />
                                      Remove
                                    </>
                                  )}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Quick Interviewer Assignment Box (for SCHEDULED interviews) */}
                  {selectedInterview.status === "SCHEDULED" && (
                    <div className="p-3 border rounded bg-white">
                      <label className="form-label fw-semibold small text-dark mb-1">
                        Assign Interviewer to this Round
                      </label>
                      <div className="input-group input-group-sm">
                        <select
                          className="form-select"
                          value={assigningInterviewerId}
                          onChange={(e) => setAssigningInterviewerId(e.target.value)}
                          disabled={assigningLoading}
                        >
                          <option value="">-- Select an unassigned interviewer --</option>
                          {availableInterviewers
                            .filter(
                              (int) =>
                                !(selectedInterview.interviewers || []).some(
                                  (assigned) => (assigned._id || assigned).toString() === int._id.toString()
                                )
                            )
                            .map((int) => (
                              <option key={int._id} value={int._id}>
                                {int.firstName} {int.lastName} ({int.email})
                                {int.skills?.length ? ` - ${int.skills.slice(0, 2).join(", ")}` : ""}
                              </option>
                            ))}
                        </select>
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={handleAssignInterviewer}
                          disabled={!assigningInterviewerId || assigningLoading}
                        >
                          {assigningLoading ? (
                            <>
                              <span className="spinner-border spinner-border-sm me-1" />
                              Assigning...
                            </>
                          ) : (
                            <>
                              <i className="bi bi-person-plus me-1" />
                              Assign
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Instructions */}
                {selectedInterview.instructions && (
                  <div className="mb-4 p-3 bg-info-subtle border border-info-subtle rounded small">
                    <strong className="text-info-emphasis d-block mb-1">Candidate Instructions:</strong>
                    <div className="text-dark">{selectedInterview.instructions}</div>
                  </div>
                )}

                {/* Audit & Update History */}
                {selectedInterview.history?.length > 0 && (
                  <div>
                    <div className="d-flex align-items-center justify-content-between border-bottom pb-2 mb-2">
                      <h6 className="fw-bold text-dark mb-0">Audit & Change History</h6>
                      <button
                        type="button"
                        className="btn btn-outline-primary btn-xs py-0 px-2 small"
                        style={{ fontSize: "11px" }}
                        onClick={() => handleOpenHistory(selectedInterview)}
                      >
                        <i className="bi bi-clock-history me-1" />
                        View Full Timeline
                      </button>
                    </div>
                    <div className="small text-muted">
                      {selectedInterview.history.slice(-4).map((h, i) => (
                        <div key={i} className="mb-2 pb-2 border-bottom">
                          <div className="d-flex align-items-center gap-2 mb-1">
                            <span className="badge bg-light text-dark border">{h.action || "UPDATED"}</span>
                            <span className="fw-medium text-dark">{h.changedByName || "Recruiter"}</span>
                            <span className="text-muted" style={{ fontSize: "11px" }}>
                              • {new Date(h.changedAt).toLocaleString()}
                            </span>
                          </div>
                          {h.reason && <div className="text-dark small"><strong>Reason:</strong> {h.reason}</div>}
                          {h.note && !h.reason && <div className="text-dark small">{h.note}</div>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="modal-footer border-top bg-light">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  onClick={() => setShowDetailsModal(false)}
                >
                  Close
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary"
                  onClick={() => {
                    handleOpenHistory(selectedInterview);
                  }}
                >
                  <i className="bi bi-clock-history me-1" />
                  Audit Timeline
                </button>
                {selectedInterview.status !== "COMPLETED" && selectedInterview.status !== "CANCELLED" && (
                  <>
                    {selectedInterview.status === "SCHEDULED" && (
                      <>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-info"
                          onClick={() => handleSendNotification(selectedInterview)}
                          title="Resend notification email & in-app alert"
                        >
                          <i className="bi bi-send me-1" />
                          Send Notification
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-secondary"
                          onClick={() => handleSendReminder(selectedInterview)}
                          title="Trigger 24h reminder to candidate & interviewers"
                        >
                          <i className="bi bi-bell me-1" />
                          Send Reminder
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-warning text-dark fw-semibold"
                      onClick={() => {
                        setShowDetailsModal(false);
                        handleOpenReschedule(selectedInterview);
                      }}
                    >
                      <i className="bi bi-calendar-event me-1" />
                      Reschedule
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => {
                        setShowDetailsModal(false);
                        handleOpenEdit(selectedInterview);
                      }}
                    >
                      <i className="bi bi-pencil me-1" />
                      Edit Details
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger"
                      onClick={() => {
                        setShowDetailsModal(false);
                        handleOpenCancel(selectedInterview);
                      }}
                    >
                      <i className="bi bi-x-circle me-1" />
                      Cancel Interview
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. EDIT / RESCHEDULE MODAL                                               */}
      {/* ========================================================================= */}
      {showEditModal && selectedInterview && (
        <div
          className="modal fade show d-block"
          style={{ backgroundColor: "rgba(0,0,0,0.5)", zIndex: 1050 }}
          tabIndex="-1"
          role="dialog"
          aria-modal="true"
        >
          <div className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
            <div className="modal-content shadow-lg border-0">
              <div className="modal-header border-bottom">
                <h5 className="modal-title fw-bold text-dark d-flex align-items-center gap-2">
                  <i className="bi bi-pencil-square text-primary" />
                  <span>Edit / Reschedule Interview</span>
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowEditModal(false)}
                />
              </div>

              <form onSubmit={handleEditSubmit}>
                <div className="modal-body p-4 custom-scroll" style={{ maxHeight: "70vh" }}>
                  <div className="mb-3">
                    <label className="form-label fw-semibold small text-dark">
                      Interview Title <span className="text-danger">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={editForm.title}
                      onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                      required
                    />
                  </div>

                  <div className="row g-2 mb-3">
                    <div className="col-12 col-md-4">
                      <label className="form-label fw-semibold small text-dark">Format</label>
                      <select
                        className="form-select form-select-sm"
                        value={editForm.interviewType}
                        onChange={(e) => setEditForm({ ...editForm, interviewType: e.target.value })}
                      >
                        <option value="ONLINE">Online Video</option>
                        <option value="IN_PERSON">In-Person</option>
                        <option value="PHONE">Phone Call</option>
                      </select>
                    </div>

                    <div className="col-12 col-md-5">
                      <label className="form-label fw-semibold small text-dark">Date & Time</label>
                      <input
                        type="datetime-local"
                        className="form-control form-control-sm"
                        value={editForm.scheduledAt}
                        onChange={(e) => setEditForm({ ...editForm, scheduledAt: e.target.value })}
                        required
                      />
                    </div>

                    <div className="col-12 col-md-3">
                      <label className="form-label fw-semibold small text-dark">Duration</label>
                      <select
                        className="form-select form-select-sm"
                        value={editForm.duration}
                        onChange={(e) => setEditForm({ ...editForm, duration: e.target.value })}
                      >
                        <option value="15">15 mins</option>
                        <option value="30">30 mins</option>
                        <option value="45">45 mins</option>
                        <option value="60">60 mins</option>
                        <option value="90">90 mins</option>
                        <option value="120">120 mins</option>
                      </select>
                    </div>
                  </div>

                  {editForm.interviewType === "ONLINE" && (
                    <div className="mb-3">
                      <label className="form-label fw-semibold small text-dark">
                        Meeting Link <span className="text-muted fw-normal">(Optional - Interviqo Room is built-in)</span>
                      </label>
                      <input
                        type="url"
                        className="form-control form-control-sm"
                        placeholder="https://meet.google.com/..."
                        value={editForm.meetingLink}
                        onChange={(e) => setEditForm({ ...editForm, meetingLink: e.target.value })}
                      />
                    </div>
                  )}

                  {editForm.interviewType === "IN_PERSON" && (
                    <div className="mb-3">
                      <label className="form-label fw-semibold small text-dark">Location</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="Office meeting room location..."
                        value={editForm.location}
                        onChange={(e) => setEditForm({ ...editForm, location: e.target.value })}
                        required
                      />
                    </div>
                  )}

                  <div className="mb-3">
                    <label className="form-label fw-semibold small text-dark">Status</label>
                    <select
                      className="form-select form-select-sm"
                      value={editForm.status}
                      onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                    >
                      <option value="SCHEDULED">SCHEDULED</option>
                      <option value="IN_PROGRESS">IN PROGRESS</option>
                      <option value="COMPLETED">COMPLETED</option>
                      <option value="CANCELLED">CANCELLED</option>
                    </select>
                  </div>

                  <div className="mb-3">
                    <label className="form-label fw-semibold small text-dark">Instructions</label>
                    <textarea
                      className="form-control form-control-sm"
                      rows="2"
                      value={editForm.instructions}
                      onChange={(e) => setEditForm({ ...editForm, instructions: e.target.value })}
                    />
                  </div>

                  <div className="mb-2">
                    <label className="form-label fw-semibold small text-dark">
                      Reschedule / Update Reason Note
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="e.g. Rescheduled at candidate's request"
                      value={editForm.note}
                      onChange={(e) => setEditForm({ ...editForm, note: e.target.value })}
                    />
                  </div>
                </div>

                <div className="modal-footer border-top bg-light">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() => setShowEditModal(false)}
                    disabled={submitting}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-sm btn-primary"
                    disabled={submitting}
                  >
                    {submitting ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* 4. Interviewer Schedule & Calendar Modal */}
      {showInterviewerScheduleModal && (
        <div
          className="modal fade show d-block"
          style={{ backgroundColor: "rgba(0,0,0,0.55)" }}
          tabIndex="-1"
        >
          <div className="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable">
            <div className="modal-content shadow-lg border-0">
              <div className="modal-header bg-light border-bottom">
                <div className="d-flex align-items-center gap-2">
                  <div
                    className="rounded-circle bg-primary text-white d-flex align-items-center justify-content-center fw-bold"
                    style={{ width: "36px", height: "36px" }}
                  >
                    {selectedInterviewerForSchedule?.firstName?.[0] || "I"}
                    {selectedInterviewerForSchedule?.lastName?.[0] || ""}
                  </div>
                  <div>
                    <h5 className="modal-title fw-bold text-dark mb-0 fs-6">
                      {selectedInterviewerForSchedule?.firstName} {selectedInterviewerForSchedule?.lastName}'s Schedule
                    </h5>
                    <div className="text-muted small" style={{ fontSize: "11px" }}>
                      {selectedInterviewerForSchedule?.email}
                      {selectedInterviewerForSchedule?.skills?.length > 0 &&
                        ` • Skills: ${selectedInterviewerForSchedule.skills.join(", ")}`}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowInterviewerScheduleModal(false)}
                />
              </div>

              <div className="modal-body p-3">
                {loadingSchedule ? (
                  <div className="text-center py-5">
                    <div className="spinner-border text-primary" role="status">
                      <span className="visually-hidden">Loading schedule...</span>
                    </div>
                    <div className="text-muted small mt-2">Loading interviewer schedule...</div>
                  </div>
                ) : (
                  <>
                    {/* Stats metrics */}
                    <div className="row g-2 mb-3">
                      <div className="col-3">
                        <div className="p-2 border rounded bg-light text-center">
                          <div className="fw-bold text-dark fs-6">
                            {interviewerScheduleData?.stats?.total || 0}
                          </div>
                          <div className="text-muted small" style={{ fontSize: "10px" }}>Total Assigned</div>
                        </div>
                      </div>
                      <div className="col-3">
                        <div className="p-2 border rounded bg-info-subtle text-center">
                          <div className="fw-bold text-info-emphasis fs-6">
                            {interviewerScheduleData?.stats?.scheduled || 0}
                          </div>
                          <div className="text-info-emphasis small" style={{ fontSize: "10px" }}>Scheduled</div>
                        </div>
                      </div>
                      <div className="col-3">
                        <div className="p-2 border rounded bg-warning-subtle text-center">
                          <div className="fw-bold text-warning-emphasis fs-6">
                            {interviewerScheduleData?.stats?.inProgress || 0}
                          </div>
                          <div className="text-warning-emphasis small" style={{ fontSize: "10px" }}>In Progress</div>
                        </div>
                      </div>
                      <div className="col-3">
                        <div className="p-2 border rounded bg-success-subtle text-center">
                          <div className="fw-bold text-success-emphasis fs-6">
                            {interviewerScheduleData?.stats?.completed || 0}
                          </div>
                          <div className="text-success-emphasis small" style={{ fontSize: "10px" }}>Completed</div>
                        </div>
                      </div>
                    </div>

                    {/* Schedule List */}
                    <h6 className="fw-bold text-dark border-bottom pb-2 mb-2 small">
                      Scheduled & Upcoming Interviews
                    </h6>

                    {!interviewerScheduleData?.interviews || interviewerScheduleData.interviews.length === 0 ? (
                      <div className="text-center py-4 text-muted small">
                        <i className="bi bi-calendar-check fs-3 d-block mb-2 text-secondary" />
                        No interviews scheduled for this interviewer. They are currently completely free!
                      </div>
                    ) : (
                      <div className="table-responsive" style={{ minHeight: "320px" }}>
                        <table className="table table-sm table-hover align-middle mb-0">
                          <thead className="table-light small">
                            <tr>
                              <th>Round Title</th>
                              <th>Candidate</th>
                              <th>Requisition</th>
                              <th>Date & Time</th>
                              <th>Duration</th>
                              <th>Status</th>
                            </tr>
                          </thead>
                          <tbody className="small">
                            {interviewerScheduleData.interviews.map((iv) => (
                              <tr key={iv._id}>
                                <td>
                                  <span className="fw-semibold text-dark">{iv.title}</span>
                                </td>
                                <td>
                                  {iv.candidateId
                                    ? `${iv.candidateId.firstName || ""} ${iv.candidateId.lastName || ""}`
                                    : "Candidate"}
                                </td>
                                <td>{iv.jobId?.title || "Requisition"}</td>
                                <td>
                                  <div>{new Date(iv.scheduledAt).toLocaleDateString()}</div>
                                  <div className="text-muted" style={{ fontSize: "11px" }}>
                                    {new Date(iv.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  </div>
                                </td>
                                <td>{iv.duration} mins</td>
                                <td>
                                  <span
                                    className={`badge ${
                                      iv.status === "SCHEDULED"
                                        ? "bg-info-subtle text-info border border-info-subtle"
                                        : iv.status === "IN_PROGRESS"
                                        ? "bg-warning-subtle text-warning border border-warning-subtle"
                                        : iv.status === "COMPLETED"
                                        ? "bg-success-subtle text-success border border-success-subtle"
                                        : "bg-secondary-subtle text-secondary"
                                    }`}
                                  >
                                    {iv.status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="modal-footer border-top bg-light">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  onClick={() => setShowInterviewerScheduleModal(false)}
                >
                  Close Schedule
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. RESCHEDULE INTERVIEW MODAL (Module C)                                 */}
      {/* ========================================================================= */}
      {showRescheduleModal && rescheduleInterviewTarget && (
        <div
          className="modal fade show d-block"
          style={{ backgroundColor: "rgba(0,0,0,0.55)", zIndex: 1060 }}
          tabIndex="-1"
          role="dialog"
          aria-modal="true"
        >
          <div className="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable">
            <div className="modal-content shadow-lg border-0">
              <div className="modal-header bg-warning-subtle border-bottom">
                <div>
                  <h5 className="modal-title fw-bold text-dark d-flex align-items-center gap-2 mb-1">
                    <i className="bi bi-calendar-event text-warning-emphasis" />
                    <span>Reschedule Interview Session</span>
                  </h5>
                  <div className="text-muted small">
                    Adjust date, time, and session logistics. Availability of assigned interviewers will be verified.
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowRescheduleModal(false)}
                />
              </div>

              <form onSubmit={handleRescheduleSubmit}>
                <div className="modal-body p-4 custom-scroll" style={{ maxHeight: "70vh" }}>
                  {rescheduleError && (
                    <div className="alert alert-danger d-flex align-items-center gap-2 py-2 mb-3 small">
                      <i className="bi bi-exclamation-triangle-fill flex-shrink-0" />
                      <div>{rescheduleError}</div>
                    </div>
                  )}

                  {/* Summary card */}
                  <div className="p-3 bg-light rounded border mb-3">
                    <div className="row g-2 small">
                      <div className="col-12 col-md-6">
                        <span className="text-muted d-block">Candidate:</span>
                        <strong className="text-dark">
                          {rescheduleInterviewTarget.candidateId?.firstName} {rescheduleInterviewTarget.candidateId?.lastName}
                        </strong>{" "}
                        <span className="text-muted">({rescheduleInterviewTarget.candidateId?.email})</span>
                      </div>
                      <div className="col-12 col-md-6">
                        <span className="text-muted d-block">Position:</span>
                        <strong className="text-dark">{rescheduleInterviewTarget.jobId?.title || "Requisition"}</strong>
                      </div>
                      <div className="col-12">
                        <span className="text-muted d-block">Current Schedule:</span>
                        <span className="badge bg-secondary-subtle text-secondary me-2">
                          {new Date(rescheduleInterviewTarget.scheduledAt).toLocaleString()} ({rescheduleInterviewTarget.duration}m)
                        </span>
                        <span className="text-muted">Type: {rescheduleInterviewTarget.interviewType}</span>
                      </div>
                    </div>
                  </div>

                  {/* New Date, Time & Duration */}
                  <div className="row g-3 mb-3">
                    <div className="col-12 col-md-6">
                      <label className="form-label fw-semibold small text-dark">
                        New Date & Time <span className="text-danger">*</span>
                      </label>
                      <input
                        type="datetime-local"
                        className="form-control form-control-sm"
                        min={new Date().toISOString().slice(0, 16)}
                        value={rescheduleForm.scheduledAt}
                        onChange={(e) => setRescheduleForm({ ...rescheduleForm, scheduledAt: e.target.value })}
                        required
                      />
                      <div className="form-text small" style={{ fontSize: "11px" }}>
                        Timezone: {rescheduleForm.timezone}
                      </div>
                    </div>

                    <div className="col-12 col-md-6">
                      <label className="form-label fw-semibold small text-dark">
                        Duration <span className="text-danger">*</span>
                      </label>
                      <select
                        className="form-select form-select-sm"
                        value={rescheduleForm.duration}
                        onChange={(e) => setRescheduleForm({ ...rescheduleForm, duration: e.target.value })}
                      >
                        <option value="15">15 minutes</option>
                        <option value="30">30 minutes</option>
                        <option value="45">45 minutes</option>
                        <option value="60">60 minutes (1 hr)</option>
                        <option value="90">90 minutes (1.5 hrs)</option>
                        <option value="120">120 minutes (2 hrs)</option>
                      </select>
                    </div>
                  </div>

                  {/* Format & Details */}
                  <div className="row g-3 mb-3">
                    <div className="col-12 col-md-4">
                      <label className="form-label fw-semibold small text-dark">Format</label>
                      <select
                        className="form-select form-select-sm"
                        value={rescheduleForm.interviewType}
                        onChange={(e) => setRescheduleForm({ ...rescheduleForm, interviewType: e.target.value })}
                      >
                        <option value="ONLINE">Online Video</option>
                        <option value="IN_PERSON">In-Person</option>
                        <option value="PHONE">Phone Call</option>
                      </select>
                    </div>

                    <div className="col-12 col-md-8">
                      {rescheduleForm.interviewType === "ONLINE" ? (
                        <>
                          <label className="form-label fw-semibold small text-dark">
                            Meeting Link <span className="text-muted fw-normal">(Optional - Interviqo Room is built-in)</span>
                          </label>
                          <input
                            type="url"
                            className="form-control form-control-sm"
                            placeholder="https://meet.google.com/..."
                            value={rescheduleForm.meetingLink}
                            onChange={(e) => setRescheduleForm({ ...rescheduleForm, meetingLink: e.target.value })}
                          />
                        </>
                      ) : rescheduleForm.interviewType === "IN_PERSON" ? (
                        <>
                          <label className="form-label fw-semibold small text-dark">
                            Physical Location <span className="text-danger">*</span>
                          </label>
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            placeholder="Conference Room 3B, Headquarters..."
                            value={rescheduleForm.location}
                            onChange={(e) => setRescheduleForm({ ...rescheduleForm, location: e.target.value })}
                            required
                          />
                        </>
                      ) : (
                        <>
                          <label className="form-label fw-semibold small text-dark">Contact Phone (Optional)</label>
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            placeholder="Phone number / instructions"
                            value={rescheduleForm.location || ""}
                            onChange={(e) => setRescheduleForm({ ...rescheduleForm, location: e.target.value })}
                          />
                        </>
                      )}
                    </div>
                  </div>

                  {/* Assigned Interviewers Panel Check */}
                  {rescheduleInterviewTarget.interviewers?.length > 0 && (
                    <div className="mb-3 p-3 border rounded bg-white">
                      <div className="d-flex align-items-center justify-content-between mb-2">
                        <span className="fw-semibold small text-dark">
                          Assigned Interviewers ({rescheduleInterviewTarget.interviewers.length})
                        </span>
                        {loadingAvailability && (
                          <span className="text-muted small">
                            <span className="spinner-border spinner-border-sm me-1" />
                            Checking availability...
                          </span>
                        )}
                      </div>
                      <div className="d-flex flex-wrap gap-2">
                        {rescheduleInterviewTarget.interviewers.map((int) => {
                          const id = int._id || int;
                          const availInfo = availabilityMap[id];
                          const hasConflict = availInfo && !availInfo.available;
                          return (
                            <div
                              key={id}
                              className={`p-2 border rounded small d-flex align-items-center gap-2 ${
                                hasConflict ? "border-danger bg-danger-subtle text-danger-emphasis" : "bg-light"
                              }`}
                            >
                              <i
                                className={`bi ${
                                  hasConflict ? "bi-exclamation-octagon-fill text-danger" : "bi-check-circle-fill text-success"
                                }`}
                              />
                              <div>
                                <strong className="d-block">
                                  {int.firstName} {int.lastName}
                                </strong>
                                <span style={{ fontSize: "11px" }}>
                                  {hasConflict ? availInfo.conflictReason || "Busy in this slot" : "Available in new slot"}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Reschedule Reason */}
                  <div className="mb-3">
                    <label className="form-label fw-semibold small text-dark">
                      Reason for Rescheduling
                    </label>
                    <textarea
                      className="form-control form-control-sm"
                      rows="2"
                      placeholder="e.g., Candidate requested reschedule due to scheduling conflict"
                      value={rescheduleForm.rescheduleReason}
                      onChange={(e) => setRescheduleForm({ ...rescheduleForm, rescheduleReason: e.target.value })}
                    />
                    <div className="form-text small" style={{ fontSize: "11px" }}>
                      This reason will be recorded in the immutable audit history and included in participant emails.
                    </div>
                  </div>

                  {/* Updated Candidate Instructions */}
                  <div className="mb-2">
                    <label className="form-label fw-semibold small text-dark">
                      Updated Candidate Instructions (Optional)
                    </label>
                    <textarea
                      className="form-control form-control-sm"
                      rows="2"
                      placeholder="Additional instructions for the candidate..."
                      value={rescheduleForm.instructions}
                      onChange={(e) => setRescheduleForm({ ...rescheduleForm, instructions: e.target.value })}
                    />
                  </div>
                </div>

                <div className="modal-footer border-top bg-light">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() => setShowRescheduleModal(false)}
                    disabled={reschedulingLoading}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-sm btn-warning fw-semibold text-dark"
                    disabled={reschedulingLoading}
                  >
                    {reschedulingLoading ? (
                      <>
                        <span className="spinner-border spinner-border-sm me-1" />
                        Rescheduling...
                      </>
                    ) : (
                      <>
                        <i className="bi bi-check2-circle me-1" />
                        Confirm Reschedule
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 6. CANCEL INTERVIEW MODAL (Module C)                                     */}
      {/* ========================================================================= */}
      {showCancelModal && interviewToCancel && (
        <div
          className="modal fade show d-block"
          style={{ backgroundColor: "rgba(0,0,0,0.6)", zIndex: 1070 }}
          tabIndex="-1"
          role="dialog"
          aria-modal="true"
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content shadow-lg border-0">
              <div className="modal-header bg-danger text-white border-0">
                <h5 className="modal-title fw-bold d-flex align-items-center gap-2 fs-6">
                  <i className="bi bi-x-octagon-fill" />
                  <span>Cancel Scheduled Interview</span>
                </h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => setShowCancelModal(false)}
                />
              </div>

              <form onSubmit={handleCancelSubmit}>
                <div className="modal-body p-4">
                  {cancelError && (
                    <div className="alert alert-danger d-flex align-items-center gap-2 py-2 mb-3 small">
                      <i className="bi bi-exclamation-triangle-fill flex-shrink-0" />
                      <div>{cancelError}</div>
                    </div>
                  )}

                  <p className="text-dark mb-2">
                    Are you sure you want to cancel the interview round{" "}
                    <strong>"{interviewToCancel.title}"</strong>?
                  </p>

                  <div className="p-3 bg-light rounded border mb-3 small">
                    <div>
                      <strong>Candidate:</strong>{" "}
                      {interviewToCancel.candidateId?.firstName} {interviewToCancel.candidateId?.lastName}
                    </div>
                    <div>
                      <strong>Requisition:</strong> {interviewToCancel.jobId?.title}
                    </div>
                    <div>
                      <strong>Scheduled For:</strong>{" "}
                      {new Date(interviewToCancel.scheduledAt).toLocaleString()}
                    </div>
                  </div>

                  <div className="alert alert-warning py-2 px-3 small mb-3">
                    <i className="bi bi-info-circle me-1" />
                    <strong>Note:</strong> Cancelling this interview will immediately release all reserved time slots for assigned interviewers and send cancellation emails to all participants.
                  </div>

                  <div className="mb-2">
                    <label className="form-label fw-bold small text-dark">
                      Cancellation Reason <span className="text-danger">*</span>
                    </label>
                    <textarea
                      className="form-control form-control-sm"
                      rows="3"
                      placeholder="Please specify why this interview is being cancelled (minimum 3 characters)..."
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      required
                      minLength={3}
                    />
                    <div className="form-text small" style={{ fontSize: "11px" }}>
                      This reason is recorded in the permanent audit trail and included in notifications.
                    </div>
                  </div>
                </div>

                <div className="modal-footer border-top bg-light">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() => setShowCancelModal(false)}
                    disabled={cancellingLoading}
                  >
                    Keep Interview
                  </button>
                  <button
                    type="submit"
                    className="btn btn-sm btn-danger fw-semibold"
                    disabled={cancellingLoading || !cancelReason.trim() || cancelReason.trim().length < 3}
                  >
                    {cancellingLoading ? (
                      <>
                        <span className="spinner-border spinner-border-sm me-1" />
                        Cancelling...
                      </>
                    ) : (
                      <>
                        <i className="bi bi-trash me-1" />
                        Confirm Cancellation
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 7. AUDIT HISTORY TIMELINE MODAL (Module C)                                */}
      {/* ========================================================================= */}
      {showHistoryModal && (
        <div
          className="modal fade show d-block"
          style={{ backgroundColor: "rgba(0,0,0,0.55)", zIndex: 1065 }}
          tabIndex="-1"
          role="dialog"
          aria-modal="true"
        >
          <div className="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable">
            <div className="modal-content shadow-lg border-0">
              <div className="modal-header border-bottom bg-light">
                <div>
                  <h5 className="modal-title fw-bold text-dark d-flex align-items-center gap-2 mb-1">
                    <i className="bi bi-clock-history text-primary" />
                    <span>Interview Audit History & Timeline</span>
                  </h5>
                  <div className="text-muted small">
                    {historyData ? historyData.title : selectedInterviewForHistory?.title} • Complete immutable audit trail
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowHistoryModal(false)}
                />
              </div>

              <div className="modal-body p-4 custom-scroll" style={{ maxHeight: "70vh" }}>
                {loadingHistory ? (
                  <div className="text-center py-5">
                    <div className="spinner-border text-primary" role="status">
                      <span className="visually-hidden">Loading audit history...</span>
                    </div>
                    <div className="text-muted small mt-2">Loading audit trail...</div>
                  </div>
                ) : !historyData || !historyData.history || historyData.history.length === 0 ? (
                  <div className="text-center py-5 text-muted small">
                    <i className="bi bi-journal-x fs-2 d-block mb-2 text-secondary" />
                    No change records found for this interview.
                  </div>
                ) : (
                  <div>
                    {/* Header metrics */}
                    <div className="d-flex align-items-center justify-content-between p-3 bg-light rounded border mb-4 small">
                      <div>
                        <span className="text-muted d-block">Current Status</span>
                        <span
                          className={`badge rounded-pill border px-2 py-1 ${
                            historyData.status === "SCHEDULED"
                              ? "bg-primary-subtle text-primary border-primary-subtle"
                              : historyData.status === "IN_PROGRESS"
                              ? "bg-warning-subtle text-warning-emphasis border-warning-subtle"
                              : historyData.status === "COMPLETED"
                              ? "bg-success-subtle text-success border-success-subtle"
                              : "bg-danger-subtle text-danger border-danger-subtle"
                          }`}
                        >
                          {historyData.status}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted d-block">Candidate</span>
                        <strong className="text-dark">
                          {historyData.candidate?.firstName} {historyData.candidate?.lastName}
                        </strong>
                      </div>
                      <div>
                        <span className="text-muted d-block">Requisition</span>
                        <strong className="text-dark">{historyData.job?.title || "Requisition"}</strong>
                      </div>
                      <div>
                        <span className="text-muted d-block">Total Audit Events</span>
                        <span className="badge bg-secondary">{historyData.totalHistoryEntries}</span>
                      </div>
                    </div>

                    {/* Timeline List */}
                    <div className="timeline-container position-relative ps-4">
                      {/* Vertical line indicator */}
                      <div
                        className="position-absolute bg-secondary-subtle"
                        style={{
                          left: "14px",
                          top: "10px",
                          bottom: "10px",
                          width: "2px",
                        }}
                      />

                      {historyData.history.map((entry, idx) => {
                        const action = entry.action || "UPDATED";
                        const isRescheduled = action === "RESCHEDULED";
                        const isCancelled = action === "CANCELLED";
                        const isCreated = action === "CREATED";
                        const isAssigned = action === "INTERVIEWERS_ASSIGNED";
                        const isRemoved = action === "INTERVIEWER_REMOVED";

                        const badgeClass = isCreated
                          ? "bg-primary-subtle text-primary border-primary-subtle"
                          : isRescheduled
                          ? "bg-warning-subtle text-warning-emphasis border-warning-subtle"
                          : isCancelled
                          ? "bg-danger-subtle text-danger border-danger-subtle"
                          : isAssigned
                          ? "bg-info-subtle text-info-emphasis border-info-subtle"
                          : isRemoved
                          ? "bg-secondary-subtle text-secondary border-secondary-subtle"
                          : "bg-light text-dark border";

                        const iconClass = isCreated
                          ? "bi-plus-circle-fill text-primary"
                          : isRescheduled
                          ? "bi-arrow-repeat text-warning-emphasis"
                          : isCancelled
                          ? "bi-x-circle-fill text-danger"
                          : isAssigned
                          ? "bi-person-plus-fill text-info"
                          : isRemoved
                          ? "bi-person-dash-fill text-secondary"
                          : "bi-pencil-fill text-secondary";

                        return (
                          <div key={idx} className="position-relative mb-4">
                            {/* Dot icon */}
                            <div
                              className="position-absolute bg-white rounded-circle d-flex align-items-center justify-content-center shadow-sm"
                              style={{
                                left: "-32px",
                                top: "0px",
                                width: "24px",
                                height: "24px",
                                border: "2px solid #cbd5e1",
                              }}
                            >
                              <i className={`bi ${iconClass}`} style={{ fontSize: "12px" }} />
                            </div>

                            <div className="card border shadow-sm">
                              <div className="card-header bg-light py-2 px-3 d-flex flex-wrap align-items-center justify-content-between gap-2 border-bottom">
                                <div className="d-flex align-items-center gap-2">
                                  <span className={`badge border ${badgeClass}`}>{action}</span>
                                  <span className="fw-semibold text-dark small">
                                    {entry.changedByName ||
                                      (entry.changedBy?.firstName
                                        ? `${entry.changedBy.firstName} ${entry.changedBy.lastName || ""}`
                                        : "Recruiter")}
                                  </span>
                                </div>
                                <span className="text-muted small" style={{ fontSize: "11px" }}>
                                  <i className="bi bi-clock me-1" />
                                  {new Date(entry.changedAt).toLocaleString()}
                                </span>
                              </div>

                              <div className="card-body p-3 small">
                                {entry.reason && (
                                  <div className="mb-2 p-2 rounded bg-light border-start border-3 border-primary">
                                    <strong className="text-dark d-block">Reason:</strong>
                                    <span className="text-dark">{entry.reason}</span>
                                  </div>
                                )}

                                {entry.note && !entry.reason && (
                                  <div className="text-muted mb-2">{entry.note}</div>
                                )}

                                {/* Reschedule Comparison */}
                                {isRescheduled && entry.previousDetails && entry.updatedDetails && (
                                  <div className="row g-2 p-2 rounded bg-warning-subtle border border-warning-subtle mt-2">
                                    <div className="col-12 col-md-6">
                                      <span className="text-muted d-block" style={{ fontSize: "11px" }}>
                                        Previous Schedule:
                                      </span>
                                      <div className="text-decoration-line-through text-muted fw-semibold">
                                        {new Date(entry.previousDetails.scheduledAt).toLocaleString()} (
                                        {entry.previousDetails.duration}m)
                                      </div>
                                      <div className="text-muted" style={{ fontSize: "11px" }}>
                                        Type: {entry.previousDetails.interviewType}
                                      </div>
                                    </div>
                                    <div className="col-12 col-md-6">
                                      <span className="text-success-emphasis d-block" style={{ fontSize: "11px" }}>
                                        Rescheduled To:
                                      </span>
                                      <div className="text-success fw-bold">
                                        {new Date(entry.updatedDetails.scheduledAt).toLocaleString()} (
                                        {entry.updatedDetails.duration}m)
                                      </div>
                                      <div className="text-success-emphasis" style={{ fontSize: "11px" }}>
                                        Type: {entry.updatedDetails.interviewType}
                                      </div>
                                    </div>
                                  </div>
                                )}

                                {/* Cancellation Details */}
                                {isCancelled && (
                                  <div className="p-2 rounded bg-danger-subtle border border-danger-subtle text-danger-emphasis mt-2">
                                    <i className="bi bi-info-circle-fill me-1" />
                                    <span>Time slot released. Participants notified.</span>
                                  </div>
                                )}

                                {/* General Changes Object if present */}
                                {entry.changes && Object.keys(entry.changes).length > 0 && !isRescheduled && (
                                  <div className="mt-2 text-muted" style={{ fontSize: "11px" }}>
                                    <span className="fw-semibold text-dark">Modified Attributes:</span>{" "}
                                    {Object.keys(entry.changes).join(", ")}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="modal-footer border-top bg-light">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  onClick={() => setShowHistoryModal(false)}
                >
                  Close Audit Trail
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Candidate Evaluation Summary Modal (Module D) */}
      <EvaluationSummaryModal
        applicationId={selectedSummaryAppId}
        isOpen={showEvaluationSummary}
        onClose={() => {
          setShowEvaluationSummary(false);
          setSelectedSummaryAppId(null);
        }}
      />
      {/* Interview Recordings & Session Audit Modal (Module E) */}
      <RecordingSessionModal
        interviewId={selectedRecordingInterviewId}
        isOpen={showRecordingModal}
        onClose={() => {
          setShowRecordingModal(false);
          setSelectedRecordingInterviewId(null);
        }}
      />
      {/* AI Interview Summary Modal (Module E) */}
      <InterviewSummaryModal
        isOpen={showAiSummaryModal}
        onClose={() => {
          setShowAiSummaryModal(false);
          setSelectedSummaryInterview(null);
        }}
        interviewId={selectedSummaryInterview?._id}
        candidateName={
          selectedSummaryInterview?.candidateId?.fullName ||
          selectedSummaryInterview?.candidateId?.name ||
          (selectedSummaryInterview?.candidateId?.firstName
            ? `${selectedSummaryInterview.candidateId.firstName} ${selectedSummaryInterview.candidateId.lastName || ""}`.trim()
            : "Candidate")
        }
        jobTitle={selectedSummaryInterview?.jobId?.title || "Target Role"}
      />
    </div>
  );
}
