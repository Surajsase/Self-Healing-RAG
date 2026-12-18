import React, { useEffect, useState } from "react";
import { api } from "../services/api";
import { Folder, Plus, Trash2, Calendar, FileText, AlertTriangle } from "lucide-react";

export default function Workspaces({ activeWorkspaceId, setActiveWorkspaceId }) {
  const [workspaces, setWorkspaces] = useState([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    loadWorkspaces();
  }, []);

  const loadWorkspaces = async () => {
    setLoading(true);
    try {
      const data = await api.listWorkspaces();
      setWorkspaces(data);
    } catch (e) {
      setError("Failed to fetch workspaces.");
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      const newWs = await api.createWorkspace(name, description);
      setWorkspaces([newWs, ...workspaces]);
      setName("");
      setDescription("");
      if (!activeWorkspaceId) {
        setActiveWorkspaceId(newWs.id);
        localStorage.setItem("active_workspace", newWs.id);
      }
      window.dispatchEvent(new Event('workspacesUpdated'));
    } catch (e) {
      setError("Failed to create workspace.");
    }
  };

  const handleDelete = async (id, e) => {
    e.stopPropagation();
    if (!window.confirm("Are you sure you want to delete this workspace and all associated documents? This action is permanent.")) return;
    try {
      await api.deleteWorkspace(id);
      setWorkspaces(workspaces.filter(ws => ws.id !== id));
      if (activeWorkspaceId === id) {
        setActiveWorkspaceId(null);
        localStorage.removeItem("active_workspace");
      }
      window.dispatchEvent(new Event('workspacesUpdated'));
    } catch (e) {
      alert("Failed to delete workspace.");
    }
  };

  const handleSelectWorkspace = (id) => {
    setActiveWorkspaceId(id);
    localStorage.setItem("active_workspace", id);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="w-12 h-12 rounded-full border-4 border-cyan-500 border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
      {/* List Workspaces */}
      <div className="lg:col-span-2 flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Workspaces</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Create separate environments to segment document chunks and vector storage indexing.
          </p>
        </div>

        {error && (
          <div className="px-4 py-2.5 rounded-lg bg-red-950/30 border border-red-900/30 text-red-400 text-xs font-semibold">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {workspaces.map((ws) => {
            const isSelected = activeWorkspaceId === ws.id;
            return (
              <div
                key={ws.id}
                onClick={() => handleSelectWorkspace(ws.id)}
                className={`p-5 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between gap-4 h-44 hover:shadow-md ${
                  isSelected
                    ? "bg-slate-900 dark:bg-white text-white dark:text-slate-950 border-transparent shadow-lg"
                    : "bg-white dark:bg-slate-900 text-slate-950 dark:text-white border-slate-200 dark:border-slate-800"
                }`}
              >
                <div className="flex flex-col gap-1.5 min-w-0">
                  <div className="flex justify-between items-start gap-4">
                    <Folder className={`w-5 h-5 flex-shrink-0 ${isSelected ? "text-cyan-400 dark:text-indigo-600" : "text-cyan-500"}`} />
                    <button
                      onClick={(e) => handleDelete(ws.id, e)}
                      className={`p-1.5 rounded-lg transition-colors flex-shrink-0 ${
                        isSelected
                          ? "hover:bg-slate-800 dark:hover:bg-slate-100 text-slate-400 hover:text-red-400 dark:text-slate-650"
                          : "hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-red-500"
                      }`}
                      title="Delete Workspace"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <h3 className="font-bold text-base truncate leading-tight mt-1">{ws.name}</h3>
                  <p className={`text-xs truncate-2-lines leading-relaxed ${isSelected ? "text-slate-400 dark:text-slate-500" : "text-slate-500 dark:text-slate-400"}`}>
                    {ws.description || "No description provided."}
                  </p>
                </div>
                <div className={`flex items-center gap-3 text-[10px] uppercase font-semibold tracking-wider ${isSelected ? "text-slate-400 dark:text-slate-500" : "text-slate-400"}`}>
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3 h-3" /> {new Date(ws.created_at).toLocaleDateString()}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Create form Panel */}
      <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col gap-6 shadow-sm h-fit">
        <div className="flex flex-col gap-1.5">
          <h2 className="text-lg font-bold flex items-center gap-2">
            Create Workspace <Plus className="w-5 h-5 text-cyan-500" />
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Initialize a new isolated vector collection partition.
          </p>
        </div>

        <form onSubmit={handleCreate} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Workspace Name</label>
            <input
              type="text"
              required
              placeholder="e.g. Legal Audits"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-cyan-500 text-sm"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Description</label>
            <textarea
              placeholder="Provide a brief context or project overview..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-cyan-500 text-sm h-24 resize-none"
            />
          </div>

          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm shadow-lg shadow-cyan-500/10 flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            Create Workspace
          </button>
        </form>
      </div>
    </div>
  );
}
