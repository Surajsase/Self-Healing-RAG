import React, { useEffect, useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { api } from "../services/api";
import ThemeToggle from "./ThemeToggle";
import {
  FolderOpen,
  MessageSquare,
  Upload,
  BarChart3,
  LogOut,
  Folder,
  Layers,
  Menu,
  X,
  User,
  BookOpen,
  Brain
} from "lucide-react";

export default function Layout({ children, activeWorkspaceId, setActiveWorkspaceId }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [workspaces, setWorkspaces] = useState([]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const email = localStorage.getItem("email") || "user@example.com";

  useEffect(() => {
    loadWorkspaces();
    window.addEventListener('workspacesUpdated', loadWorkspaces);
    return () => window.removeEventListener('workspacesUpdated', loadWorkspaces);
  }, []);

  const loadWorkspaces = async () => {
    try {
      const data = await api.listWorkspaces();
      setWorkspaces(data);
      if (data.length > 0 && !activeWorkspaceId) {
        // Retrieve last saved workspace or pick first one
        const lastWs = localStorage.getItem("active_workspace");
        const found = data.find(w => w.id === lastWs);
        const selected = found ? found.id : data[0].id;
        setActiveWorkspaceId(selected);
        localStorage.setItem("active_workspace", selected);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleWorkspaceChange = (e) => {
    const wsId = e.target.value;
    setActiveWorkspaceId(wsId);
    localStorage.setItem("active_workspace", wsId);
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("email");
    localStorage.removeItem("active_workspace");
    navigate("/login");
  };

  const menuItems = [
    { name: "Dashboard", path: "/", icon: Layers },
    { name: "Workspaces", path: "/workspaces", icon: FolderOpen },
    { name: "Upload Documents", path: "/upload", icon: Upload },
    { name: "Chat Sandbox", path: "/chat", icon: MessageSquare },
    { name: "RAG Analytics", path: "/analytics", icon: BarChart3 },
    { name: "Study Assistant", path: "/study", icon: BookOpen },
    { name: "AI Tutor", path: "/tutor", icon: Brain }
  ];

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 dark:bg-slate-950 font-sans">
      {/* Mobile menu toggle */}
      <div className="absolute top-4 left-4 z-40 md:hidden">
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="p-2 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
        >
          {sidebarOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {/* Sidebar Layout */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 w-72 bg-slate-900 border-r border-slate-800 text-slate-200 flex flex-col justify-between transform transition-transform duration-300 ease-in-out md:translate-x-0 md:static md:inset-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="p-5 flex flex-col gap-6 overflow-y-auto">
          {/* Header Branding */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-400 to-indigo-600 flex items-center justify-center font-bold text-white shadow-lg shadow-cyan-500/25">
              R
            </div>
            <div>
              <h1 className="font-bold text-lg leading-tight tracking-wide bg-gradient-to-r from-cyan-400 to-indigo-400 bg-clip-text text-transparent">
                Self-Healing RAG
              </h1>
              <span className="text-xs text-slate-500 font-medium tracking-widest uppercase">
                Platform v1.0
              </span>
            </div>
          </div>

          {/* Workspace Selection */}
          <div className="flex flex-col gap-2">
            <label className="text-xs text-slate-400 font-semibold uppercase tracking-wider flex items-center gap-1.5">
              <Folder className="w-3.5 h-3.5" /> Active Workspace
            </label>
            <select
              value={activeWorkspaceId || ""}
              onChange={handleWorkspaceChange}
              className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-transparent text-sm cursor-pointer"
            >
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name}
                </option>
              ))}
              {workspaces.length === 0 && (
                <option disabled>No workspaces available</option>
              )}
            </select>
          </div>

          {/* Navigation Links */}
          <nav className="flex flex-col gap-1.5 mt-2">
            {menuItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.name}
                  to={item.path}
                  onClick={() => setSidebarOpen(false)}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                    isActive
                      ? "bg-slate-800 text-white shadow-sm ring-1 ring-slate-700/50"
                      : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.name}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Footer User Info */}
        <div className="p-4 border-t border-slate-800 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center">
                <User className="w-4 h-4 text-slate-300" />
              </div>
              <div className="truncate max-w-[130px]">
                <p className="text-xs font-semibold text-slate-200 truncate">
                  Logged In
                </p>
                <p className="text-[10px] text-slate-400 truncate" title={email}>
                  {email}
                </p>
              </div>
            </div>
            <ThemeToggle />
          </div>

          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-red-950/30 text-red-400 hover:bg-red-900/30 hover:text-red-300 border border-red-900/30 text-xs font-semibold transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col overflow-hidden">
        <div className="flex-1 overflow-y-auto p-6 md:p-8 relative">
          {children}
        </div>
      </main>
    </div>
  );
}
