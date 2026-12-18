const API_BASE = "http://localhost:8000/api/v1";

const customFetch = async (url, options = {}) => {
  const res = await fetch(url, options);
  if (res.status === 401) {
    localStorage.removeItem("token");
    localStorage.removeItem("email");
    localStorage.removeItem("active_workspace");
    if (!window.location.pathname.includes("/login") && !window.location.pathname.includes("/register")) {
      window.location.href = "/login";
    }
    throw new Error("Could not validate credentials");
  }
  return res;
};

const getHeaders = () => {
  const token = localStorage.getItem("token");
  const headers = {};
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
};

export const api = {
  // Authentication
  login: async (email, password) => {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password })
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Login failed");
    }
    return res.json();
  },

  register: async (email, password, fullName, role = "viewer") => {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, full_name: fullName, role })
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Registration failed");
    }
    return res.json();
  },

  // Workspaces
  listWorkspaces: async () => {
    const res = await customFetch(`${API_BASE}/workspaces/`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error("Failed to load workspaces");
    return res.json();
  },

  createWorkspace: async (name, description) => {
    const res = await customFetch(`${API_BASE}/workspaces/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...getHeaders()
      },
      body: JSON.stringify({ name, description })
    });
    if (!res.ok) throw new Error("Failed to create workspace");
    return res.json();
  },

  deleteWorkspace: async (id) => {
    const res = await customFetch(`${API_BASE}/workspaces/${id}`, {
      method: "DELETE",
      headers: getHeaders()
    });
    if (!res.ok) throw new Error("Failed to delete workspace");
    return true;
  },

  // Documents
  uploadDocuments: async (workspaceId, files, onProgress, pdfPassword = null) => {
    const formData = new FormData();
    formData.append("workspace_id", workspaceId);
    for (const file of files) {
      formData.append("files", file);
    }
    // Only append if a password was provided (for encrypted PDFs)
    if (pdfPassword) {
      formData.append("pdf_password", pdfPassword);
    }

    // We use XMLHttpRequest here to support upload progress tracking
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${API_BASE}/documents/upload`);
      
      const token = localStorage.getItem("token");
      if (token) {
        xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      }

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) {
          const percent = Math.round((event.loaded / event.total) * 100);
          onProgress(percent);
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            resolve(JSON.parse(xhr.responseText));
          } catch (e) {
            resolve([]);
          }
        } else {
          if (xhr.status === 401) {
            localStorage.removeItem("token");
            localStorage.removeItem("email");
            localStorage.removeItem("active_workspace");
            if (!window.location.pathname.includes("/login") && !window.location.pathname.includes("/register")) {
              window.location.href = "/login";
            }
          }
          try {
            const err = JSON.parse(xhr.responseText);
            reject(new Error(err.detail || "Upload failed"));
          } catch (e) {
            reject(new Error("Upload failed"));
          }
        }
      };

      xhr.onerror = () => reject(new Error("Network error"));
      xhr.send(formData);
    });
  },

  listDocuments: async (workspaceId) => {
    const res = await customFetch(`${API_BASE}/documents/?workspace_id=${workspaceId}`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error("Failed to fetch documents");
    return res.json();
  },

  deleteDocument: async (id) => {
    const res = await customFetch(`${API_BASE}/documents/${id}`, {
      method: "DELETE",
      headers: getHeaders()
    });
    if (!res.ok) throw new Error("Failed to delete document");
    return true;
  },

  indexDocuments: async (documentIds) => {
    const res = await customFetch(`${API_BASE}/documents/index`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...getHeaders()
      },
      body: JSON.stringify({ document_ids: documentIds })
    });
    if (!res.ok) throw new Error("Failed to index documents");
    return res.json();
  },

  // Chat sessions & messaging
  listSessions: async (workspaceId, q = "") => {
    const res = await customFetch(`${API_BASE}/chats/sessions?workspace_id=${workspaceId}${q ? `&q=${encodeURIComponent(q)}` : ""}`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error("Failed to load chat sessions");
    return res.json();
  },

  createSession: async (workspaceId, title) => {
    const res = await customFetch(`${API_BASE}/chats/sessions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...getHeaders()
      },
      body: JSON.stringify({ workspace_id: workspaceId, title })
    });
    if (!res.ok) throw new Error("Failed to create chat session");
    return res.json();
  },

  getMessages: async (sessionId) => {
    const res = await customFetch(`${API_BASE}/chats/sessions/${sessionId}/messages`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error("Failed to load messages");
    return res.json();
  },

  sendMessage: async (sessionId, content) => {
    const res = await customFetch(`${API_BASE}/chats/sessions/${sessionId}/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...getHeaders()
      },
      body: JSON.stringify({ content })
    });
    if (!res.ok) throw new Error("Failed to send message");
    return res.json();
  },

  // RAG Query
  askRag: async (workspaceId, question) => {
    const res = await customFetch(`${API_BASE}/chats/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...getHeaders()
      },
      body: JSON.stringify({ workspace_id: workspaceId, question })
    });
    if (!res.ok) throw new Error("Failed to process query");
    return res.json();
  },

  // Analytics
  getAnalyticsSummary: async (workspaceId) => {
    const res = await customFetch(`${API_BASE}/chats/analytics/summary?workspace_id=${workspaceId}`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error("Failed to fetch RAG run summary metrics");
    return res.json();
  },

  getAnalytics: async (workspaceId) => {
    const res = await customFetch(`${API_BASE}/chats/analytics?workspace_id=${workspaceId}`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error("Failed to fetch RAG run analytics");
    return res.json();
  },

  // Feedback
  sendMessageFeedback: async (messageId, rating, feedbackText = "") => {
    const res = await customFetch(`${API_BASE}/chats/messages/${messageId}/feedback`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...getHeaders()
      },
      body: JSON.stringify({ rating, feedback_text: feedbackText })
    });
    if (!res.ok) throw new Error("Failed to submit message feedback");
    return res.json();
  },

  // PDF Export
  exportChatPdf: async (sessionId) => {
    const res = await customFetch(`${API_BASE}/chats/sessions/${sessionId}/export`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error("Failed to export chat to PDF");
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `chat_${sessionId}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  // Deep Research Executer
  executeResearch: async (workspaceId, question, mode = "deep_research", sessionId = null) => {
    const res = await customFetch(`${API_BASE}/chats/research`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...getHeaders()
      },
      body: JSON.stringify({ workspace_id: workspaceId, question, mode, session_id: sessionId })
    });
    if (!res.ok) throw new Error("Deep research query failed.");
    return res.json();
  },

  // Export base url and headers getter for manual streaming triggers
  getHeaders,
  API_BASE,

  // Study Assistant
  generateConcept: async (workspaceId, query) => {
    const res = await customFetch(`${API_BASE}/study/concept`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getHeaders() },
      body: JSON.stringify({ workspace_id: workspaceId, query })
    });
    if (!res.ok) throw new Error("Failed to generate concept learning");
    return res.json();
  },

  generateResearch: async (workspaceId, query) => {
    const res = await customFetch(`${API_BASE}/study/research`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getHeaders() },
      body: JSON.stringify({ workspace_id: workspaceId, query })
    });
    if (!res.ok) throw new Error("Failed to generate deep research");
    return res.json();
  },

  generateNotes: async (workspaceId, query) => {
    const res = await customFetch(`${API_BASE}/study/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getHeaders() },
      body: JSON.stringify({ workspace_id: workspaceId, query })
    });
    if (!res.ok) throw new Error("Failed to generate exam notes");
    return res.json();
  },

  generateRevision: async (workspaceId, query) => {
    const res = await customFetch(`${API_BASE}/study/revision`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getHeaders() },
      body: JSON.stringify({ workspace_id: workspaceId, query })
    });
    if (!res.ok) throw new Error("Failed to generate revision notes");
    return res.json();
  },

  generateQuestions: async (workspaceId, query) => {
    const res = await customFetch(`${API_BASE}/study/questions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getHeaders() },
      body: JSON.stringify({ workspace_id: workspaceId, query })
    });
    if (!res.ok) throw new Error("Failed to generate questions");
    return res.json();
  },

  generateMockTest: async (workspaceId, topic) => {
    const res = await customFetch(`${API_BASE}/study/mock-test`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getHeaders() },
      body: JSON.stringify({ workspace_id: workspaceId, topic })
    });
    if (!res.ok) throw new Error("Failed to generate mock test");
    return res.json();
  },

  evaluateAnswer: async (workspaceId, question, userAnswer) => {
    const res = await customFetch(`${API_BASE}/study/evaluate-answer`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getHeaders() },
      body: JSON.stringify({ workspace_id: workspaceId, question, user_answer: userAnswer })
    });
    if (!res.ok) throw new Error("Failed to evaluate answer");
    return res.json();
  },

  generateFlashcards: async (workspaceId, topic) => {
    const res = await customFetch(`${API_BASE}/study/flashcards`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getHeaders() },
      body: JSON.stringify({ workspace_id: workspaceId, topic })
    });
    if (!res.ok) throw new Error("Failed to generate flashcards");
    return res.json();
  },

  // AI Tutor
  tutorTeach: async (workspaceId, topic, step = 0, simplify = false) => {
    const res = await customFetch(`${API_BASE}/tutor/teach`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getHeaders() },
      body: JSON.stringify({ workspace_id: workspaceId, topic, step, simplify })
    });
    if (!res.ok) throw new Error("Failed to fetch teaching content");
    return res.json();
  },

  tutorQuiz: async (workspaceId, topic, quizType = "mixed") => {
    const res = await customFetch(`${API_BASE}/tutor/quiz`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getHeaders() },
      body: JSON.stringify({ workspace_id: workspaceId, topic, quiz_type: quizType })
    });
    if (!res.ok) throw new Error("Failed to generate quiz");
    return res.json();
  },

  tutorAsk: async (workspaceId, question) => {
    const res = await customFetch(`${API_BASE}/tutor/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getHeaders() },
      body: JSON.stringify({ workspace_id: workspaceId, question })
    });
    if (!res.ok) throw new Error("Failed to ask tutor");
    return res.json();
  },

  tutorEvaluate: async (workspaceId, question, userAnswer, topic = null) => {
    const res = await customFetch(`${API_BASE}/tutor/evaluate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getHeaders() },
      body: JSON.stringify({ workspace_id: workspaceId, question, user_answer: userAnswer, topic })
    });
    if (!res.ok) throw new Error("Failed to evaluate answer");
    return res.json();
  },

  tutorProgress: async (workspaceId) => {
    const res = await customFetch(`${API_BASE}/tutor/progress?workspace_id=${workspaceId}`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error("Failed to fetch tutor progress");
    return res.json();
  },

  tutorUpdateProgress: async (workspaceId, topic, score, outOf) => {
    const res = await customFetch(`${API_BASE}/tutor/progress/update`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getHeaders() },
      body: JSON.stringify({ workspace_id: workspaceId, topic, score, out_of: outOf })
    });
    if (!res.ok) throw new Error("Failed to update progress");
    return res.json();
  },

  // ── CHAPTER SUMMARIES ──────────────────────────────────────────────────
  getChapters: async (documentId) => {
    const res = await customFetch(`${API_BASE}/chapters?document_id=${documentId}`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error("Failed to fetch chapters");
    return res.json();
  },

  getChapterSummary: async (chapterId) => {
    const res = await customFetch(`${API_BASE}/chapters/${chapterId}`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error("Failed to fetch chapter summary");
    return res.json();
  },

  getChapterAudioUrl: (chapterId) => {
    return `${API_BASE}/chapters/${chapterId}/audio`;
  }
};
