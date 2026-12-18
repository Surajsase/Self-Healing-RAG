import React, { useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, HelpCircle, FileText, CheckSquare, Layers } from "lucide-react";
import { api } from "../services/api";

import MarkdownRenderer from "../components/MarkdownRenderer";

export default function StudyDashboard({ activeWorkspaceId }) {
  const [topic, setTopic] = useState("");
  const [conceptData, setConceptData] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleLearn = async () => {
    if (!topic) return;
    setLoading(true);
    try {
      const data = await api.generateConcept(activeWorkspaceId, topic);
      setConceptData(data);
    } catch (e) {
      alert("Failed to learn concept: " + e.message);
    }
    setLoading(false);
  };

  const handleDeepResearch = async () => {
    if (!topic) return;
    setLoading(true);
    try {
      const data = await api.generateResearch(activeWorkspaceId, topic);
      setConceptData(data);
    } catch (e) {
      alert("Failed to research concept: " + e.message);
    }
    setLoading(false);
  };

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden bg-slate-900 text-slate-100 p-8">
      <h1 className="text-3xl font-bold mb-6 flex items-center gap-3">
        <BookOpen className="w-8 h-8 text-cyan-400" />
        AI Study Assistant
      </h1>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <div className="bg-slate-800 p-6 rounded-xl border border-slate-700 hover:border-cyan-500 transition-colors">
          <Layers className="w-8 h-8 text-cyan-400 mb-4" />
          <h2 className="text-xl font-bold mb-2">Flashcards</h2>
          <p className="text-slate-400 mb-4">Generate and practice flashcards for quick revision.</p>
          <Link to="/study/flashcards" className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 rounded font-medium transition-colors">Go to Flashcards</Link>
        </div>

        <div className="bg-slate-800 p-6 rounded-xl border border-slate-700 hover:border-emerald-500 transition-colors">
          <CheckSquare className="w-8 h-8 text-emerald-400 mb-4" />
          <h2 className="text-xl font-bold mb-2">Mock Tests</h2>
          <p className="text-slate-400 mb-4">Take AI-generated mock tests and get evaluated.</p>
          <Link to="/study/mock-test" className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 rounded font-medium transition-colors">Take a Test</Link>
        </div>

        <div className="bg-slate-800 p-6 rounded-xl border border-slate-700 hover:border-indigo-500 transition-colors">
          <FileText className="w-8 h-8 text-indigo-400 mb-4" />
          <h2 className="text-xl font-bold mb-2">Study Analytics</h2>
          <p className="text-slate-400 mb-4">Track your progress, weak spots, and revision history.</p>
          <button disabled className="px-4 py-2 bg-indigo-600 opacity-50 rounded font-medium transition-colors cursor-not-allowed">Coming Soon</button>
        </div>
      </div>

      <div className="bg-slate-800 p-6 rounded-xl border border-slate-700 flex-1 flex flex-col min-h-0">
        <h2 className="text-2xl font-bold mb-4">Dynamic Assistant Mode</h2>
        <div className="flex gap-4 mb-6">
          <input 
            type="text" 
            placeholder="Ask anything (e.g. 'Explain GANs for an exam', 'Compare TCP vs UDP')" 
            className="flex-1 bg-slate-900 border border-slate-700 rounded px-4 py-3 focus:outline-none focus:border-cyan-500"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
          />
          <button 
            onClick={handleLearn} 
            disabled={loading || !topic}
            className="px-6 py-3 bg-cyan-600 hover:bg-cyan-500 rounded font-medium flex items-center gap-2 disabled:opacity-50"
          >
            <HelpCircle className="w-5 h-5" /> Ask Quick Question
          </button>
          <button 
            onClick={handleDeepResearch} 
            disabled={loading || !topic}
            className="px-6 py-3 bg-slate-700 hover:bg-slate-600 rounded font-medium disabled:opacity-50"
          >
            Deep Research
          </button>
        </div>

        {loading ? (
          <div className="flex-1 flex justify-center items-center">
            <div className="w-10 h-10 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin"></div>
          </div>
        ) : conceptData ? (
          <div className="flex-1 overflow-y-auto bg-slate-900 p-6 rounded border border-slate-700">
            <MarkdownRenderer content={conceptData.report} />
            
            <div className="mt-8 pt-4 border-t border-slate-700">
              <h3 className="text-lg font-bold text-slate-300">Sources</h3>
              <ul className="list-disc pl-5">
                {conceptData.sources.map((s, i) => (
                  <li key={i} className="text-slate-400 text-sm">
                    {s.filename} (Page {s.page_number})
                  </li>
                ))}
              </ul>
              <div className="mt-2 text-cyan-400 font-bold">
                Grounding Confidence: {conceptData.confidence}%
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex justify-center items-center text-slate-500 flex-col">
            <BookOpen className="w-16 h-16 mb-4 opacity-50" />
            <p>Enter a topic above to generate study materials, summaries, or deep research based on your uploaded documents.</p>
          </div>
        )}
      </div>
    </div>
  );
}
