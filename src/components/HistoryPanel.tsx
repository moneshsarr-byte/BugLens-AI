import React from 'react';
import { CheckCircle2, Clock, Cpu, History, ShieldAlert, Sparkles, Trash2 } from 'lucide-react';
import { AnalysisHistoryEntry } from '../types/analysis';

interface HistoryPanelProps {
  entries: AnalysisHistoryEntry[];
  activeId: string | null;
  onSelect: (entry: AnalysisHistoryEntry) => void;
  onClearHistory: () => void;
}

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

export const HistoryPanel: React.FC<HistoryPanelProps> = ({
  entries,
  activeId,
  onSelect,
  onClearHistory,
}) => {
  if (entries.length === 0) return null;

  return (
    <section
      aria-labelledby="session-history-heading"
      className="rounded-2xl border border-white/10 bg-[#0D1120]/90 p-4 shadow-xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-violet-400" />
          <h2
            id="session-history-heading"
            className="text-xs font-bold uppercase tracking-wider text-slate-200"
          >
            Session History ({entries.length})
          </h2>
        </div>
        <button
          type="button"
          onClick={onClearHistory}
          className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1 text-[11px] font-medium text-slate-400 transition-colors hover:border-rose-400/30 hover:bg-rose-500/10 hover:text-rose-200 cursor-pointer"
        >
          <Trash2 className="h-3 w-3" />
          <span>Clear History</span>
        </button>
      </div>

      <div className="mt-2.5 max-h-56 space-y-1.5 overflow-y-auto pr-1">
        {entries.map((entry) => {
          const isActive = entry.result.id === activeId;
          const isClean = entry.result.status === 'clean';
          const isGemini = entry.result.engineUsed === 'gemini';

          return (
            <button
              key={entry.id}
              type="button"
              onClick={() => onSelect(entry)}
              className={`w-full rounded-xl border px-3 py-2 text-left transition-all cursor-pointer ${
                isActive
                  ? 'border-violet-400/55 bg-violet-500/15 shadow-sm'
                  : 'border-white/5 bg-[#080B16]/80 hover:border-white/20 hover:bg-white/[0.04]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5">
                  {isClean ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
                  )}
                  <span className="font-mono text-xs font-semibold text-white">
                    {entry.result.likelyErrorType}
                  </span>
                  {entry.result.problematicLine !== null && (
                    <span className="rounded bg-white/[0.07] px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                      L{entry.result.problematicLine}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      isGemini
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    {isGemini ? (
                      <Sparkles className="h-2.5 w-2.5" />
                    ) : (
                      <Cpu className="h-2.5 w-2.5" />
                    )}
                    {isGemini ? 'Gemini AI' : 'Static'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                    <Clock className="h-2.5 w-2.5" />
                    {formatTime(entry.timestamp)}
                  </span>
                </div>
              </div>
              <p className="mt-1 truncate text-[11px] text-slate-400">
                {entry.sourceCode.split('\n')[0] || '(empty)'}
              </p>
            </button>
          );
        })}
      </div>
    </section>
  );
};
