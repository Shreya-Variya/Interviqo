import { useState, useEffect, useRef, useCallback } from "react";
import { useAuth } from "../../hooks/useAuth";
import {
  createConversation,
  sendMessage,
  listConversations,
  getConversation,
  deleteConversation,
} from "../../services/chatbotService";

/**
 * Cleanly renders formatted markdown content (bold, italic, code, lists) into React elements
 */
function FormattedMessageContent({ content, isUser }) {
  if (!content) return null;

  // Strip any internal dev tags (Day X, Module Y)
  const sanitized = isUser
    ? content
    : content
        .replace(/\bDay\s*\d+\s*[–—\-:]\s*/gi, "")
        .replace(/\bDay\s*\d+\b/gi, "")
        .replace(/\bModule\s+[A-Z]\s*[–—\-:]\s*/gi, "")
        .replace(/\(Module\s+[A-Z]\)/gi, "");

  // Parses inline: **bold**, `code`, *italic*
  const parseInline = (text) => {
    if (!text) return null;
    const parts = [];
    let remaining = text;
    let keyIdx = 0;

    // Matches **bold**, `code`, or *italic*
    const regex = /(\*\*([^*]+)\*\*|`([^`]+)`|\*([^*]+)\*)/;

    while (remaining) {
      const match = remaining.match(regex);
      if (!match) {
        parts.push(remaining);
        break;
      }

      if (match.index > 0) {
        parts.push(remaining.substring(0, match.index));
      }

      if (match[2] !== undefined) {
        // **bold**
        parts.push(
          <strong key={`b-${keyIdx++}`} className="fw-semibold text-white">
            {match[2]}
          </strong>
        );
      } else if (match[3] !== undefined) {
        // `code`
        parts.push(
          <code
            key={`c-${keyIdx++}`}
            className="px-1.5 py-0.5 rounded bg-black bg-opacity-40 text-info font-monospace small"
            style={{ fontSize: "0.85em" }}
          >
            {match[3]}
          </code>
        );
      } else if (match[4] !== undefined) {
        // *italic*
        parts.push(
          <em key={`i-${keyIdx++}`} className="text-light opacity-90">
            {match[4]}
          </em>
        );
      }

      remaining = remaining.substring(match.index + match[0].length);
    }

    return parts;
  };

  const lines = sanitized.split("\n");
  const blocks = [];
  let currentList = null;

  const flushList = () => {
    if (!currentList) return;
    if (currentList.type === "ul") {
      blocks.push(
        <ul key={`ul-${blocks.length}`} className="ps-3 my-1.5 mb-2 d-flex flex-column gap-1">
          {currentList.items.map((it, i) => (
            <li key={i} style={{ lineHeight: "1.45" }}>
              {parseInline(it)}
            </li>
          ))}
        </ul>
      );
    } else {
      blocks.push(
        <ol key={`ol-${blocks.length}`} className="ps-3 my-1.5 mb-2 d-flex flex-column gap-1">
          {currentList.items.map((it, i) => (
            <li key={i} style={{ lineHeight: "1.45" }}>
              {parseInline(it)}
            </li>
          ))}
        </ol>
      );
    }
    currentList = null;
  };

  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) {
      flushList();
      return;
    }

    // Bullet item (* item, - item, • item)
    const bulletMatch = trimmed.match(/^[*•-]\s+(.*)$/);
    if (bulletMatch) {
      if (!currentList || currentList.type !== "ul") {
        flushList();
        currentList = { type: "ul", items: [] };
      }
      currentList.items.push(bulletMatch[1]);
      return;
    }

    // Numbered item (1. item, 2. item)
    const orderedMatch = trimmed.match(/^(\d+)[.)]\s+(.*)$/);
    if (orderedMatch) {
      if (!currentList || currentList.type !== "ol") {
        flushList();
        currentList = { type: "ol", items: [] };
      }
      currentList.items.push(orderedMatch[2]);
      return;
    }

    // Regular line / paragraph
    flushList();
    blocks.push(
      <p key={`p-${blocks.length}`} className="mb-2" style={{ lineHeight: "1.5" }}>
        {parseInline(trimmed)}
      </p>
    );
  });

  flushList();

  return (
    <div className="formatted-chat-message" style={{ wordBreak: "break-word" }}>
      {blocks.map((block, idx) => (
        <div key={idx} className={idx === blocks.length - 1 ? "mb-0" : ""}>
          {block}
        </div>
      ))}
    </div>
  );
}

export default function AIChatbotWidget() {
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  // Conversations state
  const [conversations, setConversations] = useState([]);
  const [currentConversation, setCurrentConversation] = useState(null);
  const [loadingConv, setLoadingConv] = useState(false);

  // Chat message state
  const [inputMessage, setInputMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  const role = user?.role || "USER";

  // Auto scroll to bottom of messages
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [currentConversation?.messages, isOpen, sending]);

  // Load conversation list
  const loadConversationsList = useCallback(async () => {
    try {
      const res = await listConversations({ limit: 15 });
      if (res.success && res.data?.conversations) {
        setConversations(res.data.conversations);
        return res.data.conversations;
      }
    } catch (err) {
      console.error("Failed to load conversations:", err);
    }
    return [];
  }, []);

  // Initialize or resume conversation on open
  useEffect(() => {
    if (isOpen && !currentConversation) {
      const initChat = async () => {
        setLoadingConv(true);
        setError("");
        try {
          const list = await loadConversationsList();
          if (list.length > 0) {
            // Load latest active conversation
            const latestId = list[0]._id;
            const res = await getConversation(latestId);
            if (res.success && res.data) {
              setCurrentConversation(res.data);
            }
          } else {
            // Create a brand new conversation
            const res = await createConversation();
            if (res.success && res.data) {
              setCurrentConversation(res.data);
              await loadConversationsList();
            }
          }
        } catch (err) {
          console.error("Init chat error:", err);
          setError("Failed to initialize chat session.");
        } finally {
          setLoadingConv(false);
        }
      };
      initChat();
    }
  }, [isOpen, currentConversation, loadConversationsList]);

  // Handle switching conversations
  const handleSelectConversation = async (convId) => {
    if (currentConversation?._id === convId) {
      setShowHistory(false);
      return;
    }
    try {
      setLoadingConv(true);
      setError("");
      const res = await getConversation(convId);
      if (res.success && res.data) {
        setCurrentConversation(res.data);
        setShowHistory(false);
      }
    } catch (err) {
      console.error("Failed to switch conversation:", err);
      setError("Failed to load conversation history.");
    } finally {
      setLoadingConv(false);
    }
  };

  // Handle new conversation
  const handleNewConversation = async () => {
    try {
      setLoadingConv(true);
      setError("");
      const res = await createConversation();
      if (res.success && res.data) {
        setCurrentConversation(res.data);
        setShowHistory(false);
        await loadConversationsList();
      }
    } catch (err) {
      console.error("Failed to create new conversation:", err);
      setError("Failed to start a new chat.");
    } finally {
      setLoadingConv(false);
    }
  };

  // Handle delete conversation
  const handleDeleteConversation = async (convId, e) => {
    e.stopPropagation();
    if (!window.confirm("Are you sure you want to delete this conversation?")) return;
    try {
      await deleteConversation(convId);
      const updated = conversations.filter((c) => c._id !== convId);
      setConversations(updated);

      if (currentConversation?._id === convId) {
        if (updated.length > 0) {
          handleSelectConversation(updated[0]._id);
        } else {
          handleNewConversation();
        }
      }
    } catch (err) {
      console.error("Failed to delete conversation:", err);
      setError("Failed to delete conversation.");
    }
  };

  // Handle send message
  const handleSendMessage = async (textToSend = null) => {
    const text = (textToSend || inputMessage).trim();
    if (!text || sending) return;

    if (!currentConversation?._id) {
      setError("No active conversation session.");
      return;
    }

    try {
      setSending(true);
      setError("");
      setInputMessage("");

      // Optimistically push user message to UI
      const optimisticUserMsg = {
        _id: `temp-${Date.now()}`,
        sender: "USER",
        content: text,
        createdAt: new Date(),
      };
      setCurrentConversation((prev) => ({
        ...prev,
        messages: [...(prev?.messages || []), optimisticUserMsg],
      }));

      const res = await sendMessage(currentConversation._id, text);
      if (res.success && res.data) {
        setCurrentConversation((prev) => {
          // Replace optimistic message and append assistant response
          const filtered = (prev?.messages || []).filter((m) => m._id !== optimisticUserMsg._id);
          return {
            ...prev,
            title: res.data.conversationTitle || prev.title,
            messages: [
              ...filtered,
              res.data.userMessage,
              res.data.assistantMessage,
            ],
          };
        });
        loadConversationsList();
      }
    } catch (err) {
      console.error("Send message error:", err);
      const isTimeout =
        err.code === "ECONNABORTED" ||
        (err.message && err.message.toLowerCase().includes("timeout"));
      setError(
        err.response?.data?.message ||
          (isTimeout
            ? "The AI response timed out under heavy load. Please try asking again."
            : "Failed to send message. Please verify AI provider configuration in backend/.env.")
      );
    } finally {
      setSending(false);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  // Role suggestion chips
  const getSuggestionChips = () => {
    switch (role) {
      case "CANDIDATE":
        return [
          "What is my current application status?",
          "Do I have any upcoming interviews?",
          "Tips for my upcoming technical interview",
          "How do I take a live coding assessment?",
        ];
      case "RECRUITER":
        return [
          "Show our active job postings",
          "Recent candidate applications summary",
          "How do I generate tailored interview questions?",
          "How does AI Candidate Scoring work?",
        ];
      case "INTERVIEWER":
        return [
          "What interviews are assigned to me?",
          "How to join the live interview coding room?",
          "How to submit candidate evaluation ratings?",
        ];
      case "COMPANY_ADMIN":
        return [
          "What is our active subscription status?",
          "Company recruitment metrics summary",
          "How to invite recruiters and interviewers?",
        ];
      case "SUPER_ADMIN":
        return [
          "Platform overview & metrics",
          "Recently onboarded companies",
          "How are company subscriptions managed?",
        ];
      default:
        return ["What features are available?", "How do I navigate Interviqo?"];
    }
  };

  // Role display label
  const getRoleLabel = () => {
    switch (role) {
      case "CANDIDATE":
        return "Candidate Portal";
      case "RECRUITER":
        return "Recruiter Workspace";
      case "INTERVIEWER":
        return "Interviewer Panel";
      case "COMPANY_ADMIN":
        return "Company Admin";
      case "SUPER_ADMIN":
        return "Super Admin";
      default:
        return "Interviqo User";
    }
  };

  return (
    <>
      {/* Floating Launcher Pill */}
      {!isOpen && (
        <button
          type="button"
          className="btn shadow-lg d-flex align-items-center gap-2 border-0"
          onClick={() => setIsOpen(true)}
          style={{
            position: "fixed",
            bottom: "24px",
            right: "24px",
            zIndex: 1045,
            padding: "12px 20px",
            borderRadius: "50px",
            background: "linear-gradient(135deg, #6366f1 0%, #a855f7 50%, #ec4899 100%)",
            color: "#ffffff",
            fontWeight: "600",
            fontSize: "0.95rem",
            boxShadow: "0 8px 24px rgba(168, 85, 247, 0.4)",
            transition: "all 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = "translateY(-3px) scale(1.02)";
            e.currentTarget.style.boxShadow = "0 12px 28px rgba(168, 85, 247, 0.55)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = "translateY(0) scale(1)";
            e.currentTarget.style.boxShadow = "0 8px 24px rgba(168, 85, 247, 0.4)";
          }}
          title="Open Interviqo AI Assistant"
        >
          <div
            className="rounded-circle d-flex align-items-center justify-content-center"
            style={{
              width: "28px",
              height: "28px",
              background: "rgba(255,255,255,0.25)",
            }}
          >
            <i className="bi bi-stars fs-6 text-white"></i>
          </div>
          <span>Ask AI Assistant</span>
          <span
            className="badge rounded-pill bg-white text-dark ms-1"
            style={{ fontSize: "0.75rem", padding: "3px 7px" }}
          >
            Live
          </span>
        </button>
      )}

      {/* Floating Chatbot Window */}
      {isOpen && (
        <div
          className="card shadow-2xl border-0"
          style={{
            position: "fixed",
            bottom: "20px",
            right: "20px",
            width: "420px",
            maxWidth: "calc(100vw - 32px)",
            height: "620px",
            maxHeight: "calc(100vh - 40px)",
            zIndex: 1055,
            borderRadius: "20px",
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
            background: "linear-gradient(180deg, #111827 0%, #1a2234 100%)",
            color: "#f3f4f6",
            boxShadow: "0 20px 40px -8px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(255, 255, 255, 0.1)",
          }}
        >
          {/* Header */}
          <div
            className="p-3 d-flex align-items-center justify-content-between border-bottom"
            style={{
              background: "linear-gradient(90deg, #1e1b4b 0%, #2e1065 100%)",
              borderColor: "rgba(255, 255, 255, 0.1)",
            }}
          >
            <div className="d-flex align-items-center gap-2.5">
              <div
                className="position-relative rounded-circle d-flex align-items-center justify-content-center"
                style={{
                  width: "38px",
                  height: "38px",
                  background: "linear-gradient(135deg, #8b5cf6 0%, #d946ef 100%)",
                }}
              >
                <i className="bi bi-robot fs-5 text-white"></i>
                <span
                  className="position-absolute rounded-circle"
                  style={{
                    bottom: "1px",
                    right: "1px",
                    width: "10px",
                    height: "10px",
                    backgroundColor: "#22c55e",
                    border: "2px solid #111827",
                  }}
                ></span>
              </div>
              <div>
                <div className="d-flex align-items-center gap-2">
                  <span className="fw-bold text-white small">Interviqo AI</span>
                  <span
                    className="badge rounded-pill"
                    style={{
                      background: "rgba(168, 85, 247, 0.2)",
                      color: "#c084fc",
                      fontSize: "0.68rem",
                      border: "1px solid rgba(168, 85, 247, 0.3)",
                    }}
                  >
                    {getRoleLabel()}
                  </span>
                </div>
                <div
                  className="text-secondary small text-truncate"
                  style={{ fontSize: "0.78rem", maxWidth: "200px" }}
                  title={currentConversation?.title}
                >
                  {currentConversation?.title || "New Conversation"}
                </div>
              </div>
            </div>

            {/* Header Actions */}
            <div className="d-flex align-items-center gap-1">
              <button
                type="button"
                className="btn btn-sm btn-link text-secondary p-1 text-decoration-none"
                onClick={handleNewConversation}
                title="Start New Chat"
              >
                <i className="bi bi-plus-lg fs-6 text-light"></i>
              </button>
              <button
                type="button"
                className="btn btn-sm btn-link text-secondary p-1 text-decoration-none"
                onClick={() => setShowHistory(!showHistory)}
                title="View Past Chats"
              >
                <i
                  className={`bi bi-${showHistory ? "chat-dots" : "clock-history"} fs-6 text-light`}
                ></i>
              </button>
              <button
                type="button"
                className="btn btn-sm btn-link text-secondary p-1 text-decoration-none"
                onClick={() => setIsOpen(false)}
                title="Minimize Chatbot"
              >
                <i className="bi bi-x-lg fs-6 text-light"></i>
              </button>
            </div>
          </div>

          {/* Conversation History Drawer (Collapsible) */}
          {showHistory && (
            <div
              className="p-3 border-bottom overflow-auto"
              style={{
                maxHeight: "220px",
                background: "rgba(0, 0, 0, 0.45)",
                borderColor: "rgba(255, 255, 255, 0.08)",
              }}
            >
              <div className="d-flex justify-content-between align-items-center mb-2">
                <span className="text-secondary small fw-semibold">Past Conversations</span>
                <button
                  type="button"
                  className="btn btn-xs btn-outline-primary"
                  onClick={handleNewConversation}
                  style={{ fontSize: "0.72rem", padding: "2px 8px" }}
                >
                  + New
                </button>
              </div>

              {conversations.length === 0 ? (
                <div className="text-secondary small py-2 text-center">No past chats recorded.</div>
              ) : (
                <div className="d-flex flex-column gap-1.5">
                  {conversations.map((conv) => {
                    const isSelected = currentConversation?._id === conv._id;
                    return (
                      <div
                        key={conv._id}
                        className="d-flex align-items-center justify-content-between p-2 rounded cursor-pointer"
                        style={{
                          background: isSelected
                            ? "rgba(139, 92, 246, 0.25)"
                            : "rgba(255, 255, 255, 0.03)",
                          border: isSelected
                            ? "1px solid rgba(139, 92, 246, 0.5)"
                            : "1px solid transparent",
                          cursor: "pointer",
                        }}
                        onClick={() => handleSelectConversation(conv._id)}
                      >
                        <div className="text-truncate me-2" style={{ maxWidth: "280px" }}>
                          <div
                            className={`small text-truncate ${
                              isSelected ? "fw-bold text-white" : "text-light"
                            }`}
                            style={{ fontSize: "0.82rem" }}
                          >
                            {conv.title || "Chat"}
                          </div>
                          <div className="text-secondary" style={{ fontSize: "0.7rem" }}>
                            {conv.messageCount} messages ·{" "}
                            {conv.lastMessageAt
                              ? new Date(conv.lastMessageAt).toLocaleDateString()
                              : "Recent"}
                          </div>
                        </div>

                        <button
                          type="button"
                          className="btn btn-link text-danger p-0 opacity-75 hover-opacity-100"
                          onClick={(e) => handleDeleteConversation(conv._id, e)}
                          title="Delete Chat"
                        >
                          <i className="bi bi-trash" style={{ fontSize: "0.8rem" }}></i>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Messages Container */}
          <div
            className="flex-grow-1 p-3 overflow-auto"
            style={{
              scrollBehavior: "smooth",
            }}
          >
            {/* Loading state for conversation */}
            {loadingConv && (
              <div className="text-center py-4 text-secondary small">
                <div className="spinner-border spinner-border-sm text-primary mb-2" role="status"></div>
                <div>Loading chat session...</div>
              </div>
            )}

            {/* Error banner */}
            {error && (
              <div
                className="alert alert-danger py-2 px-3 small d-flex align-items-center justify-content-between mb-3 border-0"
                style={{ fontSize: "0.8rem", borderRadius: "10px" }}
              >
                <span>{error}</span>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  style={{ fontSize: "0.6rem" }}
                  onClick={() => setError("")}
                ></button>
              </div>
            )}

            {/* Message List */}
            {!loadingConv && (
              <div className="d-flex flex-column gap-3">
                {(currentConversation?.messages || []).map((msg, idx) => {
                  const isUser = msg.sender === "USER";
                  return (
                    <div
                      key={msg._id || idx}
                      className={`d-flex flex-column ${
                        isUser ? "align-items-end" : "align-items-start"
                      }`}
                    >
                      <div
                        className="p-3 shadow-sm"
                        style={{
                          maxWidth: "88%",
                          borderRadius: isUser ? "16px 16px 4px 16px" : "16px 16px 16px 4px",
                          background: isUser
                            ? "linear-gradient(135deg, #6366f1 0%, #7c3aed 100%)"
                            : "rgba(255, 255, 255, 0.06)",
                          color: "#ffffff",
                          fontSize: "0.875rem",
                          lineHeight: "1.5",
                          border: isUser ? "none" : "1px solid rgba(255, 255, 255, 0.08)",
                          wordBreak: "break-word",
                        }}
                      >
                        <FormattedMessageContent content={msg.content} isUser={isUser} />
                      </div>

                      {/* Footnote on Assistant messages */}
                      {!isUser && msg.retrievedContextSummary && (
                        <div
                          className="text-secondary mt-1 ps-1 d-flex align-items-center gap-1"
                          style={{ fontSize: "0.68rem" }}
                        >
                          <i className="bi bi-shield-check text-success"></i>
                          <span>{msg.retrievedContextSummary}</span>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Sending / Thinking Indicator */}
                {sending && (
                  <div className="d-flex align-items-start">
                    <div
                      className="p-3 rounded d-flex align-items-center gap-2"
                      style={{
                        background: "rgba(255, 255, 255, 0.06)",
                        border: "1px solid rgba(255, 255, 255, 0.08)",
                        borderRadius: "16px 16px 16px 4px",
                      }}
                    >
                      <div
                        className="spinner-grow text-primary"
                        role="status"
                        style={{ width: "8px", height: "8px" }}
                      ></div>
                      <div
                        className="spinner-grow text-info"
                        role="status"
                        style={{ width: "8px", height: "8px", animationDelay: "0.15s" }}
                      ></div>
                      <div
                        className="spinner-grow text-secondary"
                        role="status"
                        style={{ width: "8px", height: "8px", animationDelay: "0.3s" }}
                      ></div>
                      <span className="text-secondary small ms-1" style={{ fontSize: "0.78rem" }}>
                        Synthesizing verified platform data...
                      </span>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>
            )}

            {/* Quick Suggestion Chips (when only greeting is shown or few messages) */}
            {!loadingConv &&
              !sending &&
              (currentConversation?.messages?.length || 0) <= 2 && (
                <div className="mt-4 pt-2 border-top border-secondary" style={{ borderColor: "rgba(255,255,255,0.06)" }}>
                  <div className="text-secondary small mb-2" style={{ fontSize: "0.75rem" }}>
                    <i className="bi bi-lightbulb me-1 text-warning"></i>
                    Suggested questions for your role:
                  </div>
                  <div className="d-flex flex-wrap gap-1.5">
                    {getSuggestionChips().map((chip, idx) => (
                      <button
                        key={idx}
                        type="button"
                        className="btn btn-sm text-start"
                        style={{
                          background: "rgba(255, 255, 255, 0.04)",
                          border: "1px solid rgba(255, 255, 255, 0.12)",
                          color: "#e2e8f0",
                          borderRadius: "12px",
                          fontSize: "0.78rem",
                          padding: "6px 10px",
                          lineHeight: "1.3",
                        }}
                        onClick={() => handleSendMessage(chip)}
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>
              )}
          </div>

          {/* Footer Input Area */}
          <div
            className="p-2.5 border-top"
            style={{
              background: "rgba(17, 24, 39, 0.95)",
              borderColor: "rgba(255, 255, 255, 0.08)",
            }}
          >
            <div className="d-flex align-items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                className="form-control border-0 text-white shadow-none"
                placeholder="Ask about applications, jobs, or interviews..."
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={sending}
                style={{
                  background: "rgba(255, 255, 255, 0.06)",
                  borderRadius: "14px",
                  fontSize: "0.85rem",
                  padding: "9px 14px",
                }}
              />
              <button
                type="button"
                className="btn btn-primary d-flex align-items-center justify-content-center shadow"
                disabled={!inputMessage.trim() || sending}
                onClick={() => handleSendMessage()}
                style={{
                  width: "40px",
                  height: "40px",
                  borderRadius: "12px",
                  background: "linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)",
                  border: "none",
                  flexShrink: 0,
                }}
                title="Send Message"
              >
                <i className="bi bi-send-fill fs-6"></i>
              </button>
            </div>
            <div
              className="d-flex justify-content-between align-items-center mt-1 px-1 text-secondary"
              style={{ fontSize: "0.68rem" }}
            >
              <span>
                <i className="bi bi-lock me-1"></i>
                Responses grounded in verified account permissions
              </span>
              <span>Press Enter to send</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
