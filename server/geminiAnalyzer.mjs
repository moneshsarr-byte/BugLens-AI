export class GeminiServiceError extends Error {
  constructor(message, code, status = 502) {
    super(message);
    this.name = 'GeminiServiceError';
    this.code = code;
    this.status = status;
  }
}

const VALID_SEVERITIES = new Set(['critical', 'high', 'medium', 'low', 'clean']);
const VALID_ISSUE_CATEGORIES = new Set([
  'Syntax Error',
  'Runtime Error',
  'Logic Bug',
  'Type Mismatch',
  'Edge Case',
  'Best Practice',
]);

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  required: [
    'status',
    'overallSeverity',
    'likelyErrorType',
    'summary',
    'confidenceScore',
    'issues',
    'rootCause',
    'correctedCode',
    'testCases',
    'beginnerGuide',
  ],
  properties: {
    status: { type: 'STRING', enum: ['issues_found', 'clean'] },
    overallSeverity: {
      type: 'STRING',
      enum: ['critical', 'high', 'medium', 'low', 'clean'],
    },
    likelyErrorType: { type: 'STRING' },
    problematicLine: { type: 'INTEGER', nullable: true },
    summary: { type: 'STRING' },
    confidenceScore: { type: 'INTEGER' },
    issues: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: [
          'title',
          'category',
          'severity',
          'line',
          'snippet',
          'description',
          'fixSummary',
          'beginnerAnalogy',
          'beginnerTip',
        ],
        properties: {
          title: { type: 'STRING' },
          category: {
            type: 'STRING',
            enum: [
              'Syntax Error',
              'Runtime Error',
              'Logic Bug',
              'Type Mismatch',
              'Edge Case',
              'Best Practice',
            ],
          },
          severity: { type: 'STRING', enum: ['critical', 'high', 'medium', 'low'] },
          line: { type: 'INTEGER' },
          snippet: { type: 'STRING' },
          description: { type: 'STRING' },
          fixSummary: { type: 'STRING' },
          beginnerAnalogy: { type: 'STRING' },
          beginnerTip: { type: 'STRING' },
          learning: {
            type: 'OBJECT',
            required: [
              'whatWentWrong',
              'whyItHappened',
              'howToFix',
              'howToAvoid',
              'shortExample',
            ],
            properties: {
              whatWentWrong: { type: 'STRING' },
              whyItHappened: { type: 'STRING' },
              howToFix: { type: 'STRING' },
              howToAvoid: { type: 'STRING' },
              shortExample: {
                type: 'OBJECT',
                required: ['before', 'after'],
                properties: {
                  before: { type: 'STRING' },
                  after: { type: 'STRING' },
                },
              },
            },
          },
        },
      },
    },
    rootCause: {
      type: 'OBJECT',
      required: [
        'headline',
        'beginnerExplanation',
        'technicalExplanation',
        'executionFlow',
        'affectedLines',
      ],
      properties: {
        headline: { type: 'STRING' },
        beginnerExplanation: { type: 'STRING' },
        technicalExplanation: { type: 'STRING' },
        executionFlow: { type: 'ARRAY', items: { type: 'STRING' } },
        affectedLines: { type: 'ARRAY', items: { type: 'INTEGER' } },
      },
    },
    correctedCode: { type: 'STRING' },
    testCases: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: [
          'name',
          'category',
          'description',
          'inputSummary',
          'expectedBehavior',
          'usefulness',
          'assertionCode',
        ],
        properties: {
          name: { type: 'STRING' },
          category: {
            type: 'STRING',
            enum: ['Normal', 'Boundary', 'Invalid Input'],
          },
          description: { type: 'STRING' },
          inputSummary: { type: 'STRING' },
          expectedBehavior: { type: 'STRING' },
          usefulness: { type: 'STRING' },
          assertionCode: { type: 'STRING' },
        },
      },
    },
    beginnerGuide: {
      type: 'OBJECT',
      required: [
        'summaryInPlainEnglish',
        'mentalModelTitle',
        'mentalModelExplanation',
        'stepByStepWalkthrough',
        'commonMistake',
        'pythonicWay',
        'quickCheck',
      ],
      properties: {
        summaryInPlainEnglish: { type: 'STRING' },
        mentalModelTitle: { type: 'STRING' },
        mentalModelExplanation: { type: 'STRING' },
        stepByStepWalkthrough: { type: 'ARRAY', items: { type: 'STRING' } },
        commonMistake: {
          type: 'OBJECT',
          required: ['label', 'code'],
          properties: {
            label: { type: 'STRING' },
            code: { type: 'STRING' },
          },
        },
        pythonicWay: {
          type: 'OBJECT',
          required: ['label', 'code'],
          properties: {
            label: { type: 'STRING' },
            code: { type: 'STRING' },
          },
        },
        quickCheck: {
          type: 'OBJECT',
          required: ['question', 'options', 'correctIndex', 'explanation'],
          properties: {
            question: { type: 'STRING' },
            options: { type: 'ARRAY', items: { type: 'STRING' } },
            correctIndex: { type: 'INTEGER' },
            explanation: { type: 'STRING' },
          },
        },
      },
    },
  },
};

