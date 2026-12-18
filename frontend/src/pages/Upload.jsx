import React, { useEffect, useState } from "react";
import { api } from "../services/api";
import {
  UploadCloud,
  FileText,
  Trash2,
  Database,
  RefreshCw,
  Clock,
  CheckCircle,
  XCircle,
  Play,
  AlertTriangle,
  Lock
} from "lucide-react";

export default function Upload({ activeWorkspaceId }) {
  const [documents, setDocuments] = useState([]);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [indexingDocs, setIndexingDocs] = useState({});
  const [error, setError] = useState("");
  const [pdfPassword, setPdfPassword] = useState("");
  const [hasPdf, setHasPdf] = useState(false);

  const userRole = localStorage.getItem("role") || "viewer";
  const isReadOnly = userRole === "viewer";

  useEffect(() => {
    if (activeWorkspaceId) {
      loadDocuments();
      const interval = setInterval(loadDocuments, 5000); // Poll status every 5 seconds
      return () => clearInterval(interval);
    }
  }, [activeWorkspaceId]);

  const loadDocuments = async () => {
    try {
      const data = await api.listDocuments(activeWorkspaceId);
      setDocuments(data);
    } catch (e) {
      console.error(e);
    }
  };

  const handleFileChange = (e) => {
    if (isReadOnly) return;
    const files = Array.from(e.target.files);
    setSelectedFiles(files);
    // Show password field only if any selected file is a PDF
    setHasPdf(files.some(f => f.name.toLowerCase().endsWith(".pdf")));
    setPdfPassword("");
  };

  const handleUpload = async () => {
    if (isReadOnly || selectedFiles.length === 0) return;
    setUploading(true);
    setProgress(0);
    setError("");
    try {
      await api.uploadDocuments(activeWorkspaceId, selectedFiles, (percent) => {
        setProgress(percent);
      }, pdfPassword || null);
      setSelectedFiles([]);
      setPdfPassword("");
      setHasPdf(false);
      loadDocuments();
    } catch (e) {
      setError(e.message || "Failed to upload files.");
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id) => {
    if (isReadOnly) return;
    if (!window.confirm("Are you sure you want to delete this document?")) return;
    try {
      await api.deleteDocument(id);
      setDocuments(documents.filter(d => d.id !== id));
    } catch (e) {
      alert("Failed to delete document.");
    }
  };

  const handleIndex = async (docId) => {
    if (isReadOnly) return;
    setIndexingDocs(prev => ({ ...prev, [docId]: true }));
    try {
      await api.indexDocuments([docId]);
      loadDocuments();
    } catch (e) {
      alert("Indexing failed.");
    } finally {
      setIndexingDocs(prev => ({ ...prev, [docId]: false }));
    }
  };

  const handleIndexAll = async () => {
    if (isReadOnly) return;
    const unindexed = documents
      .filter(d => d.status === "completed")
      .map(d => d.id);
    if (unindexed.length === 0) {
      alert("No completed documents ready for indexing.");
      return;
    }
    
    // Set all as indexing
    const newIndexing = {};
    unindexed.forEach(id => { newIndexing[id] = true; });
    setIndexingDocs(prev => ({ ...prev, ...newIndexing }));
    
    try {
      await api.indexDocuments(unindexed);
      loadDocuments();
    } catch (e) {
      alert("Failed to index all documents.");
    } finally {
      const resetIndexing = {};
      unindexed.forEach(id => { resetIndexing[id] = false; });
      setIndexingDocs(prev => ({ ...prev, ...resetIndexing }));
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
      {/* Upload Console Panel */}
      <div className="lg:col-span-1 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col gap-6 shadow-sm h-fit">
        <div className="flex flex-col gap-1.5">
          <h2 className="text-lg font-bold flex items-center gap-2">
            Upload Documents <UploadCloud className="w-5 h-5 text-cyan-500" />
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Select files to ingest. Supported formats: PDF, DOCX, TXT, CSV, XLSX, PPTX.
          </p>
        </div>

        {isReadOnly && (
          <div className="px-4 py-2.5 rounded-lg bg-amber-950/20 border border-amber-900/30 text-amber-500 dark:text-amber-400 text-xs font-semibold flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            Viewer role is read-only. File ingestion is disabled.
          </div>
        )}

        {error && (
          <div className="px-4 py-2.5 rounded-lg bg-red-950/30 border border-red-900/30 text-red-400 text-xs font-semibold">
            {error}
          </div>
        )}

        {/* Drag & Drop mockup */}
        <div className="flex flex-col gap-4">
          <div className={`border-2 border-dashed border-slate-200 dark:border-slate-850 rounded-2xl p-6 text-center hover:border-cyan-500/50 dark:hover:border-cyan-500/50 transition-colors flex flex-col items-center gap-3 relative ${isReadOnly ? "opacity-40 cursor-not-allowed" : ""}`}>
            <UploadCloud className="w-10 h-10 text-slate-400 dark:text-slate-500" />
            <div className="flex flex-col gap-1">
              <span className="text-sm font-semibold">Click to select files</span>
              <span className="text-[10px] text-slate-400">PDF, DOCX, TXT, CSV, XLSX, PPTX (max 500 pages)</span>
            </div>
            {!isReadOnly && (
              <input
                type="file"
                multiple
                onChange={handleFileChange}
                className="absolute inset-0 opacity-0 cursor-pointer"
              />
            )}
          </div>

          {/* List selected files */}
          {selectedFiles.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Selected Files</span>
              <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto">
                {selectedFiles.map((f, idx) => (
                  <div key={idx} className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/30 border border-slate-100 dark:border-slate-850 text-xs">
                    <span className="truncate max-w-[200px] font-medium">{f.name}</span>
                    <span className="text-slate-450">{(f.size / 1024).toFixed(0)} KB</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Progress bar */}
          {uploading && (
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between text-xs font-semibold text-slate-400">
                <span>Uploading...</span>
                <span>{progress}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-850 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-cyan-500 to-indigo-500 rounded-full transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {/* PDF Password Field — appears only when a PDF is selected */}
          {hasPdf && !isReadOnly && (
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                PDF Password (if encrypted)
              </label>
              <input
                type="password"
                value={pdfPassword}
                onChange={(e) => setPdfPassword(e.target.value)}
                placeholder="Leave blank if not password-protected"
                className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-amber-500/30 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-400 transition-colors"
              />
              <p className="text-[10px] text-slate-500">The password is used only for decryption and is never stored.</p>
            </div>
          )}

          <button
            onClick={handleUpload}
            disabled={uploading || selectedFiles.length === 0 || isReadOnly}
            className="w-full py-3.5 mt-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-bold text-sm shadow-lg shadow-cyan-500/10 flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            Start Ingestion
          </button>
        </div>
      </div>

      {/* Document status & execute panel */}
      <div className="lg:col-span-2 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col gap-6 shadow-sm">
        <div className="flex justify-between items-center gap-4">
          <div>
            <h2 className="text-lg font-bold">Document Inventory</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Files must be completed before indexing into the vector store.
            </p>
          </div>
          <button
            onClick={handleIndexAll}
            disabled={isReadOnly}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold text-xs shadow-md shadow-indigo-600/15 transition-colors"
          >
            <Play className="w-3.5 h-3.5 fill-white" /> Index All Ready
          </button>
        </div>

        <div className="flex flex-col gap-3 max-h-[500px] overflow-y-auto pr-1">
          {documents.map((doc) => {
            const isIndexing = indexingDocs[doc.id];
            return (
              <div
                key={doc.id}
                className="p-4 rounded-2xl border border-slate-150 dark:border-slate-850 bg-slate-50/30 dark:bg-slate-850/10 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                    doc.status === "indexed"
                      ? "bg-emerald-500/10 text-emerald-500"
                      : doc.status === "completed"
                      ? "bg-indigo-500/10 text-indigo-500"
                      : doc.status === "failed"
                      ? "bg-red-500/10 text-red-500"
                      : "bg-amber-500/10 text-amber-500"
                  }`}>
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex flex-col">
                    <span className="text-sm font-semibold truncate max-w-[280px]" title={doc.filename}>
                      {doc.filename}
                    </span>
                    <span className="text-[10px] text-slate-400 uppercase tracking-wider flex flex-wrap items-center gap-2 mt-0.5">
                      <span>{doc.pages || 0} Pages • {(doc.file_size / 1024).toFixed(0)} KB</span>
                      {doc.conflict_status === "duplicate" && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-500 font-bold uppercase text-[8px] tracking-wide flex items-center gap-0.5">
                          <AlertTriangle className="w-2 h-2" /> Duplicate File
                        </span>
                      )}
                      {doc.conflict_status === "contradicting" && (
                        <span className="px-1.5 py-0.5 rounded bg-red-500/10 text-red-500 font-bold uppercase text-[8px] tracking-wide flex items-center gap-0.5" title="Assertion discrepancy mismatch detected with another document in workspace">
                          <AlertTriangle className="w-2 h-2" /> Discrepancy Conflict
                        </span>
                      )}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-4 flex-shrink-0">
                  {/* Status Indicator */}
                  <div className="flex items-center gap-1.5">
                    {doc.status === "indexed" ? (
                      <span className="flex items-center gap-1 text-xs text-emerald-500 font-bold">
                        <Database className="w-3.5 h-3.5" /> Indexed
                      </span>
                    ) : doc.status === "completed" ? (
                      <span className="flex items-center gap-1 text-xs text-indigo-500 font-bold">
                        <CheckCircle className="w-3.5 h-3.5" /> Ready
                      </span>
                    ) : doc.status === "failed" ? (
                      <span className="flex items-center gap-1 text-xs text-red-500 font-bold" title={doc.error_message}>
                        <XCircle className="w-3.5 h-3.5" /> Failed
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-xs text-amber-500 font-semibold animate-pulse">
                        <Clock className="w-3.5 h-3.5" /> Ingesting
                      </span>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1">
                    {doc.status === "completed" && (
                      <button
                        onClick={() => handleIndex(doc.id)}
                        disabled={isIndexing || isReadOnly}
                        className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 disabled:opacity-50 transition-colors"
                        title="Index in Vector Store"
                      >
                        {isIndexing ? (
                          <RefreshCw className="w-4 h-4 animate-spin" />
                        ) : (
                          <Play className="w-4 h-4 fill-indigo-600 dark:fill-indigo-400" />
                        )}
                      </button>
                    )}
                    <button
                      onClick={() => handleDelete(doc.id)}
                      disabled={isReadOnly}
                      className="p-2 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-500 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/20 disabled:opacity-50 transition-colors"
                      title="Delete Document"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
          {documents.length === 0 && (
            <p className="text-center text-slate-400 py-12 text-sm">No documents in workspace.</p>
          )}
        </div>
      </div>
    </div>
  );
}
