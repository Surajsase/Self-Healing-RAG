import React, { useState } from "react";
import { CheckSquare, ArrowLeft, Send } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../services/api";

export default function MockTest({ activeWorkspaceId }) {
  const [topic, setTopic] = useState("");
  const [testData, setTestData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [answers, setAnswers] = useState({});
  const [evaluations, setEvaluations] = useState({});
  const [evaluatingIndex, setEvaluatingIndex] = useState(null);

  const handleGenerate = async () => {
    if (!topic) return;
    setLoading(true);
    setTestData(null);
    setAnswers({});
    setEvaluations({});
    try {
      const data = await api.generateMockTest(activeWorkspaceId, topic);
      setTestData(data);
    } catch (e) {
      alert("Failed to generate test: " + e.message);
    }
    setLoading(false);
  };

  const handleEvaluate = async (question, index) => {
    const answer = answers[index];
    if (!answer) return;
    setEvaluatingIndex(index);
    try {
      const result = await api.evaluateAnswer(activeWorkspaceId, question, answer);
      setEvaluations(prev => ({ ...prev, [index]: result }));
    } catch (e) {
      alert("Evaluation failed: " + e.message);
    }
    setEvaluatingIndex(null);
  };

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden bg-slate-900 text-slate-100 p-8">
      <div className="flex items-center gap-4 mb-8">
        <Link to="/study" className="p-2 hover:bg-slate-800 rounded-full transition-colors">
          <ArrowLeft className="w-6 h-6 text-slate-400" />
        </Link>
        <h1 className="text-3xl font-bold flex items-center gap-3">
          <CheckSquare className="w-8 h-8 text-emerald-400" />
          AI Mock Test & Evaluation
        </h1>
      </div>

      <div className="flex gap-4 mb-8 max-w-3xl">
        <input 
          type="text" 
          placeholder="Topic (e.g. 'Computer Networks Unit 1')" 
          className="flex-1 bg-slate-800 border border-slate-700 rounded px-4 py-3 focus:outline-none focus:border-emerald-500"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
        />
        <button 
          onClick={handleGenerate} 
          disabled={loading || !topic}
          className="px-6 py-3 bg-emerald-600 hover:bg-emerald-500 rounded font-medium disabled:opacity-50"
        >
          {loading ? "Generating..." : "Generate Test"}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {testData ? (
          <div className="max-w-3xl space-y-8 pb-12">
            <h2 className="text-2xl font-bold text-slate-200">Mock Test: {testData.topic}</h2>
            {testData.questions.map((q, i) => (
              <div key={i} className="bg-slate-800 p-6 rounded-xl border border-slate-700">
                <div className="font-medium text-lg mb-4 text-emerald-400">Q{i + 1}. {q}</div>
                
                {!evaluations[i] ? (
                  <div className="space-y-4">
                    <textarea 
                      placeholder="Type your answer here..."
                      className="w-full h-32 bg-slate-900 border border-slate-700 rounded p-4 focus:outline-none focus:border-emerald-500 resize-none text-slate-200"
                      value={answers[i] || ""}
                      onChange={(e) => setAnswers({ ...answers, [i]: e.target.value })}
                    />
                    <button 
                      onClick={() => handleEvaluate(q, i)}
                      disabled={evaluatingIndex === i || !answers[i]}
                      className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 rounded font-medium disabled:opacity-50"
                    >
                      {evaluatingIndex === i ? "Evaluating..." : <><Send className="w-4 h-4" /> Submit for Evaluation</>}
                    </button>
                  </div>
                ) : (
                  <div className="bg-slate-900 rounded p-4 border border-emerald-900/50">
                    <div className="mb-4">
                      <span className="text-slate-500 text-sm font-bold uppercase">Your Answer:</span>
                      <p className="text-slate-300 mt-1">{answers[i]}</p>
                    </div>
                    <div className="border-t border-slate-700 pt-4">
                      <div className="flex items-center gap-3 mb-2">
                        <span className="text-emerald-400 font-bold text-xl">{evaluations[i].evaluation.score}/10</span>
                        <span className="text-slate-400">AI Tutor Feedback</span>
                      </div>
                      <p className="text-slate-300 mb-3">{evaluations[i].evaluation.feedback}</p>
                      
                      {evaluations[i].evaluation.missing && evaluations[i].evaluation.missing.length > 0 && (
                        <div>
                          <span className="text-rose-400 text-sm font-bold">Missing Points:</span>
                          <ul className="list-disc pl-5 mt-1 text-slate-400 text-sm">
                            {evaluations[i].evaluation.missing.map((m, idx) => <li key={idx}>{m}</li>)}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="flex-1 h-full flex justify-center items-center text-slate-500 flex-col pb-32">
            <CheckSquare className="w-16 h-16 mb-4 opacity-50" />
            <p>Generate a mock test based on your documents to test your knowledge.</p>
          </div>
        )}
      </div>
    </div>
  );
}
