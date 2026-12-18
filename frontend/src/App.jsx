import React, { useState } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import ProtectedRoute from "./components/ProtectedRoute";
import Layout from "./components/Layout";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import Workspaces from "./pages/Workspaces";
import Upload from "./pages/Upload";
import Chat from "./pages/Chat";
import Analytics from "./pages/Analytics";
import StudyDashboard from "./pages/StudyDashboard";
import Flashcards from "./pages/Flashcards";
import MockTest from "./pages/MockTest";
import TutorDashboard from "./pages/TutorDashboard";

import "./App.css";

export default function App() {
  const [activeWorkspaceId, setActiveWorkspaceId] = useState(() => {
    return localStorage.getItem("active_workspace") || null;
  });

  return (
    <Router>
      <Routes>
        {/* Auth Routes */}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        {/* Protected Dashboard Layout Routes */}
        <Route
          path="/*"
          element={
            <ProtectedRoute>
              <Layout
                activeWorkspaceId={activeWorkspaceId}
                setActiveWorkspaceId={setActiveWorkspaceId}
              >
                <Routes>
                  <Route
                    path="/"
                    element={<Dashboard activeWorkspaceId={activeWorkspaceId} />}
                  />
                  <Route
                    path="/workspaces"
                    element={
                      <Workspaces
                        activeWorkspaceId={activeWorkspaceId}
                        setActiveWorkspaceId={setActiveWorkspaceId}
                      />
                    }
                  />
                  <Route
                    path="/upload"
                    element={<Upload activeWorkspaceId={activeWorkspaceId} />}
                  />
                  <Route
                    path="/chat"
                    element={<Chat activeWorkspaceId={activeWorkspaceId} />}
                  />
                  <Route
                    path="/analytics"
                    element={<Analytics activeWorkspaceId={activeWorkspaceId} />}
                  />
                  <Route
                    path="/study"
                    element={<StudyDashboard activeWorkspaceId={activeWorkspaceId} />}
                  />
                  <Route
                    path="/study/flashcards"
                    element={<Flashcards activeWorkspaceId={activeWorkspaceId} />}
                  />
                  <Route
                    path="/study/mock-test"
                    element={<MockTest activeWorkspaceId={activeWorkspaceId} />}
                  />
                  <Route
                    path="/tutor"
                    element={<TutorDashboard activeWorkspaceId={activeWorkspaceId} />}
                  />
                  {/* Fallback route */}
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Layout>
            </ProtectedRoute>
          }
        />
      </Routes>
    </Router>
  );
}
