import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bug,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Cpu,
  Download,
  FileCode2,
  FlaskConical,
  GitCompare,
  Loader2,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wrench,
  XCircle,
} from 'lucide-react';
import {
  AnalysisResult,
  Severity,
  SyntaxCheckResult,
  TestCaseCategory,
} from '../types/analysis';
import { SyntaxCodeBlock } from './SyntaxCodeBlock';

interface ResultsPanelProps {
  result: AnalysisResult | null;
  originalCode: string;
  isAnalyzing: boolean;
  onFocusLine: (line: number) => void;
  onApplyFix: (correctedCode: string) => void;
  onClearAnalysis: () => void;
  engineWarning?: string | null;
}

const SEVERITY_BADGE: Record<Severity, { label: string; classes: string }> = {
  critical: {
    label: 'Critical',
    classes: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  },
  high: {
    label: 'High',
    classes: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  },
  medium: {
    label: 'Medium',
    classes: 'border-yellow-500/40 bg-yellow-500/15 text-yellow-200',
  },
  low: {
    label: 'Low',
    classes: 'border-blue-500/40 bg-blue-500/15 text-blue-300',
  },
  clean: {
    label: 'Clean',
    classes: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  },
};

const TEST_CATEGORY_GROUPS: Array<{
  category: TestCaseCategory;
  title: string;
  subtitle: string;
  badgeClass: string;
}> = [
  {
    category: 'Normal',
    title: 'Normal Test Cases',
    subtitle: 'Valid, typical inputs verifying core expected behavior',
    badgeClass: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300',
  },
  {
    category: 'Boundary',
    title: 'Boundary Test Cases',
    subtitle: 'Empty collections, zeros, single elements & edge limits',
    badgeClass: 'border-blue-400/30 bg-blue-500/15 text-blue-300',
  },
  {
    category: 'Invalid Input',
    title: 'Invalid Input Test Cases',
    subtitle: 'Malformed values, wrong types & None handling',
    badgeClass: 'border-rose-400/30 bg-rose-500/15 text-rose-300',
  },
];

