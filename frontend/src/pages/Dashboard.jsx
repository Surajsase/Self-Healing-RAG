import React, { useEffect, useState } from "react";
import { api } from "../services/api";
import { Link } from "react-router-dom";
import {
  FileText,
  Activity,
  MessageSquare,
  Sparkles,
  ArrowRight,
  TrendingUp,
  Database,
  X
} from "lucide-react";
import ChapterExplorer from '../components/ChapterExplorer';

export default function Dashboard({ activeWorkspaceId }) {
  const [documents, setDocuments] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [analytics, setAnalytics] = useState([]);
  const [viewingChaptersForDoc, setViewingChaptersForDoc] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (activeWorkspaceId) {
      loadDashboardData();
    }
  }, [activeWorkspaceId]);

  const loadDashboardData = async () => {
    setLoading(true);
    try {
      const [docsData, sessionsData, analyticsData] = await Promise.all([
        api.listDocuments(activeWorkspaceId),
        api.listSessions(activeWorkspaceId),
        api.getAnalytics(activeWorkspaceId).catch(() => [])
      ]);
      setDocuments(docsData);
      setSessions(sessionsData.slice(0, 5)); // show recent 5
      setAnalytics(analyticsData);
    } catch (e) {
      console.error("Failed to load dashboard statistics:", e);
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

  // Aggregate stats
  const totalPages = documents.reduce((acc, d) => acc + (d.pages || 0), 0);
  const successRuns = analytics.filter(a => a.critic_grounded).length;
  const successRate = analytics.length > 0 ? Math.round((successRuns / analytics.length) * 100) : 100;
  
  return (
    <div className="flex flex-col gap-8">
      {/* Welcome Banner */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 border border-slate-800 text-white flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shadow-xl">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            Hello, Explorer <Sparkles className="w-5 h-5 text-cyan-400" />
          </h1>
          <p className="text-slate-400 text-sm">
            Monitor and interrogate your documents using self-healing agent pipelines.
          </p>
        </div>
        <Link
          to="/chat"
          className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm transition-colors shadow-lg shadow-cyan-500/25"
        >
          New Chat <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-4 shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-cyan-500/10 text-cyan-500 dark:text-cyan-400 flex items-center justify-center">
            <FileText className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider">Documents</p>
            <h3 className="text-2xl font-bold">{documents.length}</h3>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-4 shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-indigo-500/10 text-indigo-500 dark:text-indigo-400 flex items-center justify-center">
            <Database className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider">Total Pages</p>
            <h3 className="text-2xl font-bold">{totalPages}</h3>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-4 shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-violet-500/10 text-violet-500 dark:text-violet-400 flex items-center justify-center">
            <MessageSquare className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider">Conversations</p>
            <h3 className="text-2xl font-bold">{sessions.length}</h3>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-4 shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 text-emerald-500 dark:text-emerald-400 flex items-center justify-center">
            <Activity className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider">Critic Verdict</p>
            <h3 className="text-2xl font-bold">{successRate}% <span className="text-xs text-emerald-500 font-medium">ok</span></h3>
          </div>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Document Overview list */}
        <div className="lg:col-span-2 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col gap-4 shadow-sm">
          <h2 className="text-lg font-bold">Document Inventory</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400 font-medium">
                  <th className="pb-3">Filename</th>
                  <th className="pb-3">Pages</th>
                  <th className="pb-3">Size</th>
                  <th className="pb-3 text-right">Status</th>
                  <th className="pb-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {documents.map((doc) => (
                  <tr key={doc.id} className="border-b border-slate-50 dark:border-slate-850 hover:bg-slate-50/50 dark:hover:bg-slate-800/10 transition-colors">
                    <td className="py-3 font-medium truncate max-w-[200px]" title={doc.filename}>{doc.filename}</td>
                    <td className="py-3 text-slate-500">{doc.pages || "-"}</td>
                    <td className="py-3 text-slate-500">{(doc.file_size / 1024).toFixed(1)} KB</td>
                    <td className="py-3 text-right">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                        doc.status === "indexed" || doc.status === "completed"
                          ? "bg-emerald-500/10 text-emerald-500"
                          : doc.status === "failed"
                          ? "bg-red-500/10 text-red-500"
                          : "bg-amber-500/10 text-amber-500 animate-pulse"
                      }`}>
                        {doc.status}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      {(doc.status === "indexed" || doc.status === "completed") && (
                        <button
                          onClick={() => setViewingChaptersForDoc(doc.id)}
                          className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold rounded-lg transition-colors"
                        >
                          View Chapters
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {documents.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400 text-sm">
                      No documents uploaded yet. Go to <Link to="/upload" className="text-cyan-500 hover:underline">Upload page</Link> to import files.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Chat History Panel */}
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col gap-4 shadow-sm justify-between">
          <div className="flex flex-col gap-4">
            <h2 className="text-lg font-bold">Recent Conversations</h2>
            <div className="flex flex-col gap-3">
              {sessions.map((sess) => (
                <Link
                  key={sess.id}
                  to="/chat"
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/30 border border-slate-100 dark:border-slate-850 flex items-center justify-between hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <MessageSquare className="w-4 h-4 text-cyan-500 flex-shrink-0" />
                    <span className="text-sm font-semibold truncate">{sess.title}</span>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400" />
                </Link>
              ))}
              {sessions.length === 0 && (
                <p className="text-center text-slate-400 py-8 text-sm">
                  No recent chat sessions.
                </p>
              )}
            </div>
          </div>
          <Link
            to="/chat"
            className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 mt-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition-colors"
          >
            Launch Chat Sandbox <TrendingUp className="w-3.5 h-3.5 text-cyan-500" />
          </Link>
        </div>
      </div>

      {/* Chapter Explorer Modal */}
      {viewingChaptersForDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-6xl shadow-2xl overflow-hidden flex flex-col h-[90vh]">
            <div className="flex justify-between items-center p-4 border-b border-slate-800">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <FileText className="w-5 h-5 text-cyan-400" />
                Chapter Summaries & Revision Notes
              </h2>
              <button 
                onClick={() => setViewingChaptersForDoc(null)}
                className="p-2 hover:bg-slate-800 rounded-full text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">
              <ChapterExplorer documentId={viewingChaptersForDoc} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