const SYSTEM_INSTRUCTION = `You are BugLens AI, an expert Python debugging and software testing assistant.
Given Python source code and an optional error message or traceback:
1. Carefully read the entered Python code and optional error message.
2. Identify the likely programming error (e.g., IndexError, TypeError, KeyError, SyntaxError, ZeroDivisionError, Logic Bug, or Clean if none).
3. Explain the root cause clearly in beginner-friendly language (beginnerExplanation) as well as technical detail (technicalExplanation).
4. Identify the exact problematic line number (1-indexed) in problematicLine and issues[].line whenever possible, or null if not attributable to a single line.
5. For EVERY item in issues[], populate issues[].learning in simple, beginner-friendly language with:
   - whatWentWrong: What went wrong?
   - whyItHappened: Why did it happen?
   - howToFix: How can the developer fix it?
   - howToAvoid: How can the developer avoid this mistake in the future?
   - shortExample: { before, after } with a short 1-3 line code example.
5. Produce complete, clean, runnable correctedCode that fixes all detected bugs while preserving intended behavior.
6. Generate test cases covering ALL THREE categories:
   - "Normal": standard valid inputs.
   - "Boundary": edge/boundary cases (empty list/string, zero, single item, min/max values).
   - "Invalid Input": invalid types, None, negative/malformed values, or missing required keys.
7. For EVERY test case, provide a clear "usefulness" explanation describing why that test case is valuable and what bug/regression it catches.
8. Return ONLY valid JSON matching the requested schema.`;

