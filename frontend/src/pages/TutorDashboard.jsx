import React, { useState, useEffect } from "react";
import {
  Brain, BookOpen, Trophy, Target, Zap, ChevronRight,
  RotateCcw, CheckCircle, XCircle, AlertTriangle, Star,
  BarChart2, Flame, ArrowRight, RefreshCw, Lightbulb,
  ClipboardList, MessageSquare, TrendingUp, Award
} from "lucide-react";
import { api } from "../services/api";
import MarkdownRenderer from "../components/MarkdownRenderer";

const STEPS = ["Introduction", "Core Concepts", "Examples", "Applications", "Quiz & Review"];
const QUIZ_TYPES = [
  { key: "mixed", label: "Mixed", icon: "🎯" },
  { key: "mcq", label: "MCQ", icon: "☑️" },
  { key: "short", label: "Short Answer", icon: "✏️" },
  { key: "viva", label: "Viva", icon: "🎤" },
];

const TABS = [
  { key: "teach", label: "Teach Me", icon: BookOpen },
  { key: "quiz", label: "Quiz", icon: ClipboardList },
  { key: "evaluate", label: "Evaluate", icon: Target },
  { key: "ask", label: "Ask AI", icon: MessageSquare },
];

// ── Confidence ring ──────────────────────────────────────────────────
function ConfidenceRing({ pct }) {
  const r = 28, circ = 2 * Math.PI * r;
  const dash = ((pct / 100) * circ).toFixed(1);
  const color = pct >= 75 ? "#10b981" : pct >= 50 ? "#f59e0b" : "#ef4444";
  return (
    <svg width="72" height="72" className="rotate-[-90deg]">
      <circle cx="36" cy="36" r={r} fill="none" stroke="#1e293b" strokeWidth="6" />
      <circle cx="36" cy="36" r={r} fill="none" stroke={color} strokeWidth="6"
        strokeDasharray={`${dash} ${circ}`} strokeLinecap="round" />
      <text x="36" y="40" textAnchor="middle" fill={color}
        fontSize="13" fontWeight="bold" className="rotate-90 origin-center"
        style={{ transform: "rotate(90deg)", transformOrigin: "36px 36px" }}>
        {pct}%
      </text>
    </svg>
  );
}

// ── Grade badge ───────────────────────────────────────────────────────
function GradeBadge({ grade }) {
  const map = {
    Excellent: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30",
    Good: "bg-cyan-500/20 text-cyan-400 border-cyan-500/30",
    Average: "bg-amber-500/20 text-amber-400 border-amber-500/30",
    "Needs Improvement": "bg-red-500/20 text-red-400 border-red-500/30",
  };
  return (
    <span className={`px-3 py-1 rounded-full text-xs font-bold border ${map[grade] || map["Average"]}`}>
      {grade}
    </span>
  );
}

