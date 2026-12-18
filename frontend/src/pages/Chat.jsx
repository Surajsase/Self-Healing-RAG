import React, { useState, useEffect, useRef } from "react";
import { api } from "../services/api";
import { 
  Sparkles, 
  Send, 
  Bot, 
  RefreshCw, 
  AlertCircle, 
  FileText, 
  XCircle, 
  CheckCircle, 
  Search, 
  Clock, 
  ThumbsUp, 
  ThumbsDown, 
  BookOpen, 
  Layers,
  ListChecks,
  Download,
  Plus,
  MessageSquare
} from "lucide-react";
import MarkdownRenderer from "../components/MarkdownRenderer";
import PdfViewer from "../components/PdfViewer";

class MarkdownErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  render() {
    if (this.state.hasError) {
      return <div className="text-red-500 p-4">Markdown Error: {this.state.error?.message}</div>;
    }
    return this.props.children;
  }
}

export default function Chat({ activeWorkspaceId }) {
  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [selectedMessage, setSelectedMessage] = useState(null); // track selected message for citations drawer
  const [activePdf, setActivePdf] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [researchMode, setResearchMode] = useState("deep_research");
  // Self-Healing mock trace states for demonstration in Chat Interface
  const [healedSteps, setHealedSteps] = useState({}); 

  const messagesEndRef = useRef(null);

  useEffect(() => {
    if (activeWorkspaceId) {
      loadSessions();
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    if (activeSessionId) {
      loadMessages();
    } else {
      setMessages([]);
    }
  }, [activeSessionId]);

  useEffect(() => {
    scrollToBottom();
  }, [messages, loading]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const loadSessions = async (q = "") => {
    try {
      const data = await api.listSessions(activeWorkspaceId, q);
      setSessions(data);
      if (data.length > 0 && !activeSessionId) {
        setActiveSessionId(data[0].id);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const loadMessages = async () => {
    try {
      const data = await api.getMessages(activeSessionId);
      setMessages(data);
    } catch (e) {
      console.error(e);
    }
  };

  const handleSearch = (val) => {
    setSearchQuery(val);
    loadSessions(val);
  };

  const handleCreateSession = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    try {
      const data = await api.createSession(activeWorkspaceId, newTitle);
      setSessions([data, ...sessions]);
      setActiveSessionId(data.id);
      setNewTitle("");
    } catch (e) {
      alert("Failed to create chat session.");
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userQuery = input;
    setInput("");
    setLoading(true);

    // Optimistically insert user message in view
    const tempUserMsg = { id: "user-" + Date.now(), role: "user", content: userQuery };
    setMessages(prev => [...prev, tempUserMsg]);

    const tempAssId = "streaming-" + Date.now();
    setMessages(prev => [...prev, { id: tempAssId, role: "assistant", content: "", loading: true }]);

    if (researchMode === "quick_answer") {
      // 1. QUICK ANSWER MODE (SSE Token Streaming)
      try {
        const token = localStorage.getItem("token");
        const url = `${api.API_BASE}/chats/sessions/${activeSessionId}/messages/stream?q=${encodeURIComponent(userQuery)}`;
        
        const response = await fetch(url, {
          headers: {
            "Authorization": `Bearer ${token}`
          }
        });

        if (!response.ok) throw new Error("Streaming connection failed");

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        
        let accumulated = "";
        let steps = [];

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value);
          const lines = chunk.split("\n");
          let currentEvent = "";

          for (const line of lines) {
            if (line.startsWith("event: ")) {
              currentEvent = line.substring(7).trim();
            } else if (line.startsWith("data: ")) {
              const dataStr = line.substring(6).trim();
              if (!dataStr) continue;
              try {
                const data = JSON.parse(dataStr);
                if (currentEvent === "step") {
                  steps.push(data);
                  setHealedSteps(prev => ({
                    ...prev,
                    [tempAssId]: {
                      retryCount: steps.filter(s => s.title.toLowerCase().includes("secondary") || s.title.toLowerCase().includes("reformulator")).length,
                      steps: [...steps],
                      critic: { grounded: true, confidence: 95 }
                    }
                  }));
                } else if (currentEvent === "message") {
                  accumulated += data.text;
                  setMessages(prev => prev.map(m =>
                    m.id === tempAssId ? { ...m, content: accumulated, loading: false } : m
                  ));
                } else if (currentEvent === "done") {
                  const finalId = data.id;
                  const metadata = data.metadata_json || {};

                  setMessages(prev => prev.map(m =>
                    m.id === tempAssId ? {
                      ...m,
                      id: finalId,
                      content: data.content,
                      metadata_json: metadata
                    } : m
                  ));

                  setHealedSteps(prev => {
                    const trace = prev[tempAssId];
                    const newHealed = { ...prev };
                    delete newHealed[tempAssId];
                    if (trace) {
                      newHealed[finalId] = trace;
                    }
                    return newHealed;
                  });
                }
              } catch (jsonErr) {}
            }
          }
        }

      } catch (err) {
        console.error(err);      } finally {
        setLoading(false);
      }
    } else {
      // 2. DEEP RESEARCH MODE (Comprehensive full-workspace scan with step tracer)
      try {
        let currentStepIdx = 0;
        const researchSteps = [
          { title: "Research Planner Agent", status: "success", text: "Analyzing primary query & drafting multi-topic research subtopics..." },
          { title: "Multi-Hop Retrieval Agent", status: "success", text: "Iteratively searching workspace vector corpus (extracting 50-100 chunks)..." },
          { title: "Evidence Collector Agent", status: "success", text: "Aggregating semantic results, preserving source citations, and mapping nodes..." },
          { title: "Evidence Deduplication Agent", status: "success", text: "Removing string overlaps and merging identical paragraphs..." },
          { title: "Fact Verification Agent", status: "success", text: "Running criticism assessment to verify claims and compute grounding confidence..." },
          { title: "Report Generator Agent", status: "success", text: "Compiling professional, structured Markdown analyst report..." }
        ];

        // Progressive UI steps visualization timer
        const timer = setInterval(() => {
          if (currentStepIdx < researchSteps.length) {
            const visible = researchSteps.slice(0, currentStepIdx + 1);
            setHealedSteps(prev => ({
              ...prev,
              [tempAssId]: {
                retryCount: 0,
                steps: visible,
                critic: { grounded: true, confidence: 95 }
              }
            }));
            currentStepIdx++;
          } else {
            clearInterval(timer);
          }
        }, 1200);

        const data = await api.executeResearch(activeWorkspaceId, userQuery, "deep_research", activeSessionId);
        clearInterval(timer);

        // Update all steps to success for final visualization
        setHealedSteps(prev => ({
          ...prev,
          [tempAssId]: {
            retryCount: 0,
            steps: researchSteps,
            critic: { grounded: true, confidence: data.confidence }
          }
        }));

        const finalResearchId = data.message_id || ("research-final-" + Date.now());
        setMessages(prev => prev.map(m =>
          m.id === tempAssId ? {
            ...m,
            id: finalResearchId,
            content: data.report,
            loading: false,
            metadata_json: {
              confidence: data.confidence / 100,
              sources: data.sources,
              documents_used: data.documents_used,
              pages_analyzed: data.pages_analyzed,
              sub_questions: data.sub_questions,
              raw_evidence: data.raw_evidence,
              unique_evidence: data.unique_evidence,
              isDeepResearch: true
            }
          } : m
        ));

        // Re-map healed steps to final Research ID
        setHealedSteps(prev => {
          const trace = prev[tempAssId];
          const newHealed = { ...prev };
          delete newHealed[tempAssId];
          if (trace) {
            newHealed[finalResearchId] = trace;
          }
          return newHealed;
        });

      } catch (err) {
        console.error(err);
        alert("Deep research execution failed.");
      } finally {
        setLoading(false);
      }
    }
  };

  const handleFeedback = async (messageId, rating) => {
    try {
      await api.sendMessageFeedback(messageId, rating);
      setMessages(prev => prev.map(m =>
        m.id === messageId ? { ...m, rating } : m
      ));
    } catch (e) {
      alert("Failed to save feedback.");
    }
  };

  const handleExportPDF = async () => {
    if (!activeSessionId) return;
    try {
      await api.exportChatPdf(activeSessionId);
    } catch (e) {
      alert("Failed to export chat to PDF.");
    }
  };

  const getConfidenceColor = (score) => {
    if (score >= 0.8) return "text-emerald-500 bg-emerald-500/10 border-emerald-500/20";
    if (score >= 0.5) return "text-amber-500 bg-amber-500/10 border-amber-500/20";
    return "text-red-500 bg-red-500/10 border-red-500/20";
  };

  return (
    <div className="flex h-[calc(100vh-100px)] overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm relative">
      {/* Session Navigation Panel */}
      <div className="w-64 border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 flex flex-col justify-between hidden md:flex flex-shrink-0">
        <div className="p-4 flex flex-col gap-4 overflow-y-auto">
          {/* Create new chat session */}
          <form onSubmit={handleCreateSession} className="flex gap-2">
            <input
              type="text"
              required
              placeholder="New Session..."
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-cyan-500"
            />
            <button
              type="submit"
              className="p-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </form>

          {/* Search Previous Chats */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search chat content..."
              value={searchQuery}
              onChange={(e) => handleSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-cyan-500"
            />
          </div>

          {/* Chat History list */}
          <div className="flex flex-col gap-1.5 mt-2">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2">History</span>
            <div className="flex flex-col gap-1 overflow-y-auto max-h-[350px]">
              {sessions.map((sess) => {
                const isActive = activeSessionId === sess.id;
                return (
                  <button
                    key={sess.id}
                    onClick={() => setActiveSessionId(sess.id)}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left text-xs transition-colors truncate ${
                      isActive
                        ? "bg-slate-200/50 dark:bg-slate-800 text-slate-950 dark:text-white font-semibold"
                        : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-850 hover:text-slate-850"
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-cyan-500 flex-shrink-0" />
                    <span className="truncate">{sess.title}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Main Conversation Window */}
      {/* Main Container for Split Screen */}
      <div className="flex-1 flex min-w-0 h-full relative">
        <div className={`flex flex-col justify-between bg-white dark:bg-slate-950 min-w-0 h-full transition-all duration-300 ${activePdf ? 'w-1/2' : 'w-full'}`}>
        {/* Chat header bar */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-900/10">
          <div className="flex flex-col">
            <h2 className="font-bold text-sm">
              {sessions.find(s => s.id === activeSessionId)?.title || "Select Chat Session"}
            </h2>
            <span className="text-[10px] text-slate-400">Self-Healing Multi-Agent RAG execution sandbox</span>
          </div>
          {activeSessionId && (
            <button
              onClick={handleExportPDF}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-650 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-850 transition-colors"
              title="Download Conversation PDF"
            >
              <Download className="w-3.5 h-3.5" /> Export PDF
            </button>
          )}
        </div>

        {/* Messages list */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 flex flex-col gap-6">
          {messages.map((msg) => {
            const isUser = msg.role === "user";
            const sources = msg.metadata_json?.sources || [];
            const confidence = msg.metadata_json?.confidence;
            
            const docsUsed = msg.metadata_json?.documents_used;
            const pagesAnalyzed = msg.metadata_json?.pages_analyzed;
            const isDeepResearch = msg.metadata_json?.isDeepResearch;
            
            // Extract steps for this message
            const trace = healedSteps[msg.id];
            
            return (
              <div key={msg.id} className={`flex gap-4 max-w-3xl ${isUser ? "ml-auto flex-row-reverse" : "mr-auto"}`}>
                <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs flex-shrink-0 select-none ${
                  isUser 
                    ? "bg-slate-800 text-white" 
                    : "bg-gradient-to-tr from-cyan-400 to-indigo-600 text-white shadow-md shadow-cyan-500/10"
                }`}>
                  {isUser ? "U" : <Sparkles className="w-4.5 h-4.5 text-white" />}
                </div>

                <div className="flex flex-col gap-2 min-w-0">
                  <div className={`p-4 rounded-2xl text-sm leading-relaxed border relative group/msg ${
                    isUser 
                      ? "bg-slate-900 border-transparent text-white" 
                      : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                  }`}>
                    {/* Render Report Markdown or Plain text */}
                    {isUser ? (
                      <span className="whitespace-pre-wrap">{msg.content}</span>
                    ) : (
                      <div className="prose dark:prose-invert font-sans shadow-sm max-w-none text-sm">
                        <MarkdownErrorBoundary>
                          <MarkdownRenderer content={msg.content || ""} />
                        </MarkdownErrorBoundary>
                      </div>
                    )}

                    {/* Upvote / Downvote buttons on hover */}
                    {!isUser && msg.id && !msg.loading && (
                      <div className="absolute -right-12 top-2 flex flex-col gap-1 opacity-0 group-hover/msg:opacity-100 transition-opacity">
                        <button
                          onClick={() => handleFeedback(msg.id, 1)}
                          className={`p-1 rounded bg-slate-100 dark:bg-slate-800 border hover:bg-slate-200 transition-colors ${msg.rating === 1 ? "text-emerald-500 border-emerald-500/30" : "text-slate-400 border-transparent"}`}
                          title="Thumbs Up"
                        >
                          <ThumbsUp className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => handleFeedback(msg.id, -1)}
                          className={`p-1 rounded bg-slate-100 dark:bg-slate-800 border hover:bg-slate-200 transition-colors ${msg.rating === -1 ? "text-red-500 border-red-500/30" : "text-slate-400 border-transparent"}`}
                          title="Thumbs Down"
                        >
                          <ThumbsDown className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Render Sources, Confidence, and Retry Steps for Assistant Messages */}
                  {!isUser && (
                    <div className="flex flex-wrap items-center gap-3 mt-1.5">
                      {/* Confidence Display */}
                      {confidence !== undefined && (
                        <span className={`px-2.5 py-1 rounded-full border text-[10px] font-bold flex items-center gap-1 ${getConfidenceColor(confidence)}`}>
                          Confidence: {Math.round(confidence * 100)}%
                        </span>
                      )}

                      {/* Source count citations viewer */}
                      {sources.length > 0 && (
                        <button
                          onClick={() => setSelectedMessage(msg)}
                          className="px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-800 hover:bg-slate-50 dark:hover:bg-slate-850 text-[10px] font-bold flex items-center gap-1 transition-colors"
                        >
                          <BookOpen className="w-3.5 h-3.5 text-cyan-500" /> {sources.length} Sources
                        </button>
                      )}

                      {/* Deep Research telemetry metrics */}
                      {isDeepResearch && docsUsed !== undefined && (
                        <span className="px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-800 text-[10px] text-slate-450 font-bold flex items-center gap-1">
                          <FileText className="w-3.5 h-3.5 text-indigo-500" /> {docsUsed} Docs Analyzed
                        </span>
                      )}
                      {isDeepResearch && pagesAnalyzed !== undefined && (
                        <span className="px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-800 text-[10px] text-slate-450 font-bold flex items-center gap-1">
                          <Layers className="w-3.5 h-3.5 text-violet-500" /> {pagesAnalyzed} Pages Scanned
                        </span>
                      )}

                      {isDeepResearch && msg.metadata_json?.sub_questions?.length > 0 && (
                        <span className="px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-800 text-[10px] text-slate-450 font-bold flex items-center gap-1">
                          <ListChecks className="w-3.5 h-3.5 text-emerald-500" /> {msg.metadata_json.sub_questions.length} Sub-Topics
                        </span>
                      )}

                      {/* Self Healing / Deep Research steps trace visualization */}
                      {trace && (
                        <div className="relative group">
                          <span className="px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-800 text-slate-500 text-[10px] font-bold flex items-center gap-1 cursor-pointer">
                            <RefreshCw className={`w-3 h-3 text-cyan-500 ${msg.loading ? "animate-spin" : ""}`} /> 
                            {isDeepResearch ? "Research Pipeline Trace" : `Self-Healed (${trace.retryCount})`}
                          </span>
                          
                          {/* Hover Tooltip dropdown */}
                          <div className="absolute bottom-6 left-0 z-20 w-80 p-4 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 shadow-xl hidden group-hover:flex flex-col gap-3">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Multi-Agent Execution Trail</span>
                            <div className="flex flex-col gap-3">
                              {trace.steps.map((st, sidx) => (
                                <div key={sidx} className="flex gap-2.5 text-xs">
                                  {st.status === "success" ? (
                                    <CheckCircle className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                                  ) : (
                                    <XCircle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
                                  )}
                                  <div className="flex flex-col">
                                    <span className="font-semibold">{st.title}</span>
                                    <span className="text-[10px] text-slate-400 mt-0.5 leading-relaxed">{st.text}</span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {loading && messages[messages.length - 1]?.loading && (
            <div className="flex gap-4 max-w-3xl mr-auto">
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-cyan-400 to-indigo-600 flex items-center justify-center font-bold text-xs flex-shrink-0 animate-pulse">
                <Sparkles className="w-4.5 h-4.5 text-white" />
              </div>
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm flex items-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin text-cyan-500" /> 
                {researchMode === "deep_research" 
                  ? "Multi-agent planner, retriever, and critic verification engine is analyzing entire workspace..."
                  : "System is retrieving, evaluating, and self-healing context..."
                }
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>



        {/* Input box */}
        <form onSubmit={handleSend} className="p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex gap-2">
          <input
            type="text"
            required
            disabled={!activeSessionId || loading}
            placeholder={activeSessionId ? "Ask a question about workspace documents..." : "Select or create a chat session to begin"}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            className="flex-1 px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!activeSessionId || loading || !input.trim()}
            className="px-5 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-bold text-sm shadow-md flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" /> Send
          </button>
        </form>
      </div>

      {activePdf && (
        <div className="absolute inset-0 lg:static lg:inset-auto w-full lg:w-1/2 h-full bg-slate-900 border-l border-slate-200 dark:border-slate-800 z-40">
          <PdfViewer
            fileUrl={`${api.API_BASE}/documents/download?workspace_id=${activeWorkspaceId}&filename=${encodeURIComponent(activePdf.filename)}`}
            initialPage={activePdf.page_number}
            initialKeyword={activePdf.keyword}
            onClose={() => setActivePdf(null)}
          />
        </div>
      )}
    </div>

      {/* Citations Drawer overlay */}
      {selectedMessage && (
        <div className="absolute inset-y-0 right-0 w-80 z-30 bg-slate-50 dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col p-5 gap-5 animate-slide-in">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm flex items-center gap-2">
              <BookOpen className="w-4.5 h-4.5 text-cyan-500" /> Citations List
            </h3>
            <button
              onClick={() => setSelectedMessage(null)}
              className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-850 text-slate-400 hover:text-slate-605"
            >
              <XCircle className="w-5 h-5" />
            </button>
          </div>
          
          {selectedMessage.metadata_json?.sub_questions?.length > 0 && (
            <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-xs uppercase tracking-wider font-bold text-slate-500 mb-2">Deep Research Plan</div>
              <ul className="list-disc list-inside space-y-1 text-sm text-slate-700 dark:text-slate-300">
                {selectedMessage.metadata_json.sub_questions.map((sq, idx) => (
                  <li key={idx}>{sq}</li>
                ))}
              </ul>
            </div>
          )}

          {selectedMessage.metadata_json?.raw_evidence?.length > 0 && (
            <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-xs uppercase tracking-wider font-bold text-slate-500 mb-2">Raw Evidence Preview</div>
              <p className="text-[10px] uppercase tracking-wider text-slate-400 mb-3">Displaying first 3 of {selectedMessage.metadata_json.raw_evidence.length} retrieved chunks.</p>
              <div className="space-y-3">
                {selectedMessage.metadata_json.raw_evidence.slice(0, 3).map((ev, idx) => (
                  <div key={idx} className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1">{ev.metadata?.filename || 'unknown'} — Page {ev.metadata?.page_number || 1}</div>
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">{ev.chunk_text}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {selectedMessage.metadata_json?.unique_evidence?.length > 0 && (
            <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-xs uppercase tracking-wider font-bold text-slate-500 mb-2">Deduplicated Evidence Preview</div>
              <p className="text-[10px] uppercase tracking-wider text-slate-400 mb-3">Displaying first 3 of {selectedMessage.metadata_json.unique_evidence.length} unique chunks.</p>
              <div className="space-y-3">
                {selectedMessage.metadata_json.unique_evidence.slice(0, 3).map((ev, idx) => (
                  <div key={idx} className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1">{ev.metadata?.filename || 'unknown'} — Page {ev.metadata?.page_number || 1}</div>
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">{ev.chunk_text}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-4 overflow-y-auto flex-1">
            {(selectedMessage.metadata_json?.sources || []).map((src, idx) => (
              <div key={idx} className="p-3.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-150 dark:border-slate-850 flex flex-col gap-2">
                <div className="flex justify-between items-center text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <span className="truncate max-w-[150px]">{src.filename}</span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">Page {src.page_number}</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400 italic">
                  "{src.chunk_text}"
                </p>
                <div className="flex justify-end mt-1">
                  <button
                    onClick={() => setActivePdf({ filename: src.filename, page_number: src.page_number, keyword: src.chunk_text?.substring(0, 30) })}
                    className="px-3 py-1.5 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 font-bold text-[10px] rounded-lg transition-colors flex items-center gap-1.5"
                  >
                    <BookOpen className="w-3.5 h-3.5" /> View in PDF
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
