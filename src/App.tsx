import { useCallback, useEffect, useRef, useState } from 'react';
import { CodeEditorPanel } from './components/CodeEditorPanel';
import { Header } from './components/Header';
import { HistoryPanel } from './components/HistoryPanel';
import { LearningModePanel } from './components/LearningModePanel';
import { ResultsPanel } from './components/ResultsPanel';
import { CODE_PRESETS } from './data/presets';
import { fetchServerHealth, runAnalysis } from './engine/llmClient';
import {
  AnalysisHistoryEntry,
  AnalysisResult,
  CodePreset,
  ServerHealth,
  SupportedLanguage,
} from './types/analysis';

function loadStoredBeginnerMode(): boolean {
  try {
    const raw = localStorage.getItem('buglens_beginner_mode');
    if (raw !== null) return raw === 'true';
  } catch {
    // Ignore storage access errors
  }
  return true;
}

export function App() {
  const initialPreset = CODE_PRESETS[0];

  const [language, setLanguage] = useState<SupportedLanguage>('python');
  const [code, setCode] = useState<string>(initialPreset.code);
  const [errorMessage, setErrorMessage] = useState<string>(
    initialPreset.errorMessage
  );
  const [beginnerMode, setBeginnerMode] = useState<boolean>(loadStoredBeginnerMode);
  const [serverHealth, setServerHealth] = useState<ServerHealth>({
    ok: true,
    geminiConfigured: false,
    model: 'gemini-2.5-flash',
  });

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [analyzedSourceCode, setAnalyzedSourceCode] = useState<string>(
    initialPreset.code
  );
  const [engineWarning, setEngineWarning] = useState<string | null>(null);
  const [focusedLine, setFocusedLine] = useState<number | null>(null);
  const [history, setHistory] = useState<AnalysisHistoryEntry[]>([]);

  const resultsRef = useRef<HTMLDivElement>(null);

  const executeAnalysis = useCallback(
    async (
      targetCode: string,
      targetError: string,
      targetLang: SupportedLanguage = 'python',
      scrollOnMobile = false
    ) => {
      if (!targetCode.trim()) return;
      setIsAnalyzing(true);
      setEngineWarning(null);
      setFocusedLine(null);

      const { result: nextResult, warning } = await runAnalysis(
        targetCode,
        targetError,
        targetLang
      );

      setResult(nextResult);
      setAnalyzedSourceCode(targetCode);
      setEngineWarning(warning ?? null);
      setIsAnalyzing(false);

      setHistory((prev) => [
        {
          id: `hist-${nextResult.id}`,
          timestamp: nextResult.timestamp,
          sourceCode: targetCode,
          errorMessage: targetError,
          result: nextResult,
          warning: warning ?? null,
        },
        ...prev.slice(0, 19),
      ]);

      if (scrollOnMobile && window.innerWidth < 1024 && resultsRef.current) {
        resultsRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    []
  );

  useEffect(() => {
    void fetchServerHealth().then(setServerHealth);
    void executeAnalysis(
      initialPreset.code,
      initialPreset.errorMessage,
      initialPreset.language,
      false
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleToggleBeginnerMode = () => {
    setBeginnerMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('buglens_beginner_mode', String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleSelectPreset = (preset: CodePreset) => {
    setLanguage(preset.language);
    setCode(preset.code);
    setErrorMessage(preset.errorMessage);
    setFocusedLine(null);
    void executeAnalysis(preset.code, preset.errorMessage, preset.language, false);
  };

  const handleApplyFix = (correctedCode: string) => {
    setCode(correctedCode);
    setErrorMessage('');
    setFocusedLine(null);
    void executeAnalysis(correctedCode, '', language, false);
  };

  const handleClearAnalysis = () => {
    setResult(null);
    setEngineWarning(null);
    setFocusedLine(null);
  };

  const handleSelectHistory = (entry: AnalysisHistoryEntry) => {
    setCode(entry.sourceCode);
    setErrorMessage(entry.errorMessage);
    setAnalyzedSourceCode(entry.sourceCode);
    setResult(entry.result);
    setEngineWarning(entry.warning ?? null);
    setFocusedLine(null);
  };

  const highlightedLines = result?.rootCause.affectedLines ?? [];

  return (
    <div className="min-h-screen flex flex-col text-slate-100">
      <Header
        beginnerMode={beginnerMode}
        onToggleBeginnerMode={handleToggleBeginnerMode}
        serverHealth={serverHealth}
      />

      <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Left Column: Code Editor + Error Input + Analyse & Fix + Session History */}
          <div className="flex flex-col gap-5 lg:col-span-5 lg:sticky lg:top-20">
            <CodeEditorPanel
              language={language}
              onLanguageChange={setLanguage}
              code={code}
              onCodeChange={setCode}
              errorMessage={errorMessage}
              onErrorMessageChange={setErrorMessage}
              highlightedLines={highlightedLines}
              focusedLine={focusedLine}
              isAnalyzing={isAnalyzing}
              onAnalyze={() =>
                void executeAnalysis(code, errorMessage, language, true)
              }
              onSelectPreset={handleSelectPreset}
            />

            <HistoryPanel
              entries={history}
              activeId={result?.id ?? null}
              onSelect={handleSelectHistory}
              onClearHistory={() => setHistory([])}
            />
          </div>

          {/* Right Column: Analysis Results, AST Validation, Root Cause, Before/After Corrected Code, Categorized Tests */}
          <div ref={resultsRef} className="lg:col-span-7">
            <ResultsPanel
              result={result}
              originalCode={analyzedSourceCode}
              isAnalyzing={isAnalyzing}
              onFocusLine={(line) => setFocusedLine(line)}
              onApplyFix={handleApplyFix}
              onClearAnalysis={handleClearAnalysis}
              engineWarning={engineWarning}
            />
          </div>
        </div>

        {/* Separate Beginner Learning Mode Panel */}
        <div className="mt-6">
          <LearningModePanel
            result={result}
            isAnalyzing={isAnalyzing}
            beginnerMode={beginnerMode}
            onToggleBeginnerMode={handleToggleBeginnerMode}
            onFocusLine={(line) => setFocusedLine(line)}
          />
        </div>
      </main>

      <footer className="border-t border-white/10 bg-[#070913]/80 py-4 text-center text-xs text-slate-500">
        BugLens AI &bull; Server-side Google Gemini integration, Python AST syntax
        validation, and Normal / Boundary / Invalid Input test generation.
      </footer>
    </div>
  );
}

export default App;
