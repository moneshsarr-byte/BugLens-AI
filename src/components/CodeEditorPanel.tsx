import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  Code2,
  Eraser,
  Loader2,
  Play,
  Sparkles,
  Terminal,
  Wand2,
} from 'lucide-react';
import { CODE_PRESETS } from '../data/presets';
import { CodePreset, SupportedLanguage } from '../types/analysis';

interface CodeEditorPanelProps {
  language: SupportedLanguage;
  onLanguageChange: (lang: SupportedLanguage) => void;
  code: string;
  onCodeChange: (code: string) => void;
  errorMessage: string;
  onErrorMessageChange: (err: string) => void;
  highlightedLines: number[];
  focusedLine: number | null;
  isAnalyzing: boolean;
  onAnalyze: () => void;
  onSelectPreset: (preset: CodePreset) => void;
}

const LANGUAGE_OPTIONS: Array<{
  id: string;
  label: string;
  badge: string;
  supported: boolean;
}> = [
  { id: 'python', label: 'Python 3.x', badge: 'Active', supported: true },
  { id: 'javascript', label: 'JavaScript', badge: 'Soon', supported: false },
  { id: 'typescript', label: 'TypeScript', badge: 'Soon', supported: false },
  { id: 'java', label: 'Java', badge: 'Soon', supported: false },
];

