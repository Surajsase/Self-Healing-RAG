import { useState, useEffect, useCallback } from 'react';
import { BookOpen, ChevronRight, FileText, Star, BrainCircuit, RefreshCcw } from 'lucide-react';
import { api } from '../services/api';
import MarkdownRenderer from './MarkdownRenderer';

export default function ChapterExplorer({ documentId }) {
  const [chapters, setChapters] = useState([]);
  const [selectedChapterId, setSelectedChapterId] = useState(null);
  const [chapterDetails, setChapterDetails] = useState(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [error, setError] = useState(null);

  const handleSelectChapter = useCallback(async (id) => {
    setSelectedChapterId(id);
    setLoadingDetails(true);
    try {
      const details = await api.getChapterSummary(id);
      
      if (typeof details.key_points === 'string') {
        try {
          details.key_points = JSON.parse(details.key_points);
        } catch {
          details.key_points = {};
        }
      }
      
      setChapterDetails(details);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingDetails(false);
    }
  }, []);

  const loadChapters = useCallback(async () => {
    setLoadingList(true);
    setError(null);
    try {
      const data = await api.getChapters(documentId);
      setChapters(data);
      if (data.length > 0) {
        handleSelectChapter(data[0].id);
      }
    } catch {
      setError("Failed to load chapters. Make sure the document is fully processed.");
    } finally {
      setLoadingList(false);
    }
  }, [documentId, handleSelectChapter]);

  useEffect(() => {
    if (documentId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      loadChapters();
    }
  }, [documentId, loadChapters]);

  if (loadingList) {
    return (
      <div className="flex items-center justify-center p-12 text-slate-400">
        <RefreshCcw className="w-5 h-5 animate-spin mr-2" /> Loading chapters...
      </div>
    );
  }

  if (error || chapters.length === 0) {
    return (
      <div className="p-8 text-center bg-slate-800/50 rounded-2xl border border-slate-700 m-4">
        <BookOpen className="w-8 h-8 text-slate-500 mx-auto mb-3" />
        <h3 className="text-lg font-bold text-slate-300 mb-1">No Chapters Found</h3>
        <p className="text-sm text-slate-400 mb-4">
          {error || "This document doesn't have any generated chapter summaries yet. They might still be processing."}
        </p>
        <button onClick={loadChapters} className="px-4 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg text-sm transition-colors">
          Refresh
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-12rem)] border border-slate-700 rounded-2xl overflow-hidden bg-slate-900/50 m-4">
      {/* Sidebar: Chapter List */}
      <div className="w-1/3 border-r border-slate-700 flex flex-col bg-slate-800/30">
        <div className="p-4 border-b border-slate-700 bg-slate-800/50">
          <h2 className="font-bold flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-cyan-400" />
            Chapters ({chapters.length})
          </h2>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {chapters.map(chap => (
            <button
              key={chap.id}
              onClick={() => handleSelectChapter(chap.id)}
              className={`w-full text-left px-3 py-3 rounded-xl flex items-center justify-between transition-all ${
                selectedChapterId === chap.id 
                  ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30' 
                  : 'text-slate-300 hover:bg-slate-800 border border-transparent'
              }`}
            >
              <span className="text-sm font-semibold truncate pr-2">{chap.chapter_name}</span>
              <ChevronRight className={`w-4 h-4 flex-shrink-0 ${selectedChapterId === chap.id ? 'opacity-100' : 'opacity-0'}`} />
            </button>
          ))}
        </div>
      </div>

      {/* Main Content: Chapter Details */}
      <div className="w-2/3 flex flex-col bg-slate-900">
        {loadingDetails ? (
          <div className="flex-1 flex items-center justify-center">
            <RefreshCcw className="w-6 h-6 animate-spin text-cyan-500" />
          </div>
        ) : chapterDetails ? (
          <div className="flex-1 overflow-y-auto p-6 space-y-8">
            
            <div className="border-b border-slate-700 pb-4">
              <h1 className="text-2xl font-bold text-white mb-2">{chapterDetails.chapter_name}</h1>
              
              {chapterDetails.key_points && (
                <div className="flex gap-3 mt-3">
                  {chapterDetails.key_points.difficulty_level && (
                    <span className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider rounded-md bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                      Difficulty: {chapterDetails.key_points.difficulty_level}
                    </span>
                  )}
                  {chapterDetails.key_points.exam_importance && (
                    <span className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider rounded-md bg-rose-500/20 text-rose-400 border border-rose-500/30 flex items-center gap-1">
                      <Star className="w-3 h-3" /> Exam Focus: {chapterDetails.key_points.exam_importance}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Summary Section */}
            <section>
              <h3 className="text-sm font-bold text-cyan-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                <FileText className="w-4 h-4" /> Detailed Summary
              </h3>
              <div className="text-slate-300 text-sm leading-relaxed bg-slate-800/40 p-5 rounded-2xl border border-slate-700/50">
                <MarkdownRenderer content={chapterDetails.summary || "No summary provided."} />
              </div>
            </section>

            {/* Key Concepts Section */}
            {chapterDetails.key_points && (
              <section>
                <h3 className="text-sm font-bold text-amber-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                  <BrainCircuit className="w-4 h-4" /> Key Concepts
                </h3>
                <div className="grid grid-cols-2 gap-4">
                  {chapterDetails.key_points.important_terms?.length > 0 && (
                    <div className="bg-slate-800/40 p-4 rounded-2xl border border-slate-700/50">
                      <h4 className="text-xs font-bold text-slate-400 mb-2">Important Terms</h4>
                      <ul className="list-disc pl-4 space-y-1">
                        {chapterDetails.key_points.important_terms.map((t, i) => (
                          <li key={i} className="text-sm text-slate-300">{t}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  
                  {chapterDetails.key_points.definitions?.length > 0 && (
                    <div className="bg-slate-800/40 p-4 rounded-2xl border border-slate-700/50">
                      <h4 className="text-xs font-bold text-slate-400 mb-2">Definitions</h4>
                      <ul className="list-disc pl-4 space-y-1">
                        {chapterDetails.key_points.definitions.map((d, i) => (
                          <li key={i} className="text-sm text-slate-300">{d}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {chapterDetails.key_points.formulas_or_algorithms?.length > 0 && (
                    <div className="col-span-2 bg-slate-800/40 p-4 rounded-2xl border border-slate-700/50">
                      <h4 className="text-xs font-bold text-slate-400 mb-2">Formulas & Algorithms</h4>
                      <ul className="list-disc pl-4 space-y-1">
                        {chapterDetails.key_points.formulas_or_algorithms.map((f, i) => (
                          <li key={i} className="text-sm text-slate-300 font-mono bg-slate-900 px-2 py-0.5 rounded inline-block my-0.5">{f}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* Revision Notes */}
            <section>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-2">
                  <Star className="w-4 h-4" /> 1-Page Revision Notes
                </h3>
              </div>
              <div className="text-slate-300 text-sm bg-emerald-900/10 p-5 rounded-2xl border border-emerald-500/20">
                <div className="mb-6 bg-slate-900 p-3 rounded-xl border border-slate-700 flex flex-col gap-2">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2">
                    🎧 Listen to Summary Podcast
                  </span>
                  <audio 
                    controls 
                    className="w-full h-10 outline-none" 
                    src={api.getChapterAudioUrl(chapterDetails.id)}
                    preload="none"
                  >
                    Your browser does not support the audio element.
                  </audio>
                </div>
                <MarkdownRenderer content={chapterDetails.revision_notes || "No revision notes generated."} />
              </div>
            </section>

          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center text-slate-500">
            Select a chapter to view its summary
          </div>
        )}
      </div>
    </div>
  );
}
