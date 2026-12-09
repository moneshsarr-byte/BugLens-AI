import React from 'react';
import { GraduationCap, Server, Sparkles } from 'lucide-react';
import { ServerHealth } from '../types/analysis';

interface HeaderProps {
  beginnerMode: boolean;
  onToggleBeginnerMode: () => void;
  serverHealth: ServerHealth;
}

export const Header: React.FC<HeaderProps> = ({
  beginnerMode,
  onToggleBeginnerMode,
  serverHealth,
}) => {
  const statusLabel = !serverHealth.ok
    ? 'Offline Fallback'
    : serverHealth.geminiConfigured
    ? `Gemini (${serverHealth.model})`
    : 'Server Fallback Mode';

  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#070913]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 via-indigo-500 to-blue-500 p-[1px] shadow-lg shadow-violet-500/25">
            <div className="flex h-full w-full items-center justify-center rounded-[11px] bg-[#0B0F1E]">
              <svg
                viewBox="0 0 28 28"
                className="h-6 w-6"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="buglensGrad" x1="2" y1="2" x2="26" y2="26">
                    <stop offset="0%" stopColor="#A78BFA" />
                    <stop offset="100%" stopColor="#38BDF8" />
                  </linearGradient>
                </defs>
                <circle
                  cx="12.5"
                  cy="12.5"
                  r="8"
                  stroke="url(#buglensGrad)"
                  strokeWidth="2.2"
                />
                <path
                  d="M18.5 18.5L24.5 24.5"
                  stroke="url(#buglensGrad)"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <ellipse
                  cx="12.5"
                  cy="13.2"
                  rx="2.7"
                  ry="3.3"
                  fill="url(#buglensGrad)"
                  fillOpacity="0.88"
                />
                <circle cx="12.5" cy="9.2" r="1.4" fill="#C4B5FD" />
                <path
                  d="M8.5 11.2L10 12M16.5 11.2L15 12M8 13.8H9.8M17 13.8H15.2M8.8 16L10.3 15.1M16.2 16L14.7 15.1"
                  stroke="#93C5FD"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>

          <div>
            <div className="flex items-center gap-2">
              <h1 className="bg-gradient-to-r from-white via-violet-100 to-blue-200 bg-clip-text text-lg font-bold tracking-tight text-transparent sm:text-xl">
                BugLens AI
              </h1>
              <span className="hidden rounded-full border border-violet-400/30 bg-violet-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-violet-300 sm:inline-flex">
                Debug &amp; Test
              </span>
            </div>
            <p className="text-xs text-slate-400">
              AI-powered debugging, root-cause analysis &amp; test generation
            </p>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Beginner Learning Mode Toggle */}
          <button
            type="button"
            onClick={onToggleBeginnerMode}
            aria-pressed={beginnerMode}
            className={`group inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer sm:text-sm ${
              beginnerMode
                ? 'border-violet-400/50 bg-gradient-to-r from-violet-500/20 to-blue-500/20 text-violet-100 shadow-md shadow-violet-500/15'
                : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/20 hover:bg-white/[0.08]'
            }`}
            title="Toggle Beginner Learning Mode for plain-English analogies and interactive checks"
          >
            <GraduationCap
              className={`h-4 w-4 transition-colors ${
                beginnerMode ? 'text-violet-300' : 'text-slate-400 group-hover:text-slate-200'
              }`}
            />
            <span className="hidden sm:inline">Beginner Mode</span>
            <span className="sm:hidden">Learn</span>
            <span
              className={`inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${
                beginnerMode ? 'bg-violet-500' : 'bg-slate-700'
              }`}
            >
              <span
                className={`h-3 w-3 rounded-full bg-white transition-transform ${
                  beginnerMode ? 'translate-x-3' : 'translate-x-0'
                }`}
              />
            </span>
          </button>

          {/* Read-only Server Gemini Status Pill */}
          <div
            className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium sm:text-sm ${
              serverHealth.geminiConfigured
                ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                : 'border-blue-400/25 bg-blue-500/10 text-blue-200'
            }`}
            title={
              serverHealth.geminiConfigured
                ? `Connected securely via server-side GEMINI_API_KEY (${serverHealth.model})`
                : 'GEMINI_API_KEY not set in server .env; using built-in static analyzer fallback'
            }
          >
            {serverHealth.geminiConfigured ? (
              <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Server className="h-3.5 w-3.5 text-blue-400" />
            )}
            <span className="hidden md:inline">{statusLabel}</span>
            <span
              className={`h-2 w-2 rounded-full ${
                serverHealth.geminiConfigured
                  ? 'bg-emerald-400'
                  : serverHealth.ok
                  ? 'bg-blue-400'
                  : 'bg-amber-400'
              }`}
            />
          </div>
        </div>
      </div>
    </header>
  );
};