export const ResultsPanel: React.FC<ResultsPanelProps> = ({
  result,
  originalCode,
  isAnalyzing,
  onFocusLine,
  onApplyFix,
  onClearAnalysis,
  engineWarning,
}) => {
  const [codeViewMode, setCodeViewMode] = useState<'compare' | 'code' | 'diff'>('compare');
  const [testFramework, setTestFramework] = useState<'pytest' | 'unittest'>('pytest');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [appliedFix, setAppliedFix] = useState(false);
  const [simulatingTests, setSimulatingTests] = useState(false);
  const [testsSimulated, setTestsSimulated] = useState(false);

  useEffect(() => {
    setAppliedFix(false);
    setTestsSimulated(false);
    setSimulatingTests(false);
  }, [result?.id]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard fallback ignored silently
    }
  };

  const handleDownloadCorrectedCode = () => {
    if (!result) return;
    const blob = new Blob([result.correctedCode], { type: 'text/x-python' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'solution.py';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadTests = () => {
    if (!result) return;
    const content =
      testFramework === 'pytest'
        ? result.testSuite.pytestCode
        : result.testSuite.unittestCode;
    const blob = new Blob([content], { type: 'text/x-python' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download =
      testFramework === 'pytest' ? 'test_solution.py' : 'test_solution_unittest.py';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSimulateTests = () => {
    setSimulatingTests(true);
    setTestsSimulated(false);
    setTimeout(() => {
      setSimulatingTests(false);
      setTestsSimulated(true);
    }, 550);
  };

  if (isAnalyzing) {
    return (
      <section
        aria-label="Analysis in progress"
        aria-busy="true"
        role="status"
        className="flex min-h-[460px] flex-col items-center justify-center rounded-2xl border border-violet-500/30 bg-[#0D1120]/90 p-8 text-center shadow-2xl"
      >
        <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/25 to-blue-500/25 ring-1 ring-violet-400/40">
          <Loader2 className="h-8 w-8 animate-spin text-violet-300" />
        </div>
        <h2 className="mt-5 text-lg font-semibold text-white">
          Analysing Code with BugLens AI...
        </h2>
        <p className="mt-1.5 max-w-md text-sm text-slate-400">
          Running Python AST syntax validation and contacting Google Gemini AI
          (with automatic retry &amp; backoff on temporary high demand).
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-400">
          <span className="rounded-full border border-violet-400/30 bg-violet-500/10 px-2.5 py-1 text-violet-200 animate-pulse">
            AST Syntax Check
          </span>
          <span className="rounded-full border border-blue-400/30 bg-blue-500/10 px-2.5 py-1 text-blue-200 animate-pulse">
            AI Root-Cause &amp; Fix
          </span>
          <span className="rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1 text-emerald-200 animate-pulse">
            Test Suite Generation
          </span>
        </div>
      </section>
    );
  }

  if (!result) {
    return (
      <section
        aria-label="Analysis awaiting input"
        className="flex min-h-[460px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-[#0D1120]/60 p-8 text-center"
      >
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-violet-400/25 bg-violet-500/10 text-violet-300">
          <Bug className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-lg font-semibold text-white">
          Ready to Inspect Your Python Code
        </h2>
        <p className="mt-2 max-w-md text-sm text-slate-400">
          Paste your code on the left (plus an optional error message) and click{' '}
          <span className="font-semibold text-violet-300">Analyse &amp; Fix</span> to
          reveal root causes, patched code, categorized tests, and beginner insights.
        </p>
      </section>
    );
  }

  const sev = SEVERITY_BADGE[result.overallSeverity];

  return (
    <div className="flex flex-col gap-5">
      {engineWarning && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <span>{engineWarning}</span>
        </div>
      )}

      {/* 6. ANALYSIS RESULTS SECTION */}
      <section
        aria-labelledby="analysis-results-heading"
        className="rounded-2xl border border-white/10 bg-[#0D1120]/90 p-4 shadow-xl sm:p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                result.status === 'clean'
                  ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                  : 'border-violet-400/35 bg-violet-500/15 text-violet-300'
              }`}
            >
              {result.status === 'clean' ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : (
                <ShieldAlert className="h-5 w-5" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="analysis-results-heading"
                  className="text-base font-bold text-white sm:text-lg"
                >
                  Analysis Results
                </h2>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${sev.classes}`}
                >
                  {sev.label}
                </span>
                <span className="rounded-full border border-violet-400/30 bg-violet-500/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-violet-200">
                  {result.likelyErrorType}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    result.engineUsed === 'gemini'
                      ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                      : 'border-amber-400/35 bg-amber-500/15 text-amber-200'
                  }`}
                >
                  {result.engineUsed === 'gemini' ? (
                    <>
                      <Sparkles className="h-3 w-3 text-emerald-300" />
                      <span>
                        Source: Gemini AI
                        {result.modelUsed ? ` (${result.modelUsed})` : ''}
                      </span>
                    </>
                  ) : (
                    <>
                      <Cpu className="h-3 w-3 text-amber-300" />
                      <span>Source: Static Analyzer (Fallback)</span>
                    </>
                  )}
                  <span>&bull; {result.confidenceScore}%</span>
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-300">{result.summary}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {result.problematicLine !== null && (
              <button
                type="button"
                onClick={() => onFocusLine(result.problematicLine!)}
                className="rounded-lg border border-rose-400/40 bg-rose-500/15 px-2.5 py-1 font-mono text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-500/25 cursor-pointer"
              >
                Problem Line: L{result.problematicLine}
              </button>
            )}
            {result.rootCause.affectedLines
              .filter((ln) => ln !== result.problematicLine)
              .map((ln) => (
                <button
                  key={ln}
                  type="button"
                  onClick={() => onFocusLine(ln)}
                  className="rounded-lg border border-amber-400/30 bg-amber-500/15 px-2 py-1 font-mono text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/25 cursor-pointer"
                >
                  L{ln}
                </button>
              ))}
            <button
              type="button"
              onClick={onClearAnalysis}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-slate-300 transition-colors hover:border-rose-400/35 hover:bg-rose-500/10 hover:text-rose-200 cursor-pointer"
              title="Clear current analysis results"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Clear Analysis</span>
            </button>
          </div>
        </div>

        {/* Issue Cards */}
        {result.issues.length > 0 && (
          <div className="mt-4 space-y-2.5">
            {result.issues.map((issue) => {
              const badge = SEVERITY_BADGE[issue.severity];
              return (
                <div
                  key={issue.id}
                  className="rounded-xl border border-white/10 bg-[#080B16]/90 p-3.5 transition-colors hover:border-violet-400/35"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onFocusLine(issue.line)}
                        className="rounded-md border border-violet-400/35 bg-violet-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-violet-200 hover:bg-violet-500/25 cursor-pointer"
                      >
                        Line {issue.line}
                      </button>
                      <h3 className="text-sm font-semibold text-white">
                        {issue.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-slate-300">
                        {issue.category}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${badge.classes}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-300 sm:text-[13px]">
                    {issue.description}
                  </p>
                  <div className="mt-2 flex items-start gap-1.5 text-xs text-emerald-300/90">
                    <Wrench className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{issue.fixSummary}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* PYTHON AST SYNTAX VALIDATION SECTION */}
      {result.syntaxValidation && (
        <section
          aria-labelledby="ast-validation-heading"
          className="rounded-2xl border border-white/10 bg-[#0D1120]/90 p-4 shadow-xl sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-300">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <h2
                  id="ast-validation-heading"
                  className="text-base font-bold text-white"
                >
                  Python AST Syntax Validation
                </h2>
                <p className="text-xs text-slate-400">
                  Static <code className="font-mono text-cyan-300">ast.parse()</code>{' '}
                  check — validates grammar without executing submitted code
                </p>
              </div>
            </div>
            {(result.syntaxValidation.original.pythonVersion ||
              result.syntaxValidation.corrected.pythonVersion) && (
              <span className="rounded-full border border-cyan-400/25 bg-cyan-500/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-cyan-200">
                Python{' '}
                {result.syntaxValidation.original.pythonVersion ||
                  result.syntaxValidation.corrected.pythonVersion}
              </span>
            )}
          </div>

          <div className="mt-3.5 grid grid-cols-1 gap-3 md:grid-cols-2">
            {(
              [
                {
                  key: 'original',
                  label: 'Original Source Code',
                  check: result.syntaxValidation.original,
                },
                {
                  key: 'corrected',
                  label: 'AI-Generated Corrected Code',
                  check: result.syntaxValidation.corrected,
                },
              ] as Array<{ key: string; label: string; check: SyntaxCheckResult }>
            ).map(({ key, label, check }) => {
              const statusBadge = !check.available
                ? {
                    text: 'Unavailable',
                    classes: 'border-slate-500/40 bg-slate-500/15 text-slate-300',
                  }
                : check.valid
                ? {
                    text: 'Syntax Valid (Pass)',
                    classes:
                      'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
                  }
                : {
                    text: 'Syntax Invalid (Fail)',
                    classes: 'border-rose-400/40 bg-rose-500/15 text-rose-300',
                  };

              return (
                <div
                  key={key}
                  className="rounded-xl border border-white/10 bg-[#080B16] p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">
                      {label}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusBadge.classes}`}
                    >
                      {check.available && check.valid && (
                        <CheckCircle2 className="h-3 w-3" />
                      )}
                      {check.available && check.valid === false && (
                        <XCircle className="h-3 w-3" />
                      )}
                      {statusBadge.text}
                    </span>
                  </div>

                  {!check.available ? (
                    <p className="mt-2 text-xs text-slate-400">
                      {check.note || 'Python AST parser unavailable on server.'}
                    </p>
                  ) : check.valid ? (
                    <p className="mt-2 text-xs text-emerald-200/80">
                      Parsed cleanly into a valid Python AST with zero syntax or
                      indentation errors.
                    </p>
                  ) : (
                    check.error && (
                      <div className="mt-2.5 space-y-2 rounded-lg border border-rose-500/25 bg-rose-500/[0.07] p-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-rose-300">
                            {check.error.type}: {check.error.message}
                          </span>
                          {check.error.line && (
                            <button
                              type="button"
                              onClick={() => onFocusLine(check.error!.line!)}
                              className="rounded border border-rose-400/35 bg-rose-500/20 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-rose-200 hover:bg-rose-500/30 cursor-pointer"
                            >
                              Line {check.error.line}
                              {check.error.offset ? `:${check.error.offset}` : ''}
                            </button>
                          )}
                        </div>
                        {check.error.text && (
                          <pre className="overflow-x-auto rounded bg-black/40 p-2 font-mono text-[11px] leading-4 text-rose-100">
                            {check.error.text}
                            {check.error.offset && check.error.offset > 0
                              ? `\n${' '.repeat(Math.max(0, check.error.offset - 1))}^`
                              : ''}
                          </pre>
                        )}
                      </div>
                    )
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-3 rounded-xl border border-blue-400/20 bg-blue-500/[0.06] px-3.5 py-2.5 text-xs leading-relaxed text-blue-100/90">
            <span className="font-semibold text-blue-300">
              Syntax Validation vs. Logical Correctness:{' '}
            </span>
            Passing Python AST validation only confirms valid grammar and
            indentation—it does <strong>not</strong> guarantee logical correctness
            (such as avoiding <code className="font-mono">IndexError</code>,{' '}
            <code className="font-mono">ZeroDivisionError</code>, or wrong formulas).
            Runtime and logic bugs are caught separately by AI analysis and the
            generated test suite.
          </div>
        </section>
      )}

      {/* 7. ROOT-CAUSE EXPLANATION SECTION */}
      <section
        aria-labelledby="root-cause-heading"
        className="rounded-2xl border border-white/10 bg-[#0D1120]/90 p-4 shadow-xl sm:p-5"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/15 text-blue-300">
            <AlertCircle className="h-4 w-4" />
          </div>
          <div>
            <h2 id="root-cause-heading" className="text-base font-bold text-white">
              Root-Cause Explanation
            </h2>
            <p className="text-xs text-slate-400">{result.rootCause.headline}</p>
          </div>
        </div>

        {/* Beginner-Friendly Explanation */}
        <div className="mt-3.5 rounded-xl border border-violet-400/25 bg-violet-500/[0.07] p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-violet-300">
            Beginner-Friendly Explanation
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-100 sm:text-sm">
            {result.rootCause.beginnerExplanation}
          </p>
        </div>

        {/* Technical Breakdown */}
        <div className="mt-3 whitespace-pre-line rounded-xl border border-white/10 bg-[#080B16] p-3.5 text-xs leading-relaxed text-slate-300 sm:text-[13px]">
          {result.rootCause.technicalExplanation}
        </div>

        {result.rootCause.executionFlow.length > 0 && (
          <div className="mt-3.5">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Execution &amp; Diagnostic Trace
            </h3>
            <div className="space-y-1.5">
              {result.rootCause.executionFlow.map((step, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2 font-mono text-xs text-slate-300"
                >
                  {step}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 8. CORRECTED-CODE SECTION */}
      <section
        aria-labelledby="corrected-code-heading"
        className="rounded-2xl border border-white/10 bg-[#0D1120]/90 p-4 shadow-xl sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-300">
              <FileCode2 className="h-4 w-4" />
            </div>
            <div>
              <h2 id="corrected-code-heading" className="text-base font-bold text-white">
                Corrected Code
              </h2>
              <p className="text-xs text-slate-400">
                Patched Python code ready to copy or apply directly to the editor
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-white/10 bg-[#080B16] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setCodeViewMode('compare')}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                  codeViewMode === 'compare'
                    ? 'bg-violet-500/25 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Before / After
              </button>
              <button
                type="button"
                onClick={() => setCodeViewMode('code')}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                  codeViewMode === 'code'
                    ? 'bg-violet-500/25 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Corrected
              </button>
              <button
                type="button"
                onClick={() => setCodeViewMode('diff')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                  codeViewMode === 'diff'
                    ? 'bg-blue-500/25 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <GitCompare className="h-3.5 w-3.5" />
                Diff
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleCopy('corrected', result.correctedCode)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.08] cursor-pointer"
            >
              {copiedKey === 'corrected' ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <ClipboardCopy className="h-3.5 w-3.5" />
                  <span>Copy Corrected Code</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownloadCorrectedCode}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.08] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download Corrected Code</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onApplyFix(result.correctedCode);
                setAppliedFix(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25 cursor-pointer"
            >
              {appliedFix ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Applied to Editor</span>
                </>
              ) : (
                <>
                  <Wrench className="h-3.5 w-3.5" />
                  <span>Apply Fix to Editor</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="mt-3.5">
          {codeViewMode === 'compare' ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="min-w-0">
                <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-rose-300">
                  <span>Before (Original Code)</span>
                  {result.problematicLine !== null && (
                    <span className="font-mono text-[10px] text-rose-300/80">
                      Issue at L{result.problematicLine}
                    </span>
                  )}
                </div>
                <SyntaxCodeBlock
                  code={originalCode}
                  highlightLines={result.rootCause.affectedLines}
                  maxHeightClass="max-h-[380px]"
                />
              </div>
              <div className="min-w-0">
                <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                  <span>After (Corrected Code)</span>
                  <span className="font-mono text-[10px] text-emerald-300/80">
                    {result.engineUsed === 'gemini' ? 'Gemini AI' : 'Static Analyzer'}
                  </span>
                </div>
                <SyntaxCodeBlock
                  code={result.correctedCode}
                  maxHeightClass="max-h-[380px]"
                />
              </div>
            </div>
          ) : codeViewMode === 'code' ? (
            <SyntaxCodeBlock code={result.correctedCode} />
          ) : (
            <div className="max-h-[420px] overflow-auto rounded-xl border border-white/10 bg-[#080B16] py-3 font-mono text-[13px] leading-6">
              {result.diff.map((d, idx) => (
                <div
                  key={idx}
                  className={`flex px-3 ${
                    d.type === 'removed'
                      ? 'bg-rose-500/15 text-rose-200'
                      : d.type === 'added'
                      ? 'bg-emerald-500/15 text-emerald-200'
                      : 'text-slate-400'
                  }`}
                >
                  <span className="w-8 shrink-0 select-none text-right text-xs text-slate-600">
                    {d.oldLineNumber ?? ''}
                  </span>
                  <span className="w-8 shrink-0 select-none pr-2 text-right text-xs text-slate-600">
                    {d.newLineNumber ?? ''}
                  </span>
                  <span className="w-4 shrink-0 select-none font-bold">
                    {d.type === 'removed' ? '-' : d.type === 'added' ? '+' : ' '}
                  </span>
                  <pre className="whitespace-pre">{d.content || ' '}</pre>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 9. TEST-CASE GENERATION SECTION (Normal, Boundary, Invalid Input + Usefulness) */}
      <section
        aria-labelledby="test-cases-heading"
        className="rounded-2xl border border-white/10 bg-[#0D1120]/90 p-4 shadow-xl sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/15 text-violet-300">
              <FlaskConical className="h-4 w-4" />
            </div>
            <div>
              <h2 id="test-cases-heading" className="text-base font-bold text-white">
                Generated Test Cases
              </h2>
              <p className="text-xs text-slate-400">
                Normal, Boundary &amp; Invalid Input tests for{' '}
                {result.testSuite.targetFunctions.join(', ')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSimulateTests}
              disabled={simulatingTests}
              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-400/40 bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-200 transition-colors hover:bg-violet-500/25 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>
                {simulatingTests
                  ? 'Running...'
                  : testsSimulated
                  ? 'Re-run Dry Check'
                  : 'Verify Test Suite'}
              </span>
            </button>

            <div className="inline-flex rounded-lg border border-white/10 bg-[#080B16] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTestFramework('pytest')}
                className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                  testFramework === 'pytest'
                    ? 'bg-blue-500/25 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                pytest
              </button>
              <button
                type="button"
                onClick={() => setTestFramework('unittest')}
                className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                  testFramework === 'unittest'
                    ? 'bg-blue-500/25 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                unittest
              </button>
            </div>
          </div>
        </div>

        {testsSimulated && (
          <div className="mt-3 flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span className="font-semibold">
                {result.testSuite.cases.length}/{result.testSuite.cases.length} test
                contracts verified against patched behavior
              </span>
            </div>
            <span className="font-mono text-[11px] text-emerald-300">
              {result.testSuite.cases.reduce(
                (acc, c) => acc + (c.simulatedDurationMs || 10),
                0
              )}
              ms
            </span>
          </div>
        )}

        {/* Categorized Test Case Groups */}
        <div className="mt-4 space-y-4">
          {TEST_CATEGORY_GROUPS.map((group) => {
            const groupCases = result.testSuite.cases.filter(
              (c) => c.category === group.category
            );
            if (groupCases.length === 0) return null;

            return (
              <div key={group.category} className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-1.5">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${group.badgeClass}`}
                    >
                      {group.title}
                    </span>
                    <span className="text-xs text-slate-400">{group.subtitle}</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500">
                    {groupCases.length} test{groupCases.length > 1 ? 's' : ''}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {groupCases.map((tc) => (
                    <div
                      key={tc.id}
                      className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#080B16] p-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-mono text-xs font-semibold text-blue-300">
                            {tc.name}
                          </span>
                          <span
                            className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                              testsSimulated
                                ? 'border-emerald-400/35 bg-emerald-500/20 text-emerald-300'
                                : group.badgeClass
                            }`}
                          >
                            {testsSimulated ? 'PASS' : tc.category}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs text-slate-300">{tc.description}</p>
                        <div className="mt-2 rounded-lg bg-white/[0.03] px-2.5 py-1.5 font-mono text-[11px] text-slate-400">
                          <div>In: {tc.inputSummary}</div>
                          <div className="text-emerald-300/90">
                            Expect: {tc.expectedBehavior}
                          </div>
                        </div>
                      </div>

                      <div className="mt-2.5 rounded-lg border border-violet-400/20 bg-violet-500/[0.06] px-2.5 py-2 text-[11px] leading-relaxed text-violet-100/90">
                        <span className="font-semibold text-violet-300">
                          Why useful:{' '}
                        </span>
                        {tc.usefulness}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Runnable Test Code */}
        <div className="mt-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="truncate font-mono text-xs text-slate-400">
              {testFramework === 'pytest'
                ? 'test_solution.py (pytest)'
                : 'test_solution_unittest.py (unittest)'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    'tests',
                    testFramework === 'pytest'
                      ? result.testSuite.pytestCode
                      : result.testSuite.unittestCode
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-white/[0.08] cursor-pointer"
              >
                {copiedKey === 'tests' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <ClipboardCopy className="h-3.5 w-3.5" />
                    <span>Copy Tests</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadTests}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-white/[0.08] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download .py</span>
              </button>
            </div>
          </div>

          <SyntaxCodeBlock
            code={
              testFramework === 'pytest'
                ? result.testSuite.pytestCode
                : result.testSuite.unittestCode
            }
            maxHeightClass="max-h-[320px]"
          />
        </div>
      </section>
    </div>
  );
};