export const CodeEditorPanel: React.FC<CodeEditorPanelProps> = ({
  language,
  onLanguageChange,
  code,
  onCodeChange,
  errorMessage,
  onErrorMessageChange,
  highlightedLines,
  focusedLine,
  isAnalyzing,
  onAnalyze,
  onSelectPreset,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const [showErrorBox, setShowErrorBox] = useState(true);
  const [presetMenuOpen, setPresetMenuOpen] = useState(false);

  const lines = code.split('\n');
  const highlightSet = new Set(highlightedLines);

  const handleScroll = () => {
    if (textareaRef.current && gutterRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Ctrl/Cmd + Enter triggers Analyse & Fix
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      onAnalyze();
      return;
    }

    // Tab inserts 4 spaces
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const next = code.slice(0, start) + '    ' + code.slice(end);
      onCodeChange(next);
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = textareaRef.current.selectionEnd = start + 4;
        }
      });
    }
  };

  return (
    <section
      aria-label="Code and Error Input"
      className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-[#0D1120]/90 p-4 shadow-2xl shadow-black/40 backdrop-blur-md sm:p-5"
    >
      {/* Top Toolbar: Language Selector + Presets */}
      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <Code2 className="h-4 w-4 text-violet-400" />
            <label
              htmlFor="language-selector"
              className="text-xs font-semibold uppercase tracking-wider text-slate-400"
            >
              Language
            </label>
          </div>
          <div className="relative">
            <select
              id="language-selector"
              value={language}
              onChange={(e) => {
                if (e.target.value === 'python') {
                  onLanguageChange('python');
                }
              }}
              className="appearance-none rounded-xl border border-violet-400/35 bg-[#131930] py-1.5 pl-3 pr-8 text-sm font-medium text-white shadow-inner transition-colors hover:border-violet-400/60 focus:border-violet-400 focus:outline-none cursor-pointer"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option
                  key={opt.id}
                  value={opt.id}
                  disabled={!opt.supported}
                  className="bg-[#0E1324] text-slate-100"
                >
                  {opt.label} ({opt.badge})
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          </div>
        </div>

        {/* Presets Dropdown + Clear */}
        <div className="flex items-center gap-2">
          <div>
            <button
              type="button"
              onClick={() => setPresetMenuOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-400/30 bg-blue-500/10 px-3 py-1.5 text-xs font-semibold text-blue-200 transition-colors hover:border-blue-400/50 hover:bg-blue-500/20 cursor-pointer"
            >
              <Wand2 className="h-3.5 w-3.5 text-blue-300" />
              <span>Try Example</span>
              <ChevronDown className="h-3.5 w-3.5" />
            </button>

            {presetMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setPresetMenuOpen(false)}
                />
                <div className="absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-xl border border-white/15 bg-[#10162B] shadow-2xl sm:left-auto sm:right-0 sm:w-80">
                  <div className="border-b border-white/10 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Load Sample Buggy Python Code
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-white/5">
                    {CODE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          onSelectPreset(preset);
                          setPresetMenuOpen(false);
                        }}
                        className="w-full px-3.5 py-2.5 text-left transition-colors hover:bg-violet-500/15 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-white">
                            {preset.title}
                          </span>
                          <span className="shrink-0 rounded-md bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-medium text-violet-300">
                            {preset.badge}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-400 line-clamp-2">
                          {preset.description}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              onCodeChange('');
              onErrorMessageChange('');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-white/20 hover:bg-white/[0.08] hover:text-white cursor-pointer"
            title="Clear editor and error input"
          >
            <Eraser className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Clear</span>
          </button>
        </div>
      </div>

      {/* Large Source Code Editor */}
      <div className="flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#080B16] focus-within:border-violet-500/60 focus-within:ring-2 focus-within:ring-violet-500/20 transition-all">
        <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.02] px-3 py-2 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <span className="flex gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500/70" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70" />
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/70" />
            </span>
            <span className="ml-1 font-mono text-[11px] text-slate-400">
              main.py
            </span>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-slate-500">
            <span>{lines.length} lines</span>
            <span className="hidden sm:inline">Tab = 4 spaces</span>
          </div>
        </div>

        <div className="relative flex h-[300px] sm:h-[360px] lg:h-[400px]">
          {/* Line Numbers Gutter */}
          <div
            ref={gutterRef}
            aria-hidden="true"
            className="w-11 shrink-0 overflow-hidden border-r border-white/5 bg-[#060811] py-3 text-right font-mono text-[13px] leading-6 select-none"
          >
            {lines.map((_, idx) => {
              const lineNum = idx + 1;
              const isErr = highlightSet.has(lineNum);
              const isFocused = focusedLine === lineNum;
              return (
                <div
                  key={lineNum}
                  className={`pr-2.5 ${
                    isFocused
                      ? 'bg-violet-500/30 font-semibold text-violet-200'
                      : isErr
                      ? 'bg-rose-500/20 font-semibold text-rose-300'
                      : 'text-slate-600'
                  }`}
                >
                  {lineNum}
                </div>
              );
            })}
          </div>

          {/* Code Textarea */}
          <textarea
            ref={textareaRef}
            aria-label="Source code editor"
            value={code}
            onChange={(e) => onCodeChange(e.target.value)}
            onScroll={handleScroll}
            onKeyDown={handleKeyDown}
            wrap="off"
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            placeholder={`# Paste your Python code here...\ndef greet(name):\n    return f"Hello, {name}!"`}
            className="h-full w-full resize-none overflow-x-auto whitespace-pre bg-transparent p-3 font-mono text-[13px] leading-6 text-slate-100 placeholder-slate-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Optional Error Message / Traceback Input */}
      <div className="overflow-hidden rounded-xl border border-white/10 bg-[#080B16]">
        <button
          type="button"
          onClick={() => setShowErrorBox((v) => !v)}
          className="flex w-full items-center justify-between bg-white/[0.02] px-3.5 py-2.5 text-left transition-colors hover:bg-white/[0.04] cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-blue-400" />
            <span className="text-xs font-semibold text-slate-200">
              Error Message / Traceback
            </span>
            <span className="rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
              Optional
            </span>
            {errorMessage.trim() && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-medium text-rose-300">
                <AlertTriangle className="h-3 w-3" />
                Attached
              </span>
            )}
          </div>
          <ChevronDown
            className={`h-4 w-4 text-slate-400 transition-transform ${
              showErrorBox ? 'rotate-180' : ''
            }`}
          />
        </button>

        {showErrorBox && (
          <div className="border-t border-white/10 p-3">
            <textarea
              aria-label="Optional error message or traceback"
              value={errorMessage}
              onChange={(e) => onErrorMessageChange(e.target.value)}
              rows={4}
              spellCheck={false}
              placeholder="Paste Python traceback or error message (optional), e.g. IndexError: list index out of range"
              className="w-full resize-y rounded-lg border border-white/10 bg-[#060811] p-2.5 font-mono text-xs leading-5 text-rose-200/90 placeholder-slate-600 focus:border-blue-400/60 focus:outline-none"
            />
          </div>
        )}
      </div>

      {/* Analyse & Fix Primary CTA */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-slate-400">
          Tip: Press{' '}
          <kbd className="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 font-mono text-[11px] text-slate-300">
            Ctrl
          </kbd>{' '}
          +{' '}
          <kbd className="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 font-mono text-[11px] text-slate-300">
            Enter
          </kbd>{' '}
          to run anytime
        </p>

        <button
          type="button"
          onClick={onAnalyze}
          disabled={isAnalyzing || !code.trim()}
          className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-600/30 transition-all hover:from-violet-500 hover:via-indigo-500 hover:to-blue-500 hover:shadow-violet-500/40 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
        >
          {isAnalyzing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Analysing &amp; Fixing...</span>
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              <span>Analyse &amp; Fix</span>
              <Play className="h-3.5 w-3.5 fill-current" />
            </>
          )}
        </button>
      </div>
    </section>
  );
};
