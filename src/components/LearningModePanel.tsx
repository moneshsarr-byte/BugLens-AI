import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  GraduationCap,
  HelpCircle,
  Lightbulb,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { AnalysisResult } from '../types/analysis';

interface LearningModePanelProps {
  result: AnalysisResult | null;
  isAnalyzing: boolean;
  beginnerMode: boolean;
  onToggleBeginnerMode: () => void;
  onFocusLine: (line: number) => void;
}

export const LearningModePanel: React.FC<LearningModePanelProps> = ({
  result,
  isAnalyzing,
  beginnerMode,
  onToggleBeginnerMode,
  onFocusLine,
}) => {
  const [selectedQuizOption, setSelectedQuizOption] = useState<number | null>(
    null
  );

  useEffect(() => {
    setSelectedQuizOption(null);
  }, [result?.id]);

  if (!beginnerMode) {
    return (
      <section
        aria-label="Beginner Learning Mode collapsed"
        className="rounded-2xl border border-violet-400/25 bg-gradient-to-r from-violet-950/35 via-[#0D1120] to-blue-950/30 px-5 py-4 shadow-lg"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/20 text-violet-300">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">
                Beginner Learning Mode
              </h2>
              <p className="text-xs text-slate-400">
                Turn on Learning Mode for plain-English explanations, short
                Before/After examples, and prevention tips for every error.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleBeginnerMode}
            className="rounded-xl border border-violet-400/40 bg-violet-500/20 px-3.5 py-2 text-xs font-semibold text-violet-100 transition-colors hover:bg-violet-500/30 cursor-pointer"
          >
            Open Learning Mode
          </button>
        </div>
      </section>
    );
  }

  if (isAnalyzing || !result) {
    return null;
  }

  return (
    <section
      aria-labelledby="learning-mode-panel-heading"
      className="rounded-2xl border border-violet-400/35 bg-gradient-to-br from-violet-950/45 via-[#0D1120] to-blue-950/35 p-4 shadow-2xl sm:p-6"
    >
      {/* Panel Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500/30 to-blue-500/25 text-violet-200 ring-1 ring-violet-400/40">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="learning-mode-panel-heading"
                className="text-base font-bold text-white sm:text-lg"
              >
                Beginner Learning Mode
              </h2>
              <span className="rounded-full border border-violet-400/35 bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-violet-200">
                {result.issues.length === 0
                  ? 'Healthy Code Habits'
                  : `${result.issues.length} Error${
                      result.issues.length > 1 ? 's' : ''
                    } Explained`}
              </span>
            </div>
            <p className="text-xs text-violet-200/80">
              Simple explanations, short examples, and prevention tips for every
              identified issue
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleBeginnerMode}
          className="rounded-xl border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-white/[0.08] hover:text-white cursor-pointer"
        >
          Hide Panel
        </button>
      </div>

      {/* Plain-English Overview */}
      <p className="mt-4 rounded-xl border border-white/10 bg-black/30 p-3.5 text-sm leading-relaxed text-slate-100">
        {result.beginnerGuide.summaryInPlainEnglish}
      </p>

      {/* Per-Error Structured Learning Cards */}
      {result.issues.length > 0 ? (
        <div className="mt-5 space-y-4">
          {result.issues.map((issue, idx) => {
            const learning = issue.learning ?? {
              whatWentWrong: issue.description,
              whyItHappened: issue.beginnerAnalogy,
              howToFix: issue.fixSummary,
              howToAvoid: issue.beginnerTip,
              shortExample: {
                before: issue.snippet || '# Buggy line',
                after: '# See corrected code above',
              },
            };

            return (
              <article
                key={issue.id}
                className="rounded-2xl border border-white/10 bg-[#080B16]/90 p-4 shadow-lg"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-violet-500/20 px-2.5 py-0.5 text-xs font-bold text-violet-200">
                      Error #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => onFocusLine(issue.line)}
                      className="rounded-lg border border-rose-400/35 bg-rose-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                    >
                      Line {issue.line}
                    </button>
                    <h3 className="text-sm font-bold text-white">
                      {issue.title}
                    </h3>
                  </div>
                  <span className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-slate-300">
                    {issue.category}
                  </span>
                </div>

                {/* 4 Required Beginner Learning Questions */}
                <div className="mt-3.5 grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="rounded-xl border border-rose-500/25 bg-rose-500/[0.06] p-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-300">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>1. What went wrong?</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                      {learning.whatWentWrong}
                    </p>
                  </div>

                  <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                      <Lightbulb className="h-3.5 w-3.5" />
                      <span>2. Why did it happen?</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                      {learning.whyItHappened}
                    </p>
                  </div>

                  <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                      <Wrench className="h-3.5 w-3.5" />
                      <span>3. How can you fix it?</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                      {learning.howToFix}
                    </p>
                  </div>

                  <div className="rounded-xl border border-blue-500/25 bg-blue-500/[0.06] p-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-300">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>4. How to avoid this in the future</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                      {learning.howToAvoid}
                    </p>
                  </div>
                </div>

                {/* Short Example: Before vs After */}
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="rounded-xl border border-rose-500/20 bg-black/40 p-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-rose-300">
                      Short Example &mdash; Before (Buggy)
                    </div>
                    <pre className="mt-1.5 overflow-x-auto font-mono text-xs leading-5 text-rose-100">
                      {learning.shortExample.before}
                    </pre>
                  </div>
                  <div className="rounded-xl border border-emerald-500/20 bg-black/40 p-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                      Short Example &mdash; After (Fixed)
                    </div>
                    <pre className="mt-1.5 overflow-x-auto font-mono text-xs leading-5 text-emerald-100">
                      {learning.shortExample.after}
                    </pre>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] p-4">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
          <div>
            <h3 className="text-sm font-semibold text-emerald-200">
              Zero Errors Found!
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-200">
              Your code looks clean. Review the Mental Model and Quick Check below
              to reinforce good defensive Python habits.
            </p>
          </div>
        </div>
      )}

      {/* Mental Model & Interactive Quick Check */}
      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-blue-400/25 bg-blue-500/[0.08] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-300">
            <Sparkles className="h-4 w-4 text-amber-300" />
            <span>Mental Model: {result.beginnerGuide.mentalModelTitle}</span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-200 sm:text-[13px]">
            {result.beginnerGuide.mentalModelExplanation}
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#080B16]/85 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-violet-200">
            <HelpCircle className="h-4 w-4 text-violet-400" />
            <span>Quick Check</span>
          </div>
          <p className="mt-1.5 text-xs font-medium text-white sm:text-sm">
            {result.beginnerGuide.quickCheck.question}
          </p>
          <div className="mt-2.5 space-y-2">
            {result.beginnerGuide.quickCheck.options.map((opt, idx) => {
              const isSelected = selectedQuizOption === idx;
              const isCorrect =
                idx === result.beginnerGuide.quickCheck.correctIndex;
              let btnStyle =
                'border-white/10 bg-white/[0.03] text-slate-300 hover:border-violet-400/40 hover:bg-violet-500/10';
              if (selectedQuizOption !== null) {
                if (isCorrect) {
                  btnStyle =
                    'border-emerald-400/50 bg-emerald-500/15 text-emerald-200';
                } else if (isSelected && !isCorrect) {
                  btnStyle = 'border-rose-400/50 bg-rose-500/15 text-rose-200';
                }
              }

              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedQuizOption(idx)}
                  className={`w-full rounded-lg border px-3 py-2 text-left text-xs transition-all cursor-pointer ${btnStyle}`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
          {selectedQuizOption !== null && (
            <p className="mt-2.5 text-xs leading-relaxed text-emerald-300">
              {result.beginnerGuide.quickCheck.explanation}
            </p>
          )}
        </div>
      </div>
    </section>
  );
};
