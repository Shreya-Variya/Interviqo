import api from "./api";
import { authStorage } from "../utils/authStorage";

const BASE_URL = "/interview-rooms";

/**
 * Fetch session lifecycle audit and event history for an interview
 */
export const getInterviewSessions = async (interviewId) => {
  const response = await api.get(`${BASE_URL}/${interviewId}/sessions`);
  return response.data;
};

/**
 * Fetch all completed/processing recordings for an interview
 */
export const getInterviewRecordings = async (interviewId) => {
  const response = await api.get(`${BASE_URL}/${interviewId}/recordings`);
  return response.data;
};

/**
 * Request recording consent from participants (Host only)
 */
export const requestRecordingConsent = async (interviewId) => {
  const response = await api.post(`${BASE_URL}/${interviewId}/recording/request-consent`);
  return response.data;
};

/**
 * Submit participant recording consent (Candidate or Interviewer)
 */
export const submitRecordingConsent = async (interviewId, { consentGiven, note } = {}) => {
  const response = await api.post(`${BASE_URL}/${interviewId}/recording/consent`, {
    consentGiven: Boolean(consentGiven),
    note: note || "",
  });
  return response.data;
};

/**
 * Revoke participant recording consent mid-session
 */
export const revokeRecordingConsent = async (interviewId, reason) => {
  const response = await api.post(`${BASE_URL}/${interviewId}/recording/revoke-consent`, {
    reason: reason || "Consent revoked by participant",
  });
  return response.data;
};

/**
 * Start recording session (Host only, verifies explicit consent)
 */
export const startRecording = async (interviewId, metadata = {}) => {
  const response = await api.post(`${BASE_URL}/${interviewId}/recording/start`, { metadata });
  return response.data;
};

/**
 * Stop recording session (Host only)
 */
export const stopRecording = async (interviewId, recordingId, reason) => {
  const response = await api.post(`${BASE_URL}/${interviewId}/recording/stop`, {
    recordingId,
    reason: reason || "Stopped by host",
  });
  return response.data;
};

/**
 * Pause active recording session (Host only)
 */
export const pauseRecording = async (interviewId, recordingId) => {
  const response = await api.post(`${BASE_URL}/${interviewId}/recording/pause`, { recordingId });
  return response.data;
};

/**
 * Resume paused recording session (Host only)
 */
export const resumeRecording = async (interviewId, recordingId) => {
  const response = await api.post(`${BASE_URL}/${interviewId}/recording/resume`, { recordingId });
  return response.data;
};

/**
 * Download recording file using authenticated Blob request with direct URL fallback
 */
export const downloadRecordingFile = async (recordingId, fileName = "recording.webm") => {
  try {
    const response = await api.get(`/recordings/${recordingId}/download`, {
      responseType: "blob",
    });
    const contentType = response.headers["content-type"] || "video/webm";
    const blob = new Blob([response.data], { type: contentType });
    const blobUrl = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = blobUrl;
    link.setAttribute("download", fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => {
      try {
        window.URL.revokeObjectURL(blobUrl);
      } catch (_) {}
    }, 7000);
  } catch (err) {
    console.warn("Blob download failed, using direct download URL fallback:", err);
    const downloadUrl = getRecordingDownloadUrl(recordingId);
    const link = document.createElement("a");
    link.href = downloadUrl;
    link.setAttribute("download", fileName);
    link.setAttribute("target", "_blank");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
};

/**
 * Upload recorded media blob (WebM/MP4)
 */
export const uploadRecordingFile = async (interviewId, formData, onUploadProgress) => {
  const response = await api.post(`${BASE_URL}/${interviewId}/recording/upload`, formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
    onUploadProgress,
  });
  return response.data;
};

/**
 * Build authenticated streaming URL for HTML5 <video>
 */
export const getRecordingStreamUrl = (recordingId) => {
  const token = authStorage.getAccessToken();
  const apiBase =
    import.meta.env.VITE_API_BASE_URL ||
    (typeof window !== "undefined" ? `${window.location.origin}/api` : "/api");
  const cleanedBase = apiBase.endsWith("/") ? apiBase.slice(0, -1) : apiBase;
  return `${cleanedBase}/recordings/${recordingId}/stream${token ? `?token=${encodeURIComponent(token)}` : ""}`;
};

/**
 * Build authenticated download URL
 */
export const getRecordingDownloadUrl = (recordingId) => {
  const token = authStorage.getAccessToken();
  const apiBase =
    import.meta.env.VITE_API_BASE_URL ||
    (typeof window !== "undefined" ? `${window.location.origin}/api` : "/api");
  const cleanedBase = apiBase.endsWith("/") ? apiBase.slice(0, -1) : apiBase;
  return `${cleanedBase}/recordings/${recordingId}/download${token ? `?token=${encodeURIComponent(token)}` : ""}`;
};

/**
 * Delete a recording (Admin / Recruiter only)
 */
export const deleteRecording = async (recordingId) => {
  const response = await api.delete(`/recordings/${recordingId}`);
  return response.data;
};
