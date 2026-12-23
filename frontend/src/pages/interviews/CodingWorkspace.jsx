import { useState, useEffect, useRef, useCallback } from "react";
import Editor, { loader } from "@monaco-editor/react";
import {
  getCodingSession,
  updateCodingSession,
  runCodeSession,
  saveCodeSnapshot,
  addCustomCodingQuestion,
} from "../../services/interviewRoomService";
import CodingEvaluationModal from "../../components/coding/CodingEvaluationModal";

// Preload Monaco Editor scripts in background for instant responsiveness
loader.init().catch((err) => console.warn("Monaco pre-initialization notice:", err));

const LANGUAGE_CONFIG = {
  javascript: { label: "JavaScript (Node.js)", monaco: "javascript" },
  python: { label: "Python 3", monaco: "python" },
  java: { label: "Java (OpenJDK 17)", monaco: "java" },
  cpp: { label: "C++ (GCC 14)", monaco: "cpp" },
};

const FALLBACK_STARTER_CODE = {
  javascript: `// JavaScript Solution\nfunction solution() {\n  // Write your code here\n  return true;\n}\n\nconsole.log(solution());\n`,
  python: `# Python Solution\ndef solution():\n    # Write your code here\n    return True\n\nprint(solution())\n`,
  java: `// Java Solution\npublic class Solution {\n    public static void main(String[] args) {\n        System.out.println("Hello World");\n    }\n}\n`,
  cpp: `// C++ Solution\n#include <iostream>\nusing namespace std;\n\nint main() {\n    cout << "Hello World" << endl;\n    return 0;\n}\n`,
};