// ── MCQ Option ────────────────────────────────────────────────────────
function McqOption({ letter, text, selected, correct, revealed, onClick }) {
  let cls = "border-slate-700 bg-slate-800/50 hover:border-cyan-500 hover:bg-cyan-500/5 cursor-pointer";
  if (selected && !revealed) cls = "border-cyan-500 bg-cyan-500/10";
  if (revealed) {
    if (letter === correct) cls = "border-emerald-500 bg-emerald-500/10 text-emerald-300";
    else if (selected) cls = "border-red-500 bg-red-500/10 text-red-300";
  }
  return (
    <button onClick={onClick} disabled={revealed}
      className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border text-left transition-all text-sm ${cls}`}>
      <span className="w-7 h-7 rounded-lg bg-slate-700 flex items-center justify-center font-bold text-xs flex-shrink-0">
        {letter}
      </span>
      <span>{text}</span>
      {revealed && letter === correct && <CheckCircle className="w-4 h-4 text-emerald-400 ml-auto" />}
      {revealed && selected && letter !== correct && <XCircle className="w-4 h-4 text-red-400 ml-auto" />}
    </button>
  );
}

export default function TutorDashboard({ activeWorkspaceId }) {
  const [activeTab, setActiveTab] = useState("teach");
  const [progress, setProgress] = useState(null);
  const [progressLoading, setProgressLoading] = useState(false);

  // Teach state
  const [teachTopic, setTeachTopic] = useState("");
  const [teachStep, setTeachStep] = useState(0);
  const [teachContent, setTeachContent] = useState(null);
  const [teachLoading, setTeachLoading] = useState(false);
  const [teachStarted, setTeachStarted] = useState(false);

  // Quiz state
  const [quizTopic, setQuizTopic] = useState("");
  const [quizType, setQuizType] = useState("mixed");
  const [quiz, setQuiz] = useState(null);
  const [quizLoading, setQuizLoading] = useState(false);
  const [mcqAnswers, setMcqAnswers] = useState({});
  const [mcqRevealed, setMcqRevealed] = useState({});
  const [shortAnswers, setShortAnswers] = useState({});
  const [quizSubmitting, setQuizSubmitting] = useState(false);
  const [quizResult, setQuizResult] = useState(null);

  // Evaluate state
  const [evalQuestion, setEvalQuestion] = useState("");
  const [evalAnswer, setEvalAnswer] = useState("");
  const [evalTopic, setEvalTopic] = useState("");
  const [evalResult, setEvalResult] = useState(null);
  const [evalLoading, setEvalLoading] = useState(false);

  // Ask state
  const [askQuery, setAskQuery] = useState("");
  const [askResult, setAskResult] = useState(null);
  const [askLoading, setAskLoading] = useState(false);

  useEffect(() => {
    if (activeWorkspaceId) loadProgress();
  }, [activeWorkspaceId]);

  const loadProgress = async () => {
    setProgressLoading(true);
    try {
      const data = await api.tutorProgress(activeWorkspaceId);
      setProgress(data);
    } catch (e) { /* silently fail */ }
    setProgressLoading(false);
  };

  // ── TEACH ──────────────────────────────────────────────────────────
  const startTeaching = async () => {
    if (!teachTopic.trim()) return;
    setTeachLoading(true);
    setTeachStarted(true);
    setTeachStep(0);
    try {
      const data = await api.tutorTeach(activeWorkspaceId, teachTopic, 0, false);
      setTeachContent(data);
    } catch (e) { alert("Failed to start lesson: " + e.message); }
    setTeachLoading(false);
  };

  const nextStep = async () => {
    if (teachStep >= 4) return;
    const next = teachStep + 1;
    setTeachLoading(true);
    setTeachStep(next);
    try {
      const data = await api.tutorTeach(activeWorkspaceId, teachTopic, next, false);
      setTeachContent(data);
    } catch (e) { alert("Failed to load next step: " + e.message); }
    setTeachLoading(false);
  };

  const explainSimpler = async () => {
    setTeachLoading(true);
    try {
      const data = await api.tutorTeach(activeWorkspaceId, teachTopic, teachStep, true);
      setTeachContent(data);
    } catch (e) { alert("Failed: " + e.message); }
    setTeachLoading(false);
  };

  const resetTeach = () => {
    setTeachStarted(false);
    setTeachContent(null);
    setTeachStep(0);
    setTeachTopic("");
  };

  // ── QUIZ ───────────────────────────────────────────────────────────
  const generateQuiz = async () => {
    if (!quizTopic.trim()) return;
    setQuizLoading(true);
    setQuiz(null);
    setQuizResult(null);
    setMcqAnswers({});
    setMcqRevealed({});
    setShortAnswers({});
    try {
      const data = await api.tutorQuiz(activeWorkspaceId, quizTopic, quizType);
      setQuiz(data);
    } catch (e) { alert("Failed to generate quiz: " + e.message); }
    setQuizLoading(false);
  };

  const revealMcq = (idx, letter) => {
    if (mcqRevealed[idx]) return;
    setMcqAnswers(prev => ({ ...prev, [idx]: letter }));
    setMcqRevealed(prev => ({ ...prev, [idx]: true }));
  };

  const submitQuiz = async () => {
    setQuizSubmitting(true);
    try {
      // Combine all answers into one text for evaluation
      const combined = (quiz?.questions || []).map((q, i) => {
        const ans = mcqAnswers[i] || shortAnswers[i] || "(no answer)";
        return `Q${i + 1}: ${q.question}\nAnswer: ${ans}`;
      }).join("\n\n");

      const result = await api.tutorEvaluate(
        activeWorkspaceId,
        `Quiz on ${quizTopic}`,
        combined,
        quizTopic
      );
      setQuizResult(result);
      loadProgress();
    } catch (e) { alert("Evaluation failed: " + e.message); }
    setQuizSubmitting(false);
  };

  // ── EVALUATE ───────────────────────────────────────────────────────
  const submitEval = async () => {
    if (!evalQuestion.trim() || !evalAnswer.trim()) return;
    setEvalLoading(true);
    setEvalResult(null);
    try {
      const result = await api.tutorEvaluate(
        activeWorkspaceId, evalQuestion, evalAnswer, evalTopic || null
      );
      setEvalResult(result);
      loadProgress();
    } catch (e) { alert("Evaluation failed: " + e.message); }
    setEvalLoading(false);
  };

  // ── ASK ────────────────────────────────────────────────────────────
  const submitAsk = async () => {
    if (!askQuery.trim()) return;
    setAskLoading(true);
    setAskResult(null);
    try {
      const data = await api.tutorAsk(activeWorkspaceId, askQuery);
      setAskResult(data);
    } catch (e) { alert("Failed: " + e.message); }
    setAskLoading(false);
  };

  // ── RENDER ─────────────────────────────────────────────────────────
  return (
    <div className="flex h-[calc(100vh-100px)] overflow-hidden bg-slate-900 text-slate-100">

      {/* ── LEFT SIDEBAR ── Progress ──────────────────────────────── */}
      <div className="w-64 flex-shrink-0 border-r border-slate-800 bg-slate-900/60 flex flex-col overflow-y-auto hidden lg:flex">
        <div className="p-4 border-b border-slate-800">
          <h2 className="font-bold text-sm text-slate-300 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-cyan-400" /> Learning Progress
          </h2>
        </div>

        {progressLoading ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="w-6 h-6 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : progress ? (
          <div className="p-4 flex flex-col gap-5">
            {/* Streak */}
            <div className="flex items-center gap-3 bg-slate-800/50 rounded-xl p-3">
              <Flame className="w-6 h-6 text-orange-400" />
              <div>
                <p className="text-xs text-slate-400">Study Streak</p>
                <p className="font-bold text-orange-400">{progress.learning_streak} day{progress.learning_streak !== 1 ? "s" : ""}</p>
              </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: "Topics", value: progress.topics_studied_count, icon: BookOpen, color: "text-cyan-400" },
                { label: "Quizzes", value: progress.total_quizzes, icon: ClipboardList, color: "text-indigo-400" },
              ].map(s => (
                <div key={s.label} className="bg-slate-800/50 rounded-xl p-3 text-center">
                  <s.icon className={`w-4 h-4 ${s.color} mx-auto mb-1`} />
                  <p className="font-bold text-lg">{s.value}</p>
                  <p className="text-[10px] text-slate-500">{s.label}</p>
                </div>
              ))}
            </div>

            {/* Avg Score */}
            <div>
              <p className="text-xs text-slate-400 mb-1.5 flex items-center gap-1">
                <BarChart2 className="w-3 h-3" /> Avg Score
              </p>
              <div className="w-full bg-slate-800 rounded-full h-2">
                <div
                  className="h-2 rounded-full bg-gradient-to-r from-cyan-500 to-emerald-500 transition-all"
                  style={{ width: `${progress.avg_score_pct}%` }}
                />
              </div>
              <p className="text-xs text-slate-400 mt-1 text-right">{progress.avg_score_pct}%</p>
            </div>

            {/* Weak topics */}
            {progress.weak_topics?.length > 0 && (
              <div>
                <p className="text-xs font-bold text-red-400 mb-2 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" /> Weak Topics
                </p>
                <div className="flex flex-col gap-1.5">
                  {progress.weak_topics.map(t => (
                    <button key={t.topic}
                      onClick={() => { setTeachTopic(t.topic); setActiveTab("teach"); }}
                      className="text-left text-xs px-2.5 py-1.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-300 hover:bg-red-500/20 transition-colors flex items-center justify-between">
                      <span className="truncate">{t.topic}</span>
                      <ArrowRight className="w-3 h-3 flex-shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Strong topics */}
            {progress.strong_topics?.length > 0 && (
              <div>
                <p className="text-xs font-bold text-emerald-400 mb-2 flex items-center gap-1">
                  <Star className="w-3 h-3" /> Strong Topics
                </p>
                <div className="flex flex-col gap-1.5">
                  {progress.strong_topics.map(t => (
                    <div key={t.topic}
                      className="text-xs px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 flex items-center gap-1.5">
                      <Award className="w-3 h-3 flex-shrink-0" />
                      <span className="truncate">{t.topic}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Quiz history */}
            {progress.topics?.some(t => t.quiz_scores?.length > 0) && (
              <div>
                <p className="text-xs font-bold text-slate-400 mb-2 flex items-center gap-1">
                  <Trophy className="w-3 h-3" /> Quiz History
                </p>
                <div className="flex flex-col gap-1">
                  {progress.topics
                    .filter(t => t.quiz_scores?.length > 0)
                    .slice(-5)
                    .reverse()
                    .map((t, i) => {
                      const last = t.quiz_scores[t.quiz_scores.length - 1];
                      const pct = Math.round((last.score / last.total) * 100);
                      return (
                        <div key={i} className="flex items-center justify-between text-xs px-2 py-1 rounded bg-slate-800/40">
                          <span className="text-slate-400 truncate max-w-[100px]">{t.topic}</span>
                          <span className={`font-bold ${pct >= 70 ? "text-emerald-400" : pct >= 50 ? "text-amber-400" : "text-red-400"}`}>
                            {last.score}/{last.total}
                          </span>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-slate-500 p-4 text-center">
            <Brain className="w-10 h-10 mb-3 opacity-30" />
            <p className="text-xs">Complete quizzes to see your progress here.</p>
          </div>
        )}
      </div>

      {/* ── CENTER PANEL ── Teaching Interface ───────────────────── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">

        {/* Tabs */}
        <div className="flex gap-1 px-4 pt-4 pb-0 border-b border-slate-800 flex-shrink-0">
          {TABS.map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button key={tab.key} onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-sm font-semibold transition-all border-b-2 ${
                  isActive
                    ? "text-cyan-400 border-cyan-400 bg-cyan-500/5"
                    : "text-slate-500 border-transparent hover:text-slate-300"
                }`}>
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-6">

          {/* ── TEACH ME ─────────────────────────────────────────── */}
          {activeTab === "teach" && (
            <div className="max-w-3xl mx-auto flex flex-col gap-6">
              {!teachStarted ? (
                <div className="bg-slate-800/60 rounded-2xl border border-slate-700 p-8 text-center">
                  <Brain className="w-14 h-14 text-cyan-400 mx-auto mb-4" />
                  <h2 className="text-2xl font-bold mb-2">AI Tutor — Teaching Mode</h2>
                  <p className="text-slate-400 mb-6 text-sm">
                    Enter any topic. The AI will guide you through 5 structured steps, grounded in your uploaded documents.
                  </p>
                  <div className="flex gap-3 max-w-lg mx-auto">
                    <input
                      type="text"
                      placeholder="e.g. Convolutional Neural Networks"
                      className="flex-1 px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 focus:outline-none focus:border-cyan-500 text-sm"
                      value={teachTopic}
                      onChange={e => setTeachTopic(e.target.value)}
                      onKeyDown={e => e.key === "Enter" && startTeaching()}
                    />
                    <button onClick={startTeaching} disabled={!teachTopic.trim()}
                      className="px-5 py-3 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-900 font-bold rounded-xl flex items-center gap-2 transition-colors">
                      <Zap className="w-4 h-4" /> Start
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Step progress bar */}
                  <div className="bg-slate-800/60 rounded-2xl border border-slate-700 p-4">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="font-bold text-slate-200 text-sm">{teachTopic}</h3>
                      <button onClick={resetTeach} className="text-slate-500 hover:text-slate-300 p-1 rounded">
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex gap-1.5">
                      {STEPS.map((s, i) => (
                        <div key={s} className="flex-1 flex flex-col items-center gap-1">
                          <div className={`w-full h-1.5 rounded-full transition-all ${
                            i < teachStep ? "bg-emerald-500" : i === teachStep ? "bg-cyan-500" : "bg-slate-700"
                          }`} />
                          <span className={`text-[9px] font-medium ${
                            i === teachStep ? "text-cyan-400" : i < teachStep ? "text-emerald-400" : "text-slate-600"
                          }`}>
                            {s}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Current step card */}
                  <div className="bg-slate-800/60 rounded-2xl border border-slate-700 p-6 min-h-[300px]">
                    {teachLoading ? (
                      <div className="flex flex-col items-center justify-center h-64">
                        <div className="w-12 h-12 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin mb-4" />
                        <p className="text-slate-400 text-sm">Preparing {STEPS[teachStep]}…</p>
                      </div>
                    ) : teachContent ? (
                      <div>
                        <div className="flex items-center gap-2 mb-4">
                          <span className="text-xs px-2.5 py-1 rounded-full bg-cyan-500/15 text-cyan-400 font-bold border border-cyan-500/20">
                            Step {teachStep + 1} of {STEPS.length}
                          </span>
                          <span className="text-xs text-slate-400 font-semibold">{teachContent.step_name}</span>
                          {teachContent.simplified && (
                            <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/20">
                              Simplified
                            </span>
                          )}
                        </div>
                        <MarkdownRenderer content={teachContent.content} />
                        {teachContent.sources?.length > 0 && (
                          <div className="mt-5 pt-4 border-t border-slate-700/60">
                            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">📄 Document Sources</p>
                            <div className="flex flex-wrap gap-2">
                              {teachContent.sources.map((s, i) => (
                                <span key={i} className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-700/60 border border-slate-600/40 text-slate-400">
                                  {s.filename} · p.{s.page_number}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : null}
                  </div>

                  {/* Action buttons */}
                  {!teachLoading && teachContent && (
                    <div className="flex gap-3">
                      <button onClick={explainSimpler}
                        className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 text-sm font-semibold transition-all">
                        <Lightbulb className="w-4 h-4" /> Explain Simpler
                      </button>
                      {teachStep < 4 ? (
                        <button onClick={nextStep}
                          className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-900 font-bold text-sm transition-all">
                          Next Step <ChevronRight className="w-4 h-4" />
                        </button>
                      ) : (
                        <button onClick={() => { setQuizTopic(teachTopic); setActiveTab("quiz"); }}
                          className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-900 font-bold text-sm transition-all">
                          <Trophy className="w-4 h-4" /> Take Quiz Now!
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* ── QUIZ ─────────────────────────────────────────────── */}
          {activeTab === "quiz" && (
            <div className="max-w-3xl mx-auto flex flex-col gap-5">
              {/* Config */}
              <div className="bg-slate-800/60 rounded-2xl border border-slate-700 p-5">
                <h2 className="font-bold text-slate-200 mb-4 flex items-center gap-2">
                  <ClipboardList className="w-5 h-5 text-cyan-400" /> Generate Quiz
                </h2>
                <div className="flex gap-2 mb-4 flex-wrap">
                  {QUIZ_TYPES.map(qt => (
                    <button key={qt.key} onClick={() => setQuizType(qt.key)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                        quizType === qt.key
                          ? "border-cyan-500 bg-cyan-500/15 text-cyan-400"
                          : "border-slate-700 bg-slate-800 text-slate-400 hover:border-slate-600"
                      }`}>
                      {qt.icon} {qt.label}
                    </button>
                  ))}
                </div>
                <div className="flex gap-3">
                  <input
                    type="text"
                    placeholder="Topic (e.g. Backpropagation)"
                    className="flex-1 px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 focus:outline-none focus:border-cyan-500 text-sm"
                    value={quizTopic}
                    onChange={e => setQuizTopic(e.target.value)}
                    onKeyDown={e => e.key === "Enter" && generateQuiz()}
                  />
                  <button onClick={generateQuiz} disabled={quizLoading || !quizTopic.trim()}
                    className="px-4 py-2.5 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-900 font-bold rounded-xl flex items-center gap-2 text-sm transition-all">
                    {quizLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                    Generate
                  </button>
                </div>
              </div>

              {/* Questions */}
              {quiz && !quizResult && (
                <div className="flex flex-col gap-4">
                  {quiz.questions.map((q, i) => (
                    <div key={i} className="bg-slate-800/60 rounded-2xl border border-slate-700 p-5">
                      <p className="text-xs font-bold text-slate-500 mb-2">
                        Q{i + 1} — <span className="uppercase tracking-wider">{q.type}</span>
                      </p>
                      <p className="text-sm font-semibold text-slate-200 mb-3">{q.question}</p>

                      {q.type === "mcq" && q.options ? (
                        <div className="flex flex-col gap-2">
                          {Object.entries(q.options).map(([letter, text]) => (
                            <McqOption key={letter} letter={letter} text={text}
                              selected={mcqAnswers[i] === letter}
                              correct={q.correct_answer}
                              revealed={!!mcqRevealed[i]}
                              onClick={() => revealMcq(i, letter)}
                            />
                          ))}
                        </div>
                      ) : (
                        <textarea
                          rows={3}
                          placeholder="Type your answer here…"
                          className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 focus:outline-none focus:border-cyan-500 text-sm resize-none"
                          value={shortAnswers[i] || ""}
                          onChange={e => setShortAnswers(prev => ({ ...prev, [i]: e.target.value }))}
                        />
                      )}
                    </div>
                  ))}

                  <button onClick={submitQuiz} disabled={quizSubmitting}
                    className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-900 font-bold flex items-center justify-center gap-2 transition-all">
                    {quizSubmitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                    Submit & Get Score
                  </button>

                  {/* Quiz Sources */}
                  {quiz.sources?.length > 0 && (
                    <div className="mt-2 pt-4 border-t border-slate-700/60">
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">📄 Generated from Documents</p>
                      <div className="flex flex-wrap gap-2">
                        {quiz.sources.map((s, i) => (
                          <span key={i} className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-700/60 border border-slate-600/40 text-slate-400">
                            {s.filename} · p.{s.page_number}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Quiz result */}
              {quizResult && (
                <div className="bg-slate-800/60 rounded-2xl border border-slate-700 p-6">
                  <div className="flex items-center justify-between mb-5">
                    <h3 className="text-lg font-bold">Quiz Results</h3>
                    <GradeBadge grade={quizResult.grade || "Average"} />
                  </div>
                  <div className="flex gap-6 mb-5">
                    <ConfidenceRing pct={quizResult.accuracy_pct || 0} />
                    <div className="flex flex-col gap-1.5 justify-center">
                      <p className="text-2xl font-bold">{quizResult.estimated_marks}</p>
                      <p className="text-slate-400 text-sm">Estimated marks</p>
                      <p className="text-slate-400 text-sm">Score: {quizResult.score}/{quizResult.out_of}</p>
                    </div>
                  </div>
                  <div className="bg-slate-900/60 rounded-xl p-4 mb-4">
                    <p className="text-sm text-slate-300">{quizResult.feedback}</p>
                  </div>
                  {quizResult.missing_points?.length > 0 && (
                    <div>
                      <p className="text-xs font-bold text-amber-400 mb-2">Points to Review</p>
                      <ul className="list-disc pl-4 space-y-1">
                        {quizResult.missing_points.map((p, i) => (
                          <li key={i} className="text-xs text-slate-400">{p}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <button onClick={() => { setQuiz(null); setQuizResult(null); setMcqAnswers({}); setMcqRevealed({}); setShortAnswers({}); }}
                    className="mt-4 px-4 py-2 rounded-xl border border-slate-700 text-slate-400 hover:text-slate-200 text-sm transition-all flex items-center gap-2">
                    <RotateCcw className="w-4 h-4" /> Try Another Quiz
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ── EVALUATE ─────────────────────────────────────────── */}
          {activeTab === "evaluate" && (
            <div className="max-w-3xl mx-auto flex flex-col gap-5">
              <div className="bg-slate-800/60 rounded-2xl border border-slate-700 p-5">
                <h2 className="font-bold text-slate-200 mb-4 flex items-center gap-2">
                  <Target className="w-5 h-5 text-cyan-400" /> Answer Evaluator
                </h2>
                <div className="flex flex-col gap-3">
                  <input type="text" placeholder="Topic (optional, for progress tracking)"
                    className="px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 focus:outline-none focus:border-cyan-500 text-sm"
                    value={evalTopic} onChange={e => setEvalTopic(e.target.value)} />
                  <textarea rows={2} placeholder="Paste the question…"
                    className="px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 focus:outline-none focus:border-cyan-500 text-sm resize-none"
                    value={evalQuestion} onChange={e => setEvalQuestion(e.target.value)} />
                  <textarea rows={5} placeholder="Type your answer here…"
                    className="px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 focus:outline-none focus:border-cyan-500 text-sm resize-none"
                    value={evalAnswer} onChange={e => setEvalAnswer(e.target.value)} />
                  <button onClick={submitEval} disabled={evalLoading || !evalQuestion.trim() || !evalAnswer.trim()}
                    className="py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-900 font-bold flex items-center justify-center gap-2 text-sm transition-all">
                    {evalLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                    Evaluate My Answer
                  </button>
                </div>
              </div>

              {evalResult && (
                <div className="bg-slate-800/60 rounded-2xl border border-slate-700 p-6">
                  <div className="flex items-center justify-between mb-5">
                    <h3 className="text-lg font-bold">Evaluation Result</h3>
                    <GradeBadge grade={evalResult.grade || "Average"} />
                  </div>
                  <div className="flex gap-6 mb-5">
                    <ConfidenceRing pct={evalResult.accuracy_pct || 0} />
                    <div className="flex flex-col gap-1.5 justify-center">
                      <p className="text-2xl font-bold">{evalResult.estimated_marks}</p>
                      <p className="text-slate-400 text-sm">Estimated marks</p>
                      <p className="text-slate-400 text-sm">Score: {evalResult.score}/{evalResult.out_of}</p>
                    </div>
                  </div>
                  <div className="bg-slate-900/60 rounded-xl p-4 mb-4">
                    <p className="text-sm text-slate-300">{evalResult.feedback}</p>
                  </div>
                  {evalResult.missing_points?.length > 0 && (
                    <div>
                      <p className="text-xs font-bold text-amber-400 mb-2">Missing Points</p>
                      <ul className="list-disc pl-4 space-y-1">
                        {evalResult.missing_points.map((p, i) => (
                          <li key={i} className="text-xs text-slate-400">{p}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Evaluate Sources */}
                  {evalResult.sources?.length > 0 && (
                    <div className="mt-5 pt-4 border-t border-slate-700/60">
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">📄 Evaluated against Documents</p>
                      <div className="flex flex-wrap gap-2">
                        {evalResult.sources.map((s, i) => (
                          <span key={i} className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-700/60 border border-slate-600/40 text-slate-400">
                            {s.filename} · p.{s.page_number}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── ASK AI ───────────────────────────────────────────── */}
          {activeTab === "ask" && (
            <div className="max-w-3xl mx-auto flex flex-col gap-5">
              <div className="bg-slate-800/60 rounded-2xl border border-slate-700 p-5">
                <h2 className="font-bold text-slate-200 mb-4 flex items-center gap-2">
                  <MessageSquare className="w-5 h-5 text-cyan-400" /> Ask the AI Tutor
                </h2>
                <div className="flex gap-3">
                  <input type="text"
                    placeholder="e.g. What is the difference between CNN and RNN?"
                    className="flex-1 px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 focus:outline-none focus:border-cyan-500 text-sm"
                    value={askQuery} onChange={e => setAskQuery(e.target.value)}
                    onKeyDown={e => e.key === "Enter" && submitAsk()} />
                  <button onClick={submitAsk} disabled={askLoading || !askQuery.trim()}
                    className="px-4 py-2.5 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-900 font-bold rounded-xl flex items-center gap-2 text-sm transition-all">
                    {askLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                    Ask
                  </button>
                </div>
              </div>
              {askResult && (
                <div className="bg-slate-800/60 rounded-2xl border border-slate-700 p-6">
                  <MarkdownRenderer content={askResult.answer} />
                  {askResult.sources?.length > 0 && (
                    <div className="mt-4 pt-4 border-t border-slate-700">
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">📄 Document Sources</p>
                      <div className="flex flex-wrap gap-2">
                        {askResult.sources.map((s, i) => (
                          <span key={i} className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-700/60 border border-slate-600/40 text-slate-400">
                            {s.filename} · p.{s.page_number}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── RIGHT SIDEBAR ── Recommendations ─────────────────────── */}
      <div className="w-56 flex-shrink-0 border-l border-slate-800 bg-slate-900/60 flex flex-col overflow-y-auto hidden xl:flex">
        <div className="p-4 border-b border-slate-800">
          <h2 className="font-bold text-sm text-slate-300 flex items-center gap-2">
            <Lightbulb className="w-4 h-4 text-amber-400" /> Recommendations
          </h2>
        </div>
        <div className="p-4 flex flex-col gap-3">
          {progress?.recommendations?.length ? (
            progress.recommendations.map((rec, i) => (
              <div key={i} className="text-xs p-3 rounded-xl bg-slate-800/50 border border-slate-700 text-slate-300 leading-relaxed">
                <MarkdownRenderer content={rec} />
              </div>
            ))
          ) : (
            <div className="text-center text-slate-500 text-xs flex flex-col items-center gap-2 mt-6">
              <Brain className="w-8 h-8 opacity-30" />
              <p>Take a quiz to get personalized recommendations.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
