import {
  AnalysisResult,
  ServerHealth,
  SupportedLanguage,
  SyntaxValidationReport,
} from '../types/analysis';
import { computeLineDiff } from './diff';
import { analyzePythonCode } from './pythonAnalyzer';
import { formatTestCodeFromCases } from './testGenerator';
import { parsePythonTraceback } from './tracebackParser';

export async function fetchServerHealth(): Promise<ServerHealth> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) {
      return { ok: false, geminiConfigured: false, model: 'unavailable' };
    }
    const json = await res.json();
    return {
      ok: Boolean(json?.ok),
      geminiConfigured: Boolean(json?.geminiConfigured),
      model: String(json?.model || 'gemini-2.5-flash'),
    };
  } catch {
    return { ok: false, geminiConfigured: false, model: 'offline' };
  }
}

async function fetchSyntaxValidationFallback(
  originalCode: string,
  correctedCode: string
): Promise<SyntaxValidationReport | undefined> {
  try {
    const res = await fetch('/api/validate-syntax', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ originalCode, correctedCode }),
    });
    if (!res.ok) return undefined;
    const json = await res.json();
    return json?.syntaxValidation as SyntaxValidationReport | undefined;
  } catch {
    return undefined;
  }
}

function formatFallbackWarning(code: string | undefined, serverMessage: string): string {
  switch (code) {
    case 'GEMINI_QUOTA_EXCEEDED':
      return `Gemini Quota Exceeded: ${serverMessage} Displaying Built-in Static Analyzer results instead.`;
    case 'GEMINI_AUTH_ERROR':
      return `Invalid Gemini API Key: ${serverMessage} Displaying Built-in Static Analyzer results instead.`;
    case 'GEMINI_NETWORK_ERROR':
      return `Network Error: ${serverMessage} Displaying Built-in Static Analyzer results instead.`;
    case 'GEMINI_TIMEOUT':
    case 'GEMINI_TEMPORARY_UNAVAILABLE':
      return `Gemini Temporarily Unavailable (after automatic retries): ${serverMessage} Displaying Built-in Static Analyzer results instead.`;
    case 'GEMINI_NOT_CONFIGURED':
      return `Gemini API Key Not Configured on Server: ${serverMessage} Displaying Built-in Static Analyzer results instead.`;
    default:
      return `${serverMessage} Displaying Built-in Static Analyzer results instead.`;
  }
}

export async function runAnalysis(
  sourceCode: string,
  errorMessage: string,
  language: SupportedLanguage = 'python'
): Promise<{ result: AnalysisResult; warning?: string }> {
  const fallback = analyzePythonCode(sourceCode, errorMessage);

  try {
    const response = await fetch('/api/analyze', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        code: sourceCode,
        errorMessage,
        language,
      }),
    });

    let payload: Record<string, unknown>;
    try {
      payload = await response.json();
    } catch {
      const syntaxValidation = await fetchSyntaxValidationFallback(
        sourceCode,
        fallback.correctedCode
      );
      return {
        result: { ...fallback, syntaxValidation },
        warning:
          'Server returned an invalid non-JSON response. Displaying Built-in Static Analyzer results instead.',
      };
    }

    if (!response.ok || !payload?.ok || !payload?.data) {
      const serverCode =
        typeof payload?.code === 'string' ? payload.code : undefined;
      const serverMessage =
        typeof payload?.message === 'string' && payload.message.trim()
          ? payload.message
          : `Server returned HTTP ${response.status}.`;
      const syntaxValidation = await fetchSyntaxValidationFallback(
        sourceCode,
        fallback.correctedCode
      );
      return {
        result: { ...fallback, syntaxValidation },
        warning: formatFallbackWarning(serverCode, serverMessage),
      };
    }

    const data = payload.data as Record<string, unknown>;
    const correctedCode =
      typeof data.correctedCode === 'string' && data.correctedCode.trim()
        ? data.correctedCode
        : fallback.correctedCode;

    const geminiCases = Array.isArray(data.testCases)
      ? (data.testCases as AnalysisResult['testSuite']['cases'])
      : fallback.testSuite.cases;

    // Ensure all three required categories (Normal, Boundary, Invalid Input) are always present
    const presentCategories = new Set(geminiCases.map((c) => c.category));
    const supplementedCases = [...geminiCases];
    for (const requiredCategory of ['Normal', 'Boundary', 'Invalid Input'] as const) {
      if (!presentCategories.has(requiredCategory)) {
        const fallbackForCategory = fallback.testSuite.cases.filter(
          (c) => c.category === requiredCategory
        );
        supplementedCases.push(...fallbackForCategory);
      }
    }
    const rawCases = supplementedCases;

    const formattedTests = formatTestCodeFromCases(correctedCode, rawCases);

    const result: AnalysisResult = {
      id: `analysis-${Date.now()}`,
      timestamp: Date.now(),
      language,
      engineUsed: 'gemini',
      modelUsed: typeof payload.model === 'string' ? payload.model : undefined,
      status:
        data.status === 'clean' || data.status === 'issues_found'
          ? data.status
          : fallback.status,
      overallSeverity:
        (data.overallSeverity as AnalysisResult['overallSeverity']) ||
        fallback.overallSeverity,
      likelyErrorType:
        typeof data.likelyErrorType === 'string'
          ? data.likelyErrorType
          : fallback.likelyErrorType,
      problematicLine:
        typeof data.problematicLine === 'number' || data.problematicLine === null
          ? data.problematicLine
          : fallback.problematicLine,
      summary:
        typeof data.summary === 'string' ? data.summary : fallback.summary,
      confidenceScore:
        typeof data.confidenceScore === 'number' ? data.confidenceScore : 95,
      parsedTraceback: parsePythonTraceback(errorMessage),
      syntaxValidation:
        (payload.syntaxValidation as SyntaxValidationReport | undefined) ??
        (await fetchSyntaxValidationFallback(sourceCode, correctedCode)),
      issues: Array.isArray(data.issues)
        ? (data.issues as AnalysisResult['issues'])
        : fallback.issues,
      rootCause:
        data.rootCause && typeof data.rootCause === 'object'
          ? (data.rootCause as AnalysisResult['rootCause'])
          : fallback.rootCause,
      correctedCode,
      diff: computeLineDiff(sourceCode.replace(/\r\n/g, '\n'), correctedCode),
      testSuite: {
        ...formattedTests,
        cases: rawCases,
      },
      beginnerGuide:
        data.beginnerGuide && typeof data.beginnerGuide === 'object'
          ? (data.beginnerGuide as AnalysisResult['beginnerGuide'])
          : fallback.beginnerGuide,
    };

    return { result };
  } catch {
    const syntaxValidation = await fetchSyntaxValidationFallback(
      sourceCode,
      fallback.correctedCode
    );
    return {
      result: { ...fallback, syntaxValidation },
      warning:
        'Network Error: Could not reach the BugLens AI backend server. Displaying Built-in Static Analyzer results instead.',
    };
  }
}