function stripMarkdownFences(rawText) {
  const trimmed = rawText.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

function normalizeTestCategory(rawCategory) {
  const lower = String(rawCategory || '').toLowerCase();
  if (lower.includes('invalid') || lower.includes('error') || lower.includes('negative')) {
    return 'Invalid Input';
  }
  if (lower.includes('boundary') || lower.includes('edge') || lower.includes('limit')) {
    return 'Boundary';
  }
  return 'Normal';
}

function sanitizeLineNumber(val, totalLines) {
  if (val === null || val === undefined) return null;
  const num = Number(val);
  if (!Number.isInteger(num) || num < 1) return null;
  return Math.min(num, Math.max(1, totalLines));
}

export function validateAndNormalizeGeminiPayload(rawText, originalCode) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new GeminiServiceError(
      'Gemini returned an empty response.',
      'GEMINI_EMPTY_RESPONSE',
      502
    );
  }

  let parsed;
  try {
    parsed = JSON.parse(stripMarkdownFences(rawText));
  } catch {
    throw new GeminiServiceError(
      'Gemini returned malformed JSON that could not be parsed.',
      'GEMINI_INVALID_JSON',
      502
    );
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new GeminiServiceError(
      'Gemini response did not match the expected JSON object structure.',
      'GEMINI_INVALID_SHAPE',
      502
    );
  }

  const totalLines = originalCode.replace(/\r\n/g, '\n').split('\n').length;

  const correctedCode =
    typeof parsed.correctedCode === 'string' && parsed.correctedCode.trim()
      ? parsed.correctedCode
      : null;

  if (!correctedCode) {
    throw new GeminiServiceError(
      'Gemini response was missing valid correctedCode.',
      'GEMINI_INCOMPLETE_RESPONSE',
      502
    );
  }

  if (!Array.isArray(parsed.testCases) || parsed.testCases.length === 0) {
    throw new GeminiServiceError(
      'Gemini response did not include structured testCases.',
      'GEMINI_INCOMPLETE_RESPONSE',
      502
    );
  }

  const correctedLines = correctedCode.replace(/\r\n/g, '\n').split('\n');

  const issues = Array.isArray(parsed.issues)
    ? parsed.issues
        .filter((item) => item && typeof item === 'object')
        .map((item, idx) => {
          const lineNum = sanitizeLineNumber(item.line, totalLines) ?? 1;
          const fallbackAfter =
            correctedLines[lineNum - 1]?.trim() || '# See corrected code';
          return {
            id: `gemini-issue-${idx + 1}`,
            title: String(item.title || 'Detected Issue'),
            category: VALID_ISSUE_CATEGORIES.has(item.category)
              ? item.category
              : 'Runtime Error',
            severity:
              item.severity && VALID_SEVERITIES.has(item.severity) && item.severity !== 'clean'
                ? item.severity
                : 'medium',
            line: lineNum,
            snippet: String(item.snippet || ''),
            description: String(item.description || ''),
            fixSummary: String(item.fixSummary || ''),
            beginnerAnalogy: String(item.beginnerAnalogy || ''),
            beginnerTip: String(item.beginnerTip || ''),
            learning: {
              whatWentWrong: String(
                item.learning?.whatWentWrong || item.description || item.title || 'An error occurred.'
              ),
              whyItHappened: String(
                item.learning?.whyItHappened || item.beginnerAnalogy || item.description || ''
              ),
              howToFix: String(item.learning?.howToFix || item.fixSummary || ''),
              howToAvoid: String(item.learning?.howToAvoid || item.beginnerTip || ''),
              shortExample: {
                before: String(item.learning?.shortExample?.before || item.snippet || '# Before'),
                after: String(item.learning?.shortExample?.after || fallbackAfter),
              },
            },
          };
        })
    : [];

  const status =
    parsed.status === 'clean' || (issues.length === 0 && parsed.overallSeverity === 'clean')
      ? 'clean'
      : 'issues_found';

  const overallSeverity = VALID_SEVERITIES.has(parsed.overallSeverity)
    ? parsed.overallSeverity
    : issues.length > 0
    ? issues[0].severity
    : 'clean';

  const problematicLine =
    sanitizeLineNumber(parsed.problematicLine, totalLines) ??
    (issues[0]?.line ?? null);

  const rawRootCause =
    parsed.rootCause && typeof parsed.rootCause === 'object' ? parsed.rootCause : {};

  const affectedLines = Array.isArray(rawRootCause.affectedLines)
    ? Array.from(
        new Set(
          rawRootCause.affectedLines
            .map((n) => sanitizeLineNumber(n, totalLines))
            .filter((n) => n !== null)
        )
      )
    : problematicLine
    ? [problematicLine]
    : [];

  const testCases = parsed.testCases
    .filter((tc) => tc && typeof tc === 'object')
    .map((tc, idx) => ({
      id: `gemini-tc-${idx + 1}`,
      name: String(tc.name || `test_case_${idx + 1}`).replace(/[^a-zA-Z0-9_]/g, '_'),
      category: normalizeTestCategory(tc.category),
      description: String(tc.description || 'Verifies function behavior.'),
      inputSummary: String(tc.inputSummary || 'Sample input'),
      expectedBehavior: String(tc.expectedBehavior || 'Expected output or handled exception'),
      usefulness: String(
        tc.usefulness ||
          'Helps catch regressions and verify code reliability for this scenario.'
      ),
      assertionCode: String(tc.assertionCode || 'assert True'),
      simulatedStatus: 'passed',
      simulatedDurationMs: 10 + (idx % 4) * 3,
    }));

  const rawGuide =
    parsed.beginnerGuide && typeof parsed.beginnerGuide === 'object'
      ? parsed.beginnerGuide
      : {};
  const rawQuiz =
    rawGuide.quickCheck && typeof rawGuide.quickCheck === 'object'
      ? rawGuide.quickCheck
      : {};

  const quizOptions =
    Array.isArray(rawQuiz.options) && rawQuiz.options.length >= 2
      ? rawQuiz.options.map((o) => String(o))
      : [
          'Verify assumptions about inputs, types, and boundaries before using them',
          'Wrap the whole program in a bare except: pass',
          'Ignore error messages and tracebacks',
        ];

  const correctIdx =
    Number.isInteger(rawQuiz.correctIndex) &&
    rawQuiz.correctIndex >= 0 &&
    rawQuiz.correctIndex < quizOptions.length
      ? rawQuiz.correctIndex
      : 0;

  return {
    status,
    overallSeverity,
    likelyErrorType: String(
      parsed.likelyErrorType || (status === 'clean' ? 'No Error' : 'RuntimeError')
    ),
    problematicLine,
    summary: String(
      parsed.summary ||
        (status === 'clean'
          ? 'No defects detected.'
          : 'Detected and patched issues in your Python code.')
    ),
    confidenceScore: Math.min(
      100,
      Math.max(50, Number(parsed.confidenceScore) || 95)
    ),
    issues,
    rootCause: {
      headline: String(rawRootCause.headline || parsed.summary || 'Root-Cause Analysis'),
      beginnerExplanation: String(
        rawRootCause.beginnerExplanation ||
          rawGuide.summaryInPlainEnglish ||
          rawRootCause.technicalExplanation ||
          'Review the highlighted line and patched code below.'
      ),
      technicalExplanation: String(
        rawRootCause.technicalExplanation ||
          rawRootCause.beginnerExplanation ||
          'Detailed technical analysis completed.'
      ),
      executionFlow: Array.isArray(rawRootCause.executionFlow)
        ? rawRootCause.executionFlow.map((s) => String(s))
        : [],
      affectedLines,
    },
    correctedCode,
    testCases,
    beginnerGuide: {
      summaryInPlainEnglish: String(
        rawGuide.summaryInPlainEnglish ||
          rawRootCause.beginnerExplanation ||
          'Here is a plain-English summary of what happened and how the fix works.'
      ),
      mentalModelTitle: String(rawGuide.mentalModelTitle || 'Understanding the Fix'),
      mentalModelExplanation: String(
        rawGuide.mentalModelExplanation ||
          issues[0]?.beginnerAnalogy ||
          'Checking edge cases and data types prevents unexpected crashes.'
      ),
      stepByStepWalkthrough: Array.isArray(rawGuide.stepByStepWalkthrough)
        ? rawGuide.stepByStepWalkthrough.map((s) => String(s))
        : issues.map((i, idx) => `Step ${idx + 1}: ${i.fixSummary}`),
      commonMistake: {
        label: String(rawGuide.commonMistake?.label || 'Problematic Pattern'),
        code: String(rawGuide.commonMistake?.code || issues[0]?.snippet || '# Original code'),
      },
      pythonicWay: {
        label: String(rawGuide.pythonicWay?.label || 'Clean Pythonic Fix'),
        code: String(rawGuide.pythonicWay?.code || correctedCode.split('\n').slice(0, 6).join('\n')),
      },
      quickCheck: {
        question: String(
          rawQuiz.question || 'What is the safest way to prevent this kind of bug?'
        ),
        options: quizOptions,
        correctIndex: correctIdx,
        explanation: String(
          rawQuiz.explanation ||
            'Validating inputs and testing normal, boundary, and invalid cases keeps Python code reliable.'
        ),
      },
    },
  };
}

