import React, { useState } from "react";
import { Layers, ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../services/api";

export default function Flashcards({ activeWorkspaceId }) {
  const [topic, setTopic] = useState("");
  const [flashcards, setFlashcards] = useState([]);
  const [loading, setLoading] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const handleGenerate = async () => {
    if (!topic) return;
    setLoading(true);
    setFlashcards([]);
    setCurrentIndex(0);
    setFlipped(false);
    try {
      const data = await api.generateFlashcards(activeWorkspaceId, topic);
      setFlashcards(data);
    } catch (e) {
      alert("Failed to generate flashcards: " + e.message);
    }
    setLoading(false);
  };

  const nextCard = () => {
    setFlipped(false);
    setTimeout(() => {
      setCurrentIndex((i) => (i + 1) % flashcards.length);
    }, 150);
  };

  const prevCard = () => {
    setFlipped(false);
    setTimeout(() => {
      setCurrentIndex((i) => (i - 1 + flashcards.length) % flashcards.length);
    }, 150);
  };

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden bg-slate-900 text-slate-100 p-8">
      <div className="flex items-center gap-4 mb-8">
        <Link to="/study" className="p-2 hover:bg-slate-800 rounded-full transition-colors">
          <ArrowLeft className="w-6 h-6 text-slate-400" />
        </Link>
        <h1 className="text-3xl font-bold flex items-center gap-3">
          <Layers className="w-8 h-8 text-cyan-400" />
          AI Flashcards
        </h1>
      </div>

      <div className="flex gap-4 mb-8 max-w-2xl mx-auto w-full">
        <input 
          type="text" 
          placeholder="Topic (e.g. 'Operating System Paging')" 
          className="flex-1 bg-slate-800 border border-slate-700 rounded px-4 py-3 focus:outline-none focus:border-cyan-500"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
        />
        <button 
          onClick={handleGenerate} 
          disabled={loading || !topic}
          className="px-6 py-3 bg-cyan-600 hover:bg-cyan-500 rounded font-medium disabled:opacity-50"
        >
          {loading ? "Generating..." : "Generate Cards"}
        </button>
      </div>

      {flashcards.length > 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center">
          <div 
            className="w-full max-w-2xl h-80 bg-slate-800 border border-slate-700 rounded-2xl p-8 flex items-center justify-center text-center cursor-pointer hover:border-cyan-500 transition-all shadow-xl"
            onClick={() => setFlipped(!flipped)}
            style={{ perspective: "1000px" }}
          >
            <div 
              className="w-full h-full relative transition-transform duration-500 flex items-center justify-center"
            >
              {!flipped ? (
                <div>
                  <div className="text-cyan-400 text-sm font-bold uppercase tracking-widest mb-4">Question {currentIndex + 1} of {flashcards.length}</div>
                  <h2 className="text-2xl font-medium">{flashcards[currentIndex].question}</h2>
                  <div className="absolute bottom-0 w-full text-slate-500 text-sm">Click to flip</div>
                </div>
              ) : (
                <div className="w-full h-full flex flex-col justify-center items-center">
                  <div className="text-emerald-400 text-sm font-bold uppercase tracking-widest mb-4">Answer</div>
                  <p className="text-xl text-slate-300">{flashcards[currentIndex].answer}</p>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-6 mt-8">
            <button onClick={prevCard} className="p-3 bg-slate-800 hover:bg-slate-700 rounded-full text-slate-300">Previous</button>
            <div className="text-slate-400 font-medium">Card {currentIndex + 1} / {flashcards.length}</div>
            <button onClick={nextCard} className="p-3 bg-slate-800 hover:bg-slate-700 rounded-full text-slate-300">Next</button>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col justify-center items-center text-slate-500">
          <Layers className="w-16 h-16 mb-4 opacity-50" />
          <p>Generate flashcards from your uploaded materials to test your memory.</p>
        </div>
      )}
    </div>
  );
}
