import React, { useMemo } from 'react';
import { X } from 'lucide-react';

export default function PdfViewer({ fileUrl, initialKeyword, initialPage, onClose }) {
  // Construct the final viewing URL using browser native PDF fragments.
  // The fileUrl now MUST have the token appended to it.
  const viewerUrl = useMemo(() => {
    const token = localStorage.getItem('token');
    // Append token to the query string
    let url = `${fileUrl}&token=${token}`;
    
    const hashParams = [];
    
    // Page is 1-indexed for the browser native viewer.
    if (initialPage && !isNaN(parseInt(initialPage))) {
      hashParams.push(`page=${parseInt(initialPage)}`);
    } else {
      hashParams.push(`page=1`);
    }

    if (initialKeyword) {
      // Clean up the keyword to avoid breaking the URL hash parser
      const cleanKeyword = initialKeyword.replace(/"/g, '').trim();
      if (cleanKeyword) {
        hashParams.push(`search="${encodeURIComponent(cleanKeyword)}"`);
      }
    }

    if (hashParams.length > 0) {
      url += `#${hashParams.join('&')}`;
    }
    return url;
  }, [fileUrl, initialPage, initialKeyword]);

  return (
    <div className="flex flex-col h-full bg-slate-900 border-l border-slate-800">
      <div className="flex items-center justify-between p-3 border-b border-slate-800 bg-slate-950">
        <h3 className="text-sm font-bold text-slate-200 truncate flex-1 flex items-center gap-2">
          Document Viewer <span className="px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-500 text-[10px] font-bold">Native Render</span>
        </h3>
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 overflow-hidden relative">
        <iframe 
          src={viewerUrl} 
          className="w-full h-full border-none"
          title="Native PDF Viewer"
          key={viewerUrl} 
        />
      </div>
    </div>
  );
}
