import React, { useEffect, useRef } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import mermaid from "mermaid";

mermaid.initialize({
  startOnLoad: false,
  theme: "dark",
  suppressErrorRendering: true,
});

const Mermaid = ({ chart }) => {
  const ref = useRef(null);
  const [hasError, setHasError] = React.useState(false);

  useEffect(() => {
    if (chart) {
      setHasError(false);
      mermaid.parse(chart).then((isValid) => {
        if (isValid) {
          mermaid.render(`mermaid-${Math.random().toString(36).substring(2)}`, chart)
            .then((result) => {
              if (ref.current) ref.current.innerHTML = result.svg;
            })
            .catch(() => {
              setHasError(true);
            });
        } else {
          setHasError(true);
        }
      }).catch(() => {
        setHasError(true);
      });
    }
  }, [chart]);

  if (hasError) {
    return (
      <div className="my-6 p-4 bg-slate-950 rounded-xl border border-slate-800 text-sm font-mono text-slate-400 overflow-x-auto whitespace-pre">
        {chart}
      </div>
    );
  }

  return <div className="mermaid-container my-6 p-4 flex justify-center bg-slate-950 rounded-xl border border-slate-800 overflow-x-auto" ref={ref} />;
};

export default function MarkdownRenderer({ content }) {
  return (
    <div className="prose prose-invert max-w-none prose-headings:text-cyan-400 prose-a:text-emerald-400 prose-p:text-slate-300 prose-li:text-slate-300">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ node, inline, className, children, ...props }) {
            const match = /language-(\w+)/.exec(className || "");
            const language = match ? match[1] : null;

            if (!inline && language === "mermaid") {
              return <Mermaid chart={String(children).replace(/\n$/, "")} />;
            }
            return !inline ? (
              <pre className="bg-slate-950 p-4 rounded-xl border border-slate-800 overflow-x-auto my-4 text-sm text-slate-200">
                <code className={className} {...props}>
                  {children}
                </code>
              </pre>
            ) : (
              <code className="bg-slate-800 px-1.5 py-0.5 rounded text-cyan-300 font-mono text-sm" {...props}>
                {children}
              </code>
            );
          },
          table({ children, ...props }) {
            return (
              <div className="overflow-x-auto my-6 rounded-xl border border-slate-700">
                <table className="min-w-full text-left text-sm whitespace-nowrap" {...props}>
                  {children}
                </table>
              </div>
            );
          },
          th({ children, ...props }) {
            return <th className="px-4 py-3 bg-slate-800 font-semibold text-slate-200 border-b border-slate-700" {...props}>{children}</th>;
          },
          td({ children, ...props }) {
            return <td className="px-4 py-3 border-b border-slate-700/50 text-slate-300" {...props}>{children}</td>;
          }
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