export default function CodingWorkspace({
  interviewId,
  socket,
  currentUser,
  isHost,
  videoHeader,
}) {
  // Session & Workspace states
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [language, setLanguage] = useState("javascript");
  const [code, setCode] = useState(FALLBACK_STARTER_CODE.javascript);
  const [activeQuestion, setActiveQuestion] = useState(null);
  const [allQuestions, setAllQuestions] = useState([]);
  const [activeTab, setActiveTab] = useState("problem"); // "problem" | "results" | "customInput" | "questions"
  const [customInput, setCustomInput] = useState("");
  const [peerActivity, setPeerActivity] = useState(null); // { name, role, action, time }

  // Execution states
  const [isRunning, setIsRunning] = useState(false);
  const [executionResult, setExecutionResult] = useState(null);
  const [selectedTestCaseIndex, setSelectedTestCaseIndex] = useState(0);

  // Snapshot modal state
  const [showSnapshotModal, setShowSnapshotModal] = useState(false);
  const [snapshotLabel, setSnapshotLabel] = useState("");
  const [savingSnapshot, setSavingSnapshot] = useState(false);
  const [snapshotSuccess, setSnapshotSuccess] = useState("");
  const [copySuccess, setCopySuccess] = useState(false);
  const [showAiEvalModal, setShowAiEvalModal] = useState(false);

  // Custom Problem modal state
  const [showAddQuestionModal, setShowAddQuestionModal] = useState(false);
  const [addingQuestion, setAddingQuestion] = useState(false);
  const [customQuestionForm, setCustomQuestionForm] = useState({
    title: "",
    difficulty: "Medium",
    category: "Algorithms",
    description: "",
    sampleInput: "",
    expectedOutput: "",
  });

  // Debounced auto-save timer ref
  const saveDebounceTimerRef = useRef(null);
  const isRemoteUpdateRef = useRef(false);

  // ---------------------------------------------------------------------------
  // 1. Initial Session Load
  // ---------------------------------------------------------------------------
  const loadSession = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await getCodingSession(interviewId);
      if (res.success && res.data) {
        const { session, activeQuestion: question, allQuestions: questions } = res.data;
        setLanguage(session.language || "javascript");
        setCode(session.code || question?.starterCode?.javascript || "");
        setActiveQuestion(question);
        setAllQuestions(questions || []);
        setCustomInput(session.customInput || "");

        // Load latest execution if present
        if (session.executionHistory && session.executionHistory.length > 0) {
          const latest = session.executionHistory[session.executionHistory.length - 1];
          setExecutionResult(latest);
        }
      }
    } catch (err) {
      console.error("Failed to load coding session:", err);
      setError(err.response?.data?.message || "Failed to load coding workspace");
    } finally {
      setLoading(false);
    }
  }, [interviewId]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  // ---------------------------------------------------------------------------
  // 2. Real-Time Socket Listeners for Code Synchronization
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (!socket) return;

    // Listen for code changes from peers
    const handleCodeUpdate = (data) => {
      if (!data) return;
      isRemoteUpdateRef.current = true;
      setCode(data.code || "");
      if (data.language) setLanguage(data.language);

      if (data.updatedBy) {
        setPeerActivity({
          name: data.updatedBy.name,
          role: data.updatedBy.role,
          action: "is editing code",
          time: new Date(),
        });
      }
      setTimeout(() => {
        isRemoteUpdateRef.current = false;
      }, 50);
    };

    // Listen for language changes
    const handleLanguageUpdated = (data) => {
      if (!data || !data.language) return;
      setLanguage(data.language);
      if (data.code || data.starterCode) {
        setCode(data.code || data.starterCode);
      }
      if (data.updatedBy) {
        setPeerActivity({
          name: data.updatedBy.name,
          role: data.updatedBy.role,
          action: `switched language to ${data.language}`,
          time: new Date(),
        });
      }
    };

    // Listen for question updates (by interviewer/host)
    const handleQuestionUpdated = (data) => {
      if (!data || !data.question) return;
      setActiveQuestion(data.question);
      if (data.starterCode) {
        setCode(data.starterCode);
      }
      if (data.updatedBy) {
        setPeerActivity({
          name: data.updatedBy.name,
          role: data.updatedBy.role,
          action: `switched question to "${data.question.title}"`,
          time: new Date(),
        });
      }
    };

    // Listen for newly added custom questions
    const handleQuestionAdded = (data) => {
      if (!data || !data.question) return;
      if (Array.isArray(data.allQuestions)) {
        setAllQuestions(data.allQuestions);
      } else {
        setAllQuestions((prev) => {
          const qId = data.question.id || data.question._id;
          const exists = prev.some((q) => (q.id || q._id) === qId);
          return exists ? prev : [...prev, data.question];
        });
      }
      if (data.activeQuestion) {
        setActiveQuestion(data.activeQuestion);
      }
      if (data.starterCode) {
        setCode(data.starterCode);
      }
      if (data.addedBy) {
        setPeerActivity({
          name: data.addedBy.name,
          role: data.addedBy.role,
          action: `added custom problem "${data.question.title}"`,
          time: new Date(),
        });
      }
    };

    // Listen for code execution notification from peer
    const handleExecutionReceived = (data) => {
      if (!data || !data.executionData) return;
      setExecutionResult(data.executionData);
      setActiveTab("results");
      if (data.executedBy) {
        setPeerActivity({
          name: data.executedBy.name,
          role: data.executedBy.role,
          action: "executed test cases",
          time: new Date(),
        });
      }
    };

    socket.on("code:update", handleCodeUpdate);
    socket.on("code:language-updated", handleLanguageUpdated);
    socket.on("code:question-updated", handleQuestionUpdated);
    socket.on("code:question-added", handleQuestionAdded);
    socket.on("code:execution-received", handleExecutionReceived);

    return () => {
      socket.off("code:update", handleCodeUpdate);
      socket.off("code:language-updated", handleLanguageUpdated);
      socket.off("code:question-updated", handleQuestionUpdated);
      socket.off("code:question-added", handleQuestionAdded);
      socket.off("code:execution-received", handleExecutionReceived);
    };
  }, [socket]);

  // Clear peer activity indicator after 3 seconds
  useEffect(() => {
    if (!peerActivity) return;
    const timer = setTimeout(() => {
      setPeerActivity(null);
    }, 3000);
    return () => clearTimeout(timer);
  }, [peerActivity]);

  // ---------------------------------------------------------------------------
  // 3. Editor Change Handler with Real-Time Broadcast & Debounced Save
  // ---------------------------------------------------------------------------
  const handleEditorChange = (newCode) => {
    const updated = newCode || "";
    setCode(updated);

    if (isRemoteUpdateRef.current) return;

    // 1. Broadcast immediate real-time change to room peers via Socket.IO
    if (socket) {
      socket.emit("code:change", {
        interviewId,
        code: updated,
        language,
      });
    }

    // 2. Debounced HTTP persistence to database
    if (saveDebounceTimerRef.current) {
      clearTimeout(saveDebounceTimerRef.current);
    }
    saveDebounceTimerRef.current = setTimeout(() => {
      updateCodingSession(interviewId, {
        code: updated,
        language,
        activeQuestionId: activeQuestion?.id,
      }).catch((e) => console.error("Debounced code save error:", e.message));
    }, 2000);
  };

  // ---------------------------------------------------------------------------
  // 4. Language Change Handler
  // ---------------------------------------------------------------------------
  const handleLanguageChange = (newLang) => {
    setLanguage(newLang);

    // Get appropriate starter code for this question and new language
    const starter =
      activeQuestion?.starterCode?.[newLang] ||
      FALLBACK_STARTER_CODE[newLang] ||
      `// Write your ${newLang} code here\n`;

    setCode(starter);

    if (socket) {
      socket.emit("code:language-change", {
        interviewId,
        language: newLang,
        code: starter,
        starterCode: starter,
      });
      socket.emit("code:change", {
        interviewId,
        code: starter,
        language: newLang,
      });
    }

    updateCodingSession(interviewId, {
      language: newLang,
      code: starter,
      activeQuestionId: activeQuestion?.id,
    }).catch((e) => console.error("Language save error:", e.message));
  };

  // ---------------------------------------------------------------------------
  // 4B. Add Custom Problem Handler (Host Only)
  // ---------------------------------------------------------------------------
  const handleAddCustomQuestionSubmit = async (e) => {
    e.preventDefault();
    if (!customQuestionForm.title.trim() || !customQuestionForm.description.trim()) {
      alert("Please provide both a problem title and problem description");
      return;
    }

    setAddingQuestion(true);
    try {
      const payload = {
        title: customQuestionForm.title.trim(),
        difficulty: customQuestionForm.difficulty,
        category: customQuestionForm.category.trim() || "Custom",
        description: customQuestionForm.description.trim(),
        examples: customQuestionForm.sampleInput
          ? [
              {
                input: customQuestionForm.sampleInput.trim(),
                output: customQuestionForm.expectedOutput.trim(),
              },
            ]
          : [],
        testCases: customQuestionForm.sampleInput
          ? [
              {
                input: customQuestionForm.sampleInput.trim(),
                expectedOutput: customQuestionForm.expectedOutput.trim(),
              },
            ]
          : [],
      };

      // 1. Authoritative persistence via REST API
      const res = await addCustomCodingQuestion(interviewId, payload);
      const resData = res?.data || res;

      if (resData && resData.question) {
        if (Array.isArray(resData.allQuestions)) {
          setAllQuestions(resData.allQuestions);
        }
        if (resData.activeQuestion) {
          setActiveQuestion(resData.activeQuestion);
        }
        if (resData.starterCode) {
          setCode(resData.starterCode);
        }

        // 2. Broadcast to peer via Socket
        if (socket) {
          socket.emit("code:add-question", {
            interviewId,
            questionData: payload,
            result: resData,
          });
        }
      }

      setShowAddQuestionModal(false);
      setCustomQuestionForm({
        title: "",
        difficulty: "Medium",
        category: "Algorithms",
        description: "",
        sampleInput: "",
        expectedOutput: "",
      });
      setActiveTab("problem");
    } catch (err) {
      console.error("Failed to add custom problem:", err);
      alert(err.response?.data?.message || "Failed to add custom problem");
    } finally {
      setAddingQuestion(false);
    }
  };

  // ---------------------------------------------------------------------------
  // 5. Reset to Starter Code
  // ---------------------------------------------------------------------------
  const handleResetCode = () => {
    if (!activeQuestion) return;
    const starter = activeQuestion.starterCode?.[language] || "";
    if (!window.confirm("Reset editor to original starter code for this question?")) return;

    setCode(starter);

    if (socket) {
      socket.emit("code:change", {
        interviewId,
        code: starter,
        language,
      });
    }

    updateCodingSession(interviewId, {
      code: starter,
      language,
    }).catch(console.error);
  };

  // ---------------------------------------------------------------------------
  // 6. Copy Code Action
  // ---------------------------------------------------------------------------
  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    } catch (_) {
      // Fallback
    }
  };

  // ---------------------------------------------------------------------------
  // 7. Question Change Handler (Host Only)
  // ---------------------------------------------------------------------------
  const handleSelectQuestion = (qId) => {
    if (!isHost) return;
    const selected = allQuestions.find((q) => (q.id || q._id) === qId);
    if (!selected) return;

    if (
      !window.confirm(
        `Switch coding problem to "${selected.title}"? This will load the new starter code for both participants.`
      )
    ) {
      return;
    }

    if (socket) {
      socket.emit("code:question-change", {
        interviewId,
        questionId: selected.id || selected._id,
      });
    }
    setActiveTab("problem");
  };

  // ---------------------------------------------------------------------------
  // 8. Execute Code in Isolated Sandbox
  // ---------------------------------------------------------------------------
  const handleRunCode = async (runType = "testcases") => {
    if (!code || !code.trim()) {
      alert("Please write code before running.");
      return;
    }

    try {
      setIsRunning(true);
      setError("");

      const payload = {
        code,
        language,
        runType,
        customInput: runType === "custom" ? customInput : "",
      };

      const res = await runCodeSession(interviewId, payload);
      if (res.success && res.data) {
        setExecutionResult(res.data);
        setSelectedTestCaseIndex(0);
        setActiveTab("results");

        // Notify peer via socket
        if (socket) {
          socket.emit("code:execution-notify", {
            interviewId,
            executionData: res.data,
          });
        }
      }
    } catch (err) {
      console.error("Code execution failed:", err);
      setError(err.response?.data?.message || "Execution service encountered an error.");
    } finally {
      setIsRunning(false);
    }
  };

  // ---------------------------------------------------------------------------
  // 9. Save Code Snapshot
  // ---------------------------------------------------------------------------
  const handleSaveSnapshot = async (e) => {
    e.preventDefault();
    if (!snapshotLabel.trim()) return;

    try {
      setSavingSnapshot(true);
      const res = await saveCodeSnapshot(interviewId, snapshotLabel.trim());
      if (res.success) {
        setSnapshotSuccess("Code snapshot saved successfully!");
        setTimeout(() => {
          setSnapshotSuccess("");
          setShowSnapshotModal(false);
          setSnapshotLabel("");
        }, 1500);
      }
    } catch (err) {
      alert(err.response?.data?.message || "Failed to save snapshot.");
    } finally {
      setSavingSnapshot(false);
    }
  };

  return (
    <div className="d-flex flex-column h-100 w-100 overflow-hidden bg-dark text-light position-relative">
      {/* 1. DOCKED TOP PERSISTENT VIDEO PRESENCE FILMSTRIP */}
      {videoHeader && <div className="border-bottom border-secondary border-opacity-25">{videoHeader}</div>}

      {/* Real-time Workspace Syncing Banner */}
      {loading && (
        <div
          className="bg-primary bg-opacity-20 border-bottom border-primary border-opacity-30 px-3 py-1 d-flex align-items-center gap-2 small text-info"
          style={{ fontSize: "12px", zIndex: 10 }}
        >
          <span className="spinner-border spinner-border-sm" role="status" style={{ width: "12px", height: "12px" }} />
          <span>Synchronizing live coding workspace session...</span>
        </div>
      )}

      {/* 2. PEER REAL-TIME ACTIVITY BANNER */}
      {peerActivity && (
        <div
          className="bg-primary bg-opacity-25 border-bottom border-primary border-opacity-50 px-3 py-1.5 d-flex align-items-center justify-content-between small text-white animate-fade-in"
          style={{ fontSize: "12px", zIndex: 10 }}
        >
          <div className="d-flex align-items-center gap-2">
            <span className="spinner-grow spinner-grow-sm text-primary" role="status" style={{ width: "8px", height: "8px" }} />
            <span>
              <strong>{peerActivity.name}</strong> ({peerActivity.role}) {peerActivity.action}
            </span>
          </div>
          <span className="text-muted" style={{ fontSize: "11px" }}>Just now</span>
        </div>
      )}

      {/* 3. MAIN WORKSPACE CONTENT: SPLIT VIEW (LEFT PROBLEM/RESULTS, RIGHT MONACO EDITOR) */}
      <div className="flex-grow-1 d-flex overflow-hidden">
        {/* LEFT COLUMN: Problem Details / Test Results / Question Selector */}
        <div
          className="d-flex flex-column border-end border-secondary border-opacity-25 bg-slate-900 overflow-hidden"
          style={{ width: "42%", minWidth: "320px", maxWidth: "560px", backgroundColor: "#0f172a" }}
        >
          {/* Navigation Tabs */}
          <div className="d-flex align-items-center border-bottom border-secondary border-opacity-25 px-2 pt-2 bg-dark bg-opacity-50">
            <button
              type="button"
              className={`btn btn-sm py-1.5 px-3 rounded-top-2 border-0 fw-medium small ${
                activeTab === "problem"
                  ? "bg-secondary bg-opacity-25 text-white border-bottom border-primary border-2"
                  : "text-secondary"
              }`}
              onClick={() => setActiveTab("problem")}
            >
              <i className="bi bi-file-text me-1.5" />
              Problem
            </button>
            <button
              type="button"
              className={`btn btn-sm py-1.5 px-3 rounded-top-2 border-0 fw-medium small position-relative ${
                activeTab === "results"
                  ? "bg-secondary bg-opacity-25 text-white border-bottom border-primary border-2"
                  : "text-secondary"
              }`}
              onClick={() => setActiveTab("results")}
            >
              <i className="bi bi-terminal me-1.5" />
              Output & Tests
              {executionResult && (
                <span
                  className={`badge rounded-pill ms-1.5 ${
                    executionResult.status === "PASSED" ? "bg-success" : "bg-danger"
                  }`}
                  style={{ fontSize: "10px" }}
                >
                  {executionResult.passedCount}/{executionResult.totalCount}
                </span>
              )}
            </button>
            <button
              type="button"
              className={`btn btn-sm py-1.5 px-3 rounded-top-2 border-0 fw-medium small ${
                activeTab === "customInput"
                  ? "bg-secondary bg-opacity-25 text-white border-bottom border-primary border-2"
                  : "text-secondary"
              }`}
              onClick={() => setActiveTab("customInput")}
            >
              <i className="bi bi-sliders me-1.5" />
              Custom Run
            </button>
            {isHost && (
              <button
                type="button"
                className={`btn btn-sm py-1.5 px-3 rounded-top-2 border-0 fw-medium small ${
                  activeTab === "questions"
                    ? "bg-secondary bg-opacity-25 text-white border-bottom border-primary border-2"
                    : "text-secondary"
                }`}
                onClick={() => setActiveTab("questions")}
              >
                <i className="bi bi-collection me-1.5" />
                Question Bank
              </button>
            )}
          </div>

          {/* Tab 1: Problem Description */}
          {activeTab === "problem" && activeQuestion && (
            <div className="flex-grow-1 p-3.5 overflow-auto custom-scroll text-start">
              <div className="d-flex align-items-center justify-content-between mb-2">
                <h3 className="h6 fw-bold text-white mb-0">{activeQuestion.title}</h3>
                <span
                  className={`badge rounded-pill ${
                    activeQuestion.difficulty === "Easy"
                      ? "bg-success bg-opacity-25 text-success border border-success border-opacity-50"
                      : activeQuestion.difficulty === "Medium"
                      ? "bg-warning bg-opacity-25 text-warning border border-warning border-opacity-50"
                      : "bg-danger bg-opacity-25 text-danger border border-danger border-opacity-50"
                  }`}
                  style={{ fontSize: "11px" }}
                >
                  {activeQuestion.difficulty}
                </span>
              </div>
              <div className="text-secondary small mb-3">
                <span className="badge bg-secondary bg-opacity-25 text-light me-2">{activeQuestion.category}</span>
              </div>

              {/* Problem Description Text */}
              <div className="text-light small mb-4" style={{ whiteSpace: "pre-line", lineHeight: "1.6" }}>
                {activeQuestion.description}
              </div>

              {/* Examples */}
              {activeQuestion.examples && activeQuestion.examples.length > 0 && (
                <div className="mb-4">
                  <h4 className="fw-semibold text-white small mb-2 text-uppercase" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>
                    Examples
                  </h4>
                  {activeQuestion.examples.map((ex, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-3 mb-2.5 border border-secondary border-opacity-25"
                      style={{ backgroundColor: "rgba(30, 41, 59, 0.7)" }}
                    >
                      <div className="fw-semibold text-secondary small mb-1">Example {idx + 1}:</div>
                      <div className="small font-monospace text-muted mb-1">
                        <strong className="text-light">Input:</strong> {ex.input}
                      </div>
                      <div className="small font-monospace text-muted mb-1">
                        <strong className="text-light">Output:</strong> {ex.output}
                      </div>
                      {ex.explanation && (
                        <div className="small text-secondary mt-1">
                          <strong>Explanation:</strong> {ex.explanation}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Constraints */}
              {activeQuestion.constraints && activeQuestion.constraints.length > 0 && (
                <div className="mb-3">
                  <h4 className="fw-semibold text-white small mb-2 text-uppercase" style={{ fontSize: "11px", letterSpacing: "0.5px" }}>
                    Constraints
                  </h4>
                  <ul className="text-secondary small ps-3 mb-0">
                    {activeQuestion.constraints.map((c, idx) => (
                      <li key={idx} className="font-monospace mb-1">{c}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Test Case Results & Console Output */}
          {activeTab === "results" && (
            <div className="flex-grow-1 d-flex flex-column overflow-hidden text-start">
              {executionResult ? (
                <div className="flex-grow-1 d-flex flex-column overflow-hidden p-3">
                  {/* Status Banner */}
                  <div
                    className={`p-3 rounded-3 mb-3 border ${
                      executionResult.status === "PASSED"
                        ? "bg-success bg-opacity-10 border-success border-opacity-50 text-success"
                        : "bg-danger bg-opacity-10 border-danger border-opacity-50 text-danger"
                    }`}
                  >
                    <div className="d-flex align-items-center justify-content-between">
                      <div className="d-flex align-items-center gap-2">
                        <i
                          className={`bi ${
                            executionResult.status === "PASSED"
                              ? "bi-check-circle-fill fs-4"
                              : "bi-x-circle-fill fs-4"
                          }`}
                        />
                        <div>
                          <div className="fw-bold">{executionResult.status}</div>
                          <div className="small opacity-75">
                            {executionResult.passedCount} / {executionResult.totalCount} Test Cases Passed
                          </div>
                        </div>
                      </div>
                      <div className="text-end small opacity-75 font-monospace">
                        <div>Time: {executionResult.executionTimeMs}ms</div>
                        <div>Mem: {Math.round(executionResult.memoryKb / 1024)}MB</div>
                      </div>
                    </div>
                  </div>

                  {/* Test Cases Pill Selector */}
                  {executionResult.testCaseResults && executionResult.testCaseResults.length > 0 && (
                    <div className="d-flex align-items-center gap-2 mb-3 overflow-auto pb-1">
                      {executionResult.testCaseResults.map((tc, idx) => (
                        <button
                          key={idx}
                          type="button"
                          className={`btn btn-sm d-inline-flex align-items-center gap-1.5 px-3 py-1.5 rounded-pill ${
                            selectedTestCaseIndex === idx
                              ? tc.passed
                                ? "btn-success text-white"
                                : "btn-danger text-white"
                              : tc.passed
                              ? "btn-outline-success"
                              : "btn-outline-danger"
                          }`}
                          style={{ fontSize: "11px" }}
                          onClick={() => setSelectedTestCaseIndex(idx)}
                        >
                          <i className={`bi ${tc.passed ? "bi-check-circle-fill" : "bi-x-circle-fill"}`} />
                          <span>Case {idx + 1}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Selected Test Case Inspection */}
                  {executionResult.testCaseResults?.[selectedTestCaseIndex] && (
                    <div className="flex-grow-1 overflow-auto custom-scroll p-3 rounded-3 bg-dark border border-secondary border-opacity-25 font-monospace small">
                      {(() => {
                        const tc = executionResult.testCaseResults[selectedTestCaseIndex];
                        return (
                          <>
                            <div className="mb-2.5">
                              <span className="text-secondary small d-block">Input:</span>
                              <pre className="p-2 rounded bg-black bg-opacity-50 text-light mb-0 mt-1">{tc.input}</pre>
                            </div>
                            <div className="mb-2.5">
                              <span className="text-secondary small d-block">Expected Output:</span>
                              <pre className="p-2 rounded bg-black bg-opacity-50 text-success mb-0 mt-1">{tc.expectedOutput}</pre>
                            </div>
                            <div className="mb-2.5">
                              <span className="text-secondary small d-block">Actual Output:</span>
                              <pre className={`p-2 rounded bg-black bg-opacity-50 mb-0 mt-1 ${tc.passed ? "text-light" : "text-danger"}`}>
                                {tc.actualOutput || "(No stdout)"}
                              </pre>
                            </div>
                            {tc.error && (
                              <div className="mb-2">
                                <span className="text-danger small d-block">Error Details:</span>
                                <pre className="p-2 rounded bg-danger bg-opacity-10 text-danger border border-danger border-opacity-25 mb-0 mt-1">
                                  {tc.error}
                                </pre>
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex-grow-1 d-flex flex-column align-items-center justify-content-center p-4 text-center text-secondary">
                  <i className="bi bi-play-circle fs-1 mb-2 text-primary opacity-50" />
                  <p className="small mb-2">No code executions run yet.</p>
                  <p className="small text-muted mb-0" style={{ maxWidth: "280px" }}>
                    Click <strong>Run Code</strong> on the editor toolbar to execute against predefined test cases in an isolated sandbox.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Tab 3: Custom Input */}
          {activeTab === "customInput" && (
            <div className="flex-grow-1 p-3 overflow-auto custom-scroll text-start d-flex flex-column">
              <label className="form-label text-secondary small fw-semibold">
                Custom Standard Input (stdin)
              </label>
              <textarea
                className="form-control form-control-sm font-monospace bg-dark text-light border-secondary border-opacity-50 flex-grow-1 mb-3"
                rows={8}
                placeholder="Enter custom input string, arrays, or numbers to test your algorithm..."
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-outline-primary d-inline-flex align-items-center justify-content-center gap-2 fw-semibold"
                onClick={() => handleRunCode("custom")}
                disabled={isRunning}
              >
                {isRunning ? (
                  <span className="spinner-border spinner-border-sm" />
                ) : (
                  <i className="bi bi-play-fill fs-5" />
                )}
                <span>Run with Custom Input</span>
              </button>
            </div>
          )}

          {/* Tab 4: Question Bank (Host Only) */}
          {activeTab === "questions" && isHost && (
            <div className="flex-grow-1 p-3 overflow-auto custom-scroll text-start">
              <div className="d-flex align-items-center justify-content-between mb-2 flex-wrap gap-2">
                <h4 className="h6 fw-bold text-white mb-0">Interview Problems</h4>
                <button
                  type="button"
                  className="btn btn-xs btn-outline-info d-inline-flex align-items-center gap-1.5"
                  onClick={() => setShowAddQuestionModal(true)}
                >
                  <i className="bi bi-plus-circle" />
                  <span>Add Custom Problem</span>
                </button>
              </div>
              <p className="text-secondary small mb-3">
                Select an interview problem to load its description and starter code for all participants, or add your own custom problem.
              </p>
              <div className="d-flex flex-column gap-2">
                {allQuestions.map((q) => {
                  const currentId = activeQuestion?.id || activeQuestion?._id;
                  const itemQId = q.id || q._id;
                  const isCurrent = currentId === itemQId;
                  return (
                    <div
                      key={itemQId}
                      className={`p-3 rounded-3 border transition-all ${
                        isCurrent
                          ? "border-primary bg-primary bg-opacity-10"
                          : "border-secondary border-opacity-25 bg-dark hover:bg-secondary hover:bg-opacity-10"
                      }`}
                    >
                      <div className="d-flex align-items-center justify-content-between mb-1">
                        <span className="fw-semibold text-white small">{q.title}</span>
                        <span
                          className={`badge rounded-pill ${
                            q.difficulty === "Easy"
                              ? "bg-success"
                              : q.difficulty === "Medium"
                              ? "bg-warning text-dark"
                              : "bg-danger"
                          }`}
                          style={{ fontSize: "10px" }}
                        >
                          {q.difficulty}
                        </span>
                      </div>
                      <div className="text-muted small mb-2" style={{ fontSize: "11px" }}>
                        {q.category} • {q.testCasesCount || q.testCases?.length || 0} Test Cases
                      </div>
                      <button
                        type="button"
                        className={`btn btn-xs w-100 ${isCurrent ? "btn-secondary disabled" : "btn-primary"}`}
                        style={{ fontSize: "11px" }}
                        disabled={isCurrent}
                        onClick={() => handleSelectQuestion(itemQId)}
                      >
                        {isCurrent ? "Current Question" : "Select Question"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Monaco Editor Workspace */}
        <div className="flex-grow-1 d-flex flex-column overflow-hidden bg-slate-950 position-relative">
          {/* Editor Header Toolbar */}
          <div className="p-2 border-bottom border-secondary border-opacity-25 bg-dark d-flex align-items-center justify-content-between flex-wrap gap-2">
            {/* Left: Language Selector */}
            <div className="d-flex align-items-center gap-2">
              <label className="text-secondary small fw-semibold d-none d-md-inline" style={{ fontSize: "11px" }}>
                Language:
              </label>
              <select
                className="form-select form-select-sm bg-dark text-light border-secondary border-opacity-50 py-1"
                style={{ width: "170px", fontSize: "12px" }}
                value={language}
                onChange={(e) => handleLanguageChange(e.target.value)}
              >
                {Object.entries(LANGUAGE_CONFIG).map(([key, cfg]) => (
                  <option key={key} value={key}>
                    {cfg.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Right: Actions & Run Button */}
            <div className="d-flex align-items-center gap-2">
              {/* Copy Code */}
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary text-secondary py-1 px-2.5"
                style={{ fontSize: "12px" }}
                onClick={handleCopyCode}
                title="Copy Code to Clipboard"
              >
                <i className={`bi ${copySuccess ? "bi-check-lg text-success" : "bi-clipboard"} me-1`} />
                {copySuccess ? "Copied" : "Copy"}
              </button>

              {/* Reset to Starter Code */}
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary text-secondary py-1 px-2.5"
                style={{ fontSize: "12px" }}
                onClick={handleResetCode}
                title="Reset Code"
              >
                <i className="bi bi-arrow-counterclockwise me-1" />
                Reset
              </button>

              {/* Save Snapshot */}
              <button
                type="button"
                className="btn btn-sm btn-outline-info py-1 px-2.5"
                style={{ fontSize: "12px" }}
                onClick={() => setShowSnapshotModal(true)}
                title="Save Snapshot for Evaluation"
              >
                <i className="bi bi-camera me-1" />
                Snapshot
              </button>

              {/* AI Coding Evaluation (Host / Interviewer only) */}
              {isHost && (
                <button
                  type="button"
                  className="btn btn-sm d-inline-flex align-items-center gap-1.5 py-1 px-2.5 fw-semibold shadow-sm"
                  style={{
                    fontSize: "12px",
                    background: "linear-gradient(135deg, rgba(168, 85, 247, 0.2) 0%, rgba(99, 102, 241, 0.2) 100%)",
                    border: "1px solid rgba(168, 85, 247, 0.6)",
                    color: "#e9d5ff",
                  }}
                  onClick={() => setShowAiEvalModal(true)}
                  title="Evaluate Candidate Code with AI"
                >
                  <i className="bi bi-cpu-fill" style={{ color: "#d946ef" }} />
                  <span>AI Evaluation</span>
                </button>
              )}

              {/* Primary Run Code Button */}
              <button
                type="button"
                className="btn btn-sm btn-primary d-inline-flex align-items-center gap-1.5 py-1 px-3.5 fw-semibold shadow-sm"
                style={{ fontSize: "12px" }}
                onClick={() => handleRunCode("testcases")}
                disabled={isRunning}
              >
                {isRunning ? (
                  <>
                    <span className="spinner-border spinner-border-sm" />
                    <span>Running in Sandbox...</span>
                  </>
                ) : (
                  <>
                    <i className="bi bi-play-fill fs-6" />
                    <span>Run Code</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Monaco Editor Container */}
          <div className="flex-grow-1 position-relative w-100 h-100 overflow-hidden">
            <Editor
              height="100%"
              theme="vs-dark"
              language={LANGUAGE_CONFIG[language]?.monaco || "javascript"}
              value={code}
              onChange={handleEditorChange}
              options={{
                fontSize: 13,
                tabSize: 2,
                minimap: { enabled: true },
                scrollBeyondLastLine: false,
                wordWrap: "on",
                automaticLayout: true,
                padding: { top: 12, bottom: 12 },
                formatOnPaste: true,
                formatOnType: true,
                fontFamily: "Fira Code, Menlo, Monaco, Consolas, monospace",
                lineNumbers: "on",
              }}
            />
          </div>

          {/* Editor Footer Status Bar */}
          <div className="p-1.5 px-3 border-top border-secondary border-opacity-25 bg-black bg-opacity-75 d-flex align-items-center justify-content-between text-secondary" style={{ fontSize: "11px" }}>
            <div className="d-flex align-items-center gap-3">
              <span className="d-inline-flex align-items-center gap-1.5 text-success">
                <span className="rounded-circle bg-success" style={{ width: "7px", height: "7px" }} />
                Real-Time Synchronized
              </span>
              <span>Language: {LANGUAGE_CONFIG[language]?.label}</span>
            </div>
            <div className="d-flex align-items-center gap-2">
              <i className="bi bi-shield-check text-info" />
              <span>Isolated Code Sandbox Execution</span>
            </div>
          </div>
        </div>
      </div>

      {/* 4. SAVE SNAPSHOT MODAL */}
      {showSnapshotModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.7)", zIndex: 1100 }}>
          <div className="modal-dialog modal-dialog-centered modal-sm">
            <div className="modal-content border-0 shadow-lg text-start" style={{ backgroundColor: "#1e293b", color: "#f8fafc" }}>
              <div className="modal-header border-secondary border-opacity-25 py-2.5">
                <h6 className="modal-title fw-bold text-white small">Save Code Snapshot</h6>
                <button
                  type="button"
                  className="btn-close btn-close-white small"
                  onClick={() => setShowSnapshotModal(false)}
                />
              </div>
              <form onSubmit={handleSaveSnapshot}>
                <div className="modal-body py-3">
                  {snapshotSuccess && (
                    <div className="alert alert-success py-1.5 px-2 small mb-2">{snapshotSuccess}</div>
                  )}
                  <label className="form-label text-secondary small">Snapshot Label</label>
                  <input
                    type="text"
                    className="form-control form-control-sm bg-dark text-light border-secondary"
                    placeholder="e.g. Solution Attempt 1, Optimal O(N)"
                    value={snapshotLabel}
                    onChange={(e) => setSnapshotLabel(e.target.value)}
                    required
                  />
                  <small className="text-muted d-block mt-1" style={{ fontSize: "11px" }}>
                    Snapshots are permanently saved to the interview audit record for post-interview review.
                  </small>
                </div>
                <div className="modal-footer border-secondary border-opacity-25 py-2">
                  <button
                    type="button"
                    className="btn btn-xs btn-outline-light"
                    onClick={() => setShowSnapshotModal(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-xs btn-primary px-3"
                    disabled={savingSnapshot}
                  >
                    {savingSnapshot ? "Saving..." : "Save Snapshot"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* 5. ADD CUSTOM PROBLEM MODAL (HOST ONLY) */}
      {showAddQuestionModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.7)", zIndex: 1100 }}>
          <div className="modal-dialog modal-dialog-centered modal-lg">
            <div className="modal-content border-0 shadow-lg text-start" style={{ backgroundColor: "#1e293b", color: "#f8fafc" }}>
              <div className="modal-header border-secondary border-opacity-25 py-2.5">
                <h6 className="modal-title fw-bold text-white small d-flex align-items-center gap-2">
                  <i className="bi bi-plus-circle text-info" />
                  <span>Add Custom Coding Problem</span>
                </h6>
                <button
                  type="button"
                  className="btn-close btn-close-white small"
                  onClick={() => setShowAddQuestionModal(false)}
                />
              </div>
              <form onSubmit={handleAddCustomQuestionSubmit}>
                <div className="modal-body py-3 d-flex flex-column gap-3">
                  <div className="row g-2">
                    <div className="col-12 col-md-8">
                      <label className="form-label text-secondary small fw-semibold">Problem Title *</label>
                      <input
                        type="text"
                        className="form-control form-control-sm bg-dark text-light border-secondary"
                        placeholder="e.g. Reverse a Linked List, Find First Missing Positive..."
                        value={customQuestionForm.title}
                        onChange={(e) => setCustomQuestionForm({ ...customQuestionForm, title: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-6 col-md-2">
                      <label className="form-label text-secondary small fw-semibold">Difficulty</label>
                      <select
                        className="form-select form-select-sm bg-dark text-light border-secondary"
                        value={customQuestionForm.difficulty}
                        onChange={(e) => setCustomQuestionForm({ ...customQuestionForm, difficulty: e.target.value })}
                      >
                        <option value="Easy">Easy</option>
                        <option value="Medium">Medium</option>
                        <option value="Hard">Hard</option>
                      </select>
                    </div>
                    <div className="col-6 col-md-2">
                      <label className="form-label text-secondary small fw-semibold">Category</label>
                      <input
                        type="text"
                        className="form-control form-control-sm bg-dark text-light border-secondary"
                        placeholder="e.g. Trees, Arrays"
                        value={customQuestionForm.category}
                        onChange={(e) => setCustomQuestionForm({ ...customQuestionForm, category: e.target.value })}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="form-label text-secondary small fw-semibold">Problem Description & Statement *</label>
                    <textarea
                      className="form-control form-control-sm bg-dark text-light border-secondary"
                      rows={5}
                      placeholder="Describe the problem, input format, constraints, and requirements..."
                      value={customQuestionForm.description}
                      onChange={(e) => setCustomQuestionForm({ ...customQuestionForm, description: e.target.value })}
                      required
                    />
                  </div>

                  <div className="row g-2">
                    <div className="col-12 col-md-6">
                      <label className="form-label text-secondary small fw-semibold">Sample Input (stdin)</label>
                      <textarea
                        className="form-control form-control-sm font-monospace bg-dark text-light border-secondary"
                        rows={2}
                        placeholder="e.g. [2, 7, 11, 15]&#10;9"
                        value={customQuestionForm.sampleInput}
                        onChange={(e) => setCustomQuestionForm({ ...customQuestionForm, sampleInput: e.target.value })}
                      />
                    </div>
                    <div className="col-12 col-md-6">
                      <label className="form-label text-secondary small fw-semibold">Expected Output (stdout)</label>
                      <textarea
                        className="form-control form-control-sm font-monospace bg-dark text-light border-secondary"
                        rows={2}
                        placeholder="e.g. [0, 1]"
                        value={customQuestionForm.expectedOutput}
                        onChange={(e) => setCustomQuestionForm({ ...customQuestionForm, expectedOutput: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
                <div className="modal-footer border-secondary border-opacity-25 py-2">
                  <button
                    type="button"
                    className="btn btn-xs btn-outline-light"
                    onClick={() => setShowAddQuestionModal(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-xs btn-info text-white px-3"
                    disabled={addingQuestion}
                  >
                    {addingQuestion ? "Adding..." : "Add Problem to Workspace"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* AI Coding Evaluation Modal */}
      <CodingEvaluationModal
        isOpen={showAiEvalModal}
        onClose={() => setShowAiEvalModal(false)}
        interviewId={interviewId}
      />
    </div>
  );
}
