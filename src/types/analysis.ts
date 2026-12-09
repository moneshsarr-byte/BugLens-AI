export type SupportedLanguage = 'python';

export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'clean';

export type IssueCategory =
  | 'Syntax Error'
  | 'Runtime Error'
  | 'Logic Bug'
  | 'Type Mismatch'
  | 'Edge Case'
  | 'Best Practice';

export type TestCaseCategory = 'Normal' | 'Boundary' | 'Invalid Input';

export interface CodeIssue {
  id: string;
  title: string;
  category: IssueCategory;
  severity: Exclude<Severity, 'clean'>;
  line: number;
  column?: number;
  snippet: string;
  description: string;
  fixSummary: string;
  beginnerAnalogy: string;
  beginnerTip: string;
  learning?: {
    whatWentWrong: string;
    whyItHappened: string;
    howToFix: string;
    howToAvoid: string;
    shortExample: {
      before: string;
      after: string;
    };
  };
}

export interface DiffLine {
  type: 'unchanged' | 'removed' | 'added';
  oldLineNumber?: number;
  newLineNumber?: number;
  content: string;
}

export interface GeneratedTestCase {
  id: string;
  name: string;
  category: TestCaseCategory;
  description: string;
  inputSummary: string;
  expectedBehavior: string;
  usefulness: string;
  assertionCode: string;
  simulatedStatus?: 'passed' | 'warning';
  simulatedDurationMs?: number;
}

export interface BeginnerGuide {
  summaryInPlainEnglish: string;
  mentalModelTitle: string;
  mentalModelExplanation: string;
  stepByStepWalkthrough: string[];
  commonMistake: {
    label: string;
    code: string;
  };
  pythonicWay: {
    label: string;
    code: string;
  };
  quickCheck: {
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  };
}

export interface TracebackInfo {
  errorType: string;
  errorMessage: string;
  line?: number;
  symbol?: string;
  raw: string;
}

export interface SyntaxErrorDetail {
  type: string;
  message: string;
  line?: number | null;
  offset?: number | null;
  text?: string;
}

export interface SyntaxCheckResult {
  available: boolean;
  valid: boolean | null;
  pythonVersion?: string;
  error?: SyntaxErrorDetail | null;
  note?: string;
}

export interface SyntaxValidationReport {
  original: SyntaxCheckResult;
  corrected: SyntaxCheckResult;
}

export interface AnalysisResult {
  id: string;
  timestamp: number;
  language: SupportedLanguage;
  engineUsed: 'gemini' | 'built-in';
  modelUsed?: string;
  status: 'issues_found' | 'clean';
  overallSeverity: Severity;
  likelyErrorType: string;
  problematicLine: number | null;
  summary: string;
  confidenceScore: number;
  parsedTraceback?: TracebackInfo;
  syntaxValidation?: SyntaxValidationReport;
  issues: CodeIssue[];
  rootCause: {
    headline: string;
    beginnerExplanation: string;
    technicalExplanation: string;
    executionFlow: string[];
    affectedLines: number[];
  };
  correctedCode: string;
  diff: DiffLine[];
  testSuite: {
    targetFunctions: string[];
    cases: GeneratedTestCase[];
    pytestCode: string;
    unittestCode: string;
  };
  beginnerGuide: BeginnerGuide;
}

export interface CodePreset {
  id: string;
  title: string;
  badge: string;
  difficulty: 'Beginner' | 'Intermediate';
  language: SupportedLanguage;
  description: string;
  code: string;
  errorMessage: string;
}

export interface ServerHealth {
  ok: boolean;
  geminiConfigured: boolean;
  model: string;
}

export interface AnalysisHistoryEntry {
  id: string;
  timestamp: number;
  sourceCode: string;
  errorMessage: string;
  result: AnalysisResult;
  warning?: string | null;
}