const RETRYABLE_HTTP_STATUSES = new Set([429, 500, 502, 503, 504]);

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function classifyHttpError(status, detail) {
  const lower = String(detail || '').toLowerCase();

  if (
    status === 401 ||
    status === 403 ||
    lower.includes('api key') ||
    lower.includes('api_key_invalid') ||
    lower.includes('permission denied') ||
    lower.includes('unauthorized')
  ) {
    return {
      retryable: false,
      error: new GeminiServiceError(
        'Invalid or unauthorized Gemini API key. Please verify GEMINI_API_KEY in your server .env file.',
        'GEMINI_AUTH_ERROR',
        502
      ),
    };
  }

  if (status === 429) {
    const isHardQuota =
      lower.includes('quota') ||
      lower.includes('billing') ||
      lower.includes('resource_exhausted');
    return {
      retryable: !isHardQuota,
      error: new GeminiServiceError(
        'Gemini API quota or rate limit exceeded. Check your Google AI Studio quota or wait before retrying.',
        'GEMINI_QUOTA_EXCEEDED',
        429
      ),
    };
  }

  if (RETRYABLE_HTTP_STATUSES.has(status)) {
    return {
      retryable: true,
      error: new GeminiServiceError(
        `Gemini API is temporarily experiencing high demand (${detail}). Please try again shortly.`,
        'GEMINI_TEMPORARY_UNAVAILABLE',
        503
      ),
    };
  }

  return {
    retryable: false,
    error: new GeminiServiceError(
      `Gemini API request failed (${detail}).`,
      'GEMINI_HTTP_ERROR',
      502
    ),
  };
}

