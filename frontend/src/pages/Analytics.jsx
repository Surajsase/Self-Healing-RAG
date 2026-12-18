import React, { useEffect, useState } from "react";
import { api } from "../services/api";
import {
  FileText,
  Layers,
  HelpCircle,
  AlertTriangle,
  RefreshCw,
  Compass,
  TrendingUp,
  CheckCircle2,
  XCircle,
  Clock,
  BookOpen
} from "lucide-react";

export default function Analytics({ activeWorkspaceId }) {
  const [logs, setLogs] = useState([]);
  const [summary, setSummary] = useState({
    total_documents: 0,
    total_pages_indexed: 0,
    total_chunks: 0,
    questions_asked: 0,
    hallucinations_detected: 0,
    retry_success_rate: 100.0,
    average_confidence_score: 0.0
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (activeWorkspaceId) {
      loadData();
    }
  }, [activeWorkspaceId]);

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const [summaryData, logsData] = await Promise.all([
        api.getAnalyticsSummary(activeWorkspaceId),
        api.getAnalytics(activeWorkspaceId)
      ]);
      setSummary(summaryData);
      setLogs(logsData);
    } catch (e) {
      console.error(e);
      setError("Failed to load analytics dashboard data.");
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="w-12 h-12 rounded-full border-4 border-cyan-500 border-t-transparent animate-spin" />
      </div>
    );
  }

  // Circular gauge parameter calculation
  const gaugeCircumference = 2 * Math.PI * 30; // r = 30
  const groundedPercentage = summary.questions_asked > 0 
    ? Math.round(((summary.questions_asked - summary.hallucinations_detected) / summary.questions_asked) * 100)
    : 100;
  const gaugeOffset = gaugeCircumference - (groundedPercentage / 100) * gaugeCircumference;

  return (
    <div className="flex flex-col gap-8 pb-12">
      {/* Title */}
      <div className="flex justify-between items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">System Performance & Analytics</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Real-time telemetry, agent metrics, self-healing diagnostics, and document statistics.
          </p>
        </div>
        <button
          onClick={loadData}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 font-bold text-xs transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh Data
        </button>
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-lg bg-red-950/30 border border-red-900/30 text-red-400 text-xs font-semibold">
          {error}
        </div>
      )}

      {/* Grid Summaries (7 Metrics) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-4">
        {/* Total Documents */}
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between shadow-sm">
          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">Documents</span>
          <div className="flex justify-between items-baseline mt-2">
            <h3 className="text-xl font-bold">{summary.total_documents}</h3>
            <div className="w-7 h-7 rounded-lg bg-cyan-500/10 text-cyan-500 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* Total Pages Indexed */}
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between shadow-sm">
          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">Pages Indexed</span>
          <div className="flex justify-between items-baseline mt-2">
            <h3 className="text-xl font-bold">{summary.total_pages_indexed}</h3>
            <div className="w-7 h-7 rounded-lg bg-indigo-500/10 text-indigo-500 flex items-center justify-center">
              <BookOpen className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* Total Chunks */}
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between shadow-sm">
          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">Total Chunks</span>
          <div className="flex justify-between items-baseline mt-2">
            <h3 className="text-xl font-bold">{summary.total_chunks}</h3>
            <div className="w-7 h-7 rounded-lg bg-violet-500/10 text-violet-500 flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* Questions Asked */}
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between shadow-sm">
          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">Queries</span>
          <div className="flex justify-between items-baseline mt-2">
            <h3 className="text-xl font-bold">{summary.questions_asked}</h3>
            <div className="w-7 h-7 rounded-lg bg-sky-500/10 text-sky-500 flex items-center justify-center">
              <HelpCircle className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* Hallucinations Detected */}
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between shadow-sm">
          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider font-semibold">Hallucinations</span>
          <div className="flex justify-between items-baseline mt-2">
            <h3 className="text-xl font-bold text-red-500">{summary.hallucinations_detected}</h3>
            <div className="w-7 h-7 rounded-lg bg-red-500/10 text-red-500 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* Retry Success Rate */}
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between shadow-sm">
          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">Heal Success</span>
          <div className="flex justify-between items-baseline mt-2">
            <h3 className="text-xl font-bold text-emerald-500">{summary.retry_success_rate}%</h3>
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
              <RefreshCw className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* Average Confidence Score */}
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between shadow-sm">
          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">Avg Confidence</span>
          <div className="flex justify-between items-baseline mt-2">
            <h3 className="text-xl font-bold text-amber-500">{Math.round(summary.average_confidence_score)}%</h3>
            <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-500 flex items-center justify-center">
              <Compass className="w-4 h-4" />
            </div>
          </div>
        </div>
      </div>

      {/* Visual Analytics Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* SVG Area Chart card */}
        <div className="lg:col-span-2 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col gap-6 shadow-sm">
          <div className="flex justify-between items-center">
            <div className="flex flex-col gap-1">
              <h2 className="text-base font-bold">Critic Evaluation Confidence Trend</h2>
              <p className="text-xs text-slate-400">Scores assigned by validation node over last 10 runs.</p>
            </div>
            {logs.length > 0 && (
              <span className="text-[10px] bg-cyan-500/10 text-cyan-500 px-2 py-0.5 rounded font-bold">
                Target: &gt;85%
              </span>
            )}
          </div>
          
          {logs.length > 0 ? (
            <div className="w-full h-48 bg-slate-50 dark:bg-slate-950/40 rounded-xl relative p-4 flex items-end justify-between border border-slate-100 dark:border-slate-850">
              <svg className="absolute inset-0 w-full h-full p-4 pointer-events-none" viewBox="0 0 500 100" preserveAspectRatio="none">
                {/* Grid Lines */}
                <line x1="0" y1="20" x2="500" y2="20" stroke="#f1f5f9" strokeWidth="0.5" className="dark:stroke-slate-800" />
                <line x1="0" y1="50" x2="500" y2="50" stroke="#f1f5f9" strokeWidth="0.5" className="dark:stroke-slate-800" />
                <line x1="0" y1="80" x2="500" y2="80" stroke="#f1f5f9" strokeWidth="0.5" className="dark:stroke-slate-800" />
                
                {/* Trend Path */}
                <path
                  d={`M ${logs.slice(0, 10).reverse().map((l, index) => {
                    const x = (index / Math.max(1, logs.slice(0, 10).length - 1)) * 500;
                    const y = 100 - l.critic_confidence;
                    return `${x} ${y}`;
                  }).join(" L ")}`}
                  fill="none"
                  stroke="url(#cyanGrad)"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
                <defs>
                  <linearGradient id="cyanGrad" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#22d3ee" />
                    <stop offset="100%" stopColor="#6366f1" />
                  </linearGradient>
                </defs>
              </svg>
              
              {logs.slice(0, 10).reverse().map((l, index) => (
                <div key={l.id} className="flex flex-col items-center gap-1.5 z-10">
                  <span className="text-[9px] font-bold text-slate-500">{l.critic_confidence}%</span>
                  <div 
                    className="w-2.5 rounded-full bg-gradient-to-t from-indigo-500 to-cyan-400 shadow-sm" 
                    style={{ height: `${l.critic_confidence / 2.2}px` }} 
                  />
                  <span className="text-[8px] text-slate-400 uppercase font-semibold">Q{index + 1}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-16 text-slate-400 text-sm">
              No query logs registered yet. Ask questions in the chat to compute historical performance.
            </div>
          )}
        </div>

        {/* Circular Gauge Card */}
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col gap-6 shadow-sm items-center justify-between">
          <div className="w-full text-left">
            <h2 className="text-base font-bold">Information Grounding Ratio</h2>
            <p className="text-xs text-slate-400">Queries supported by documents without hallucinations.</p>
          </div>

          <div className="relative flex items-center justify-center my-2">
            <svg className="w-32 h-32" viewBox="0 0 80 80">
              <circle
                cx="40"
                cy="40"
                r="30"
                fill="none"
                stroke="#e2e8f0"
                className="dark:stroke-slate-800"
                strokeWidth="7"
              />
              <circle
                cx="40"
                cy="40"
                r="30"
                fill="none"
                stroke="url(#gaugeGrad)"
                strokeWidth="7"
                strokeDasharray={gaugeCircumference}
                strokeDashoffset={gaugeOffset}
                strokeLinecap="round"
                className="transition-all duration-1000 ease-out"
                transform="rotate(-90 40 40)"
              />
              <defs>
                <linearGradient id="gaugeGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#06b6d4" />
                  <stop offset="100%" stopColor="#10b981" />
                </linearGradient>
              </defs>
            </svg>
            <div className="absolute flex flex-col items-center justify-center">
              <span className="text-2xl font-bold tracking-tight">{groundedPercentage}%</span>
              <span className="text-[9px] uppercase tracking-wider text-slate-400 font-bold">Grounded</span>
            </div>
          </div>

          <div className="w-full flex justify-around text-xs border-t border-slate-100 dark:border-slate-850 pt-4">
            <div className="flex flex-col items-center gap-1">
              <span className="text-slate-400 font-semibold text-[10px] uppercase">Grounded Runs</span>
              <span className="font-bold text-emerald-500">{summary.questions_asked - summary.hallucinations_detected}</span>
            </div>
            <div className="w-px h-6 bg-slate-100 dark:bg-slate-850" />
            <div className="flex flex-col items-center gap-1">
              <span className="text-slate-400 font-semibold text-[10px] uppercase">Hallucinated Runs</span>
              <span className="font-bold text-red-500">{summary.hallucinations_detected}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Knowledge Gaps Card */}
      <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col gap-4 shadow-sm">
        <h2 className="text-base font-bold flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-red-500" /> Detected Knowledge Gaps
        </h2>
        <p className="text-xs text-slate-400">
          The following user questions failed grounding evaluation. This indicates that your uploaded files do not contain the facts needed to answer them.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-1">
          {(summary.knowledge_gaps || []).map((gap, gIdx) => (
            <div key={gIdx} className="p-4 rounded-xl border border-red-200/20 bg-red-500/5 flex flex-col gap-2">
              <span className="text-[10px] font-bold text-red-400 uppercase tracking-wider">Failed Query #{gIdx + 1}</span>
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 italic">
                "{gap}"
              </p>
            </div>
          ))}
          {(!summary.knowledge_gaps || summary.knowledge_gaps.length === 0) && (
            <div className="col-span-full py-8 text-center text-slate-400 text-xs">
              No knowledge gaps detected in this workspace! All queries are successfully grounded.
            </div>
          )}
        </div>
      </div>

      {/* Execution logs table */}
      <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col gap-4 shadow-sm">
        <div className="flex justify-between items-center">
          <h2 className="text-base font-bold">Agent Execution Trace Log</h2>
          <span className="text-xs text-slate-400">Total records: {logs.length}</span>
        </div>
        
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-bold uppercase tracking-wider">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">User Question</th>
                <th className="py-3 px-4">Critic Status</th>
                <th className="py-3 px-4 text-center">Retries</th>
                <th className="py-3 px-4 text-center">Confidence</th>
                <th className="py-3 px-4">Critic Reasons / Hallucination Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-850">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-850/20 transition-colors">
                  <td className="py-3 px-4 text-slate-400 whitespace-nowrap">
                    {new Date(log.created_at).toLocaleString()}
                  </td>
                  <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200 max-w-[200px] truncate" title={log.question}>
                    {log.question}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    {log.critic_grounded ? (
                      <span className="inline-flex items-center gap-1 text-emerald-500 font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Grounded
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-red-500 font-bold">
                        <XCircle className="w-3.5 h-3.5" /> Hallucination
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-center font-bold">
                    {log.total_retries}
                  </td>
                  <td className="py-3 px-4 text-center font-bold text-amber-500">
                    {log.critic_confidence}%
                  </td>
                  <td className="py-3 px-4 text-slate-500 dark:text-slate-450 max-w-[320px] truncate" title={log.critic_reason}>
                    {log.critic_reason || "Grounded execution complete."}
                  </td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr>
                  <td colSpan="6" className="py-12 text-center text-slate-400">
                    No run logs registered in database.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