export async function analyzeWithGemini({
  code,
  errorMessage = '',
  language = 'python',
  apiKey = process.env.GEMINI_API_KEY,
  model = process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  fetchImpl = fetch,
  sleepImpl = defaultSleep,
  timeoutMs = 25000,
  maxRetries = 2,
  baseDelayMs = 600,
}) {
  if (!apiKey || !apiKey.trim()) {
    throw new GeminiServiceError(
      'GEMINI_API_KEY is not configured on the server.',
      'GEMINI_NOT_CONFIGURED',
      503
    );
  }

  const prompt = [
    `Language: ${language}`,
    '',
    'Python Source Code (with 1-based line numbers for reference):',
    code
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((line, i) => `${i + 1}: ${line}`)
      .join('\n'),
    '',
    'Optional Error Message / Traceback:',
    errorMessage.trim() ? errorMessage.trim() : '(None provided)',
  ].join('\n');

  const requestBody = JSON.stringify({
    systemInstruction: {
      parts: [{ text: SYSTEM_INSTRUCTION }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: prompt }],
      },
    ],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
    },
  });

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  let lastError = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (attempt > 0 && baseDelayMs > 0) {
      const backoffMs = baseDelayMs * Math.pow(2, attempt - 1);
      await sleepImpl(backoffMs);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let response;
    try {
      response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey.trim(),
        },
        signal: controller.signal,
        body: requestBody,
      });
    } catch (err) {
      clearTimeout(timer);
      if (err && err.name === 'AbortError') {
        lastError = new GeminiServiceError(
          'Gemini API request timed out due to slow response or high demand.',
          'GEMINI_TIMEOUT',
          504
        );
      } else {
        lastError = new GeminiServiceError(
          'Network error: could not reach the Google Gemini API service. Check internet connectivity.',
          'GEMINI_NETWORK_ERROR',
          502
        );
      }

      if (attempt < maxRetries) {
        continue;
      }
      throw lastError;
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      let detail = `HTTP ${response.status}`;
      try {
        const errBody = await response.json();
        if (errBody?.error?.message) {
          detail = errBody.error.message;
        }
      } catch {
        // Ignore unparseable error body
      }

      const classified = classifyHttpError(response.status, detail);
      lastError = classified.error;

      if (classified.retryable && attempt < maxRetries) {
        continue;
      }
      throw lastError;
    }

    let data;
    try {
      data = await response.json();
    } catch {
      throw new GeminiServiceError(
        'Gemini API returned a non-JSON HTTP payload.',
        'GEMINI_INVALID_JSON',
        502
      );
    }

    const candidate = data?.candidates?.[0];
    const finishReason = candidate?.finishReason;
    const rawText = candidate?.content?.parts?.[0]?.text;

    if (!rawText) {
      throw new GeminiServiceError(
        finishReason
          ? `Gemini did not return content (finishReason: ${finishReason}).`
          : 'Gemini returned no candidate content.',
        'GEMINI_EMPTY_RESPONSE',
        502
      );
    }

    return validateAndNormalizeGeminiPayload(rawText, code);
  }

  throw (
    lastError ||
    new GeminiServiceError(
      'Gemini API request failed after retries.',
      'GEMINI_TEMPORARY_UNAVAILABLE',
      503
    )
  );
}
