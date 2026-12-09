import { describe, expect, it, vi } from 'vitest';
import {
  analyzeWithGemini,
  GeminiServiceError,
  validateAndNormalizeGeminiPayload,
} from './geminiAnalyzer.mjs';

const SAMPLE_CODE = `def divide(a, b):
    return a / b`;

const VALID_GEMINI_JSON = JSON.stringify({
  status: 'issues_found',
  overallSeverity: 'high',
  likelyErrorType: 'ZeroDivisionError',
  problematicLine: 2,
  summary: 'Dividing by b without checking for zero can crash the function.',
  confidenceScore: 98,
  issues: [
    {
      title: 'Unguarded Division by Zero',
      category: 'Edge Case',
      severity: 'high',
      line: 2,
      snippet: 'return a / b',
      description: 'When b is 0, Python raises ZeroDivisionError.',
      fixSummary: 'Check if b == 0 before dividing.',
      beginnerAnalogy: 'Dividing by zero is undefined in math.',
      beginnerTip: 'Guard denominators before dividing.',
    },
  ],
  rootCause: {
    headline: 'Missing zero check before division',
    beginnerExplanation: 'If someone passes 0 as b, Python crashes because division by zero is impossible.',
    technicalExplanation: 'Line 2 performs floating-point division without validating b != 0.',
    executionFlow: ['1. divide(10, 0) runs line 2.', '2. ZeroDivisionError is raised.'],
    affectedLines: [2],
  },
  correctedCode: `def divide(a, b):
    if b == 0:
        raise ValueError("Divisor cannot be zero")
    return a / b`,
  testCases: [
    {
      name: 'test_divide_normal',
      category: 'Normal',
      description: 'Divides two positive integers.',
      inputSummary: 'divide(10, 2)',
      expectedBehavior: 'Returns 5.0',
      usefulness: 'Verifies standard division accuracy.',
      assertionCode: 'assert divide(10, 2) == 5.0',
    },
    {
      name: 'test_divide_zero_boundary',
      category: 'Boundary',
      description: 'Passes 0 as the divisor boundary.',
      inputSummary: 'divide(10, 0)',
      expectedBehavior: 'Raises ValueError',
      usefulness: 'Ensures the zero-division guard triggers cleanly.',
      assertionCode: 'with pytest.raises(ValueError):\n    divide(10, 0)',
    },
    {
      name: 'test_divide_invalid_type',
      category: 'Invalid Input',
      description: 'Passes a string instead of a number.',
      inputSummary: 'divide(10, "2")',
      expectedBehavior: 'Raises TypeError',
      usefulness: 'Catches invalid caller types early.',
      assertionCode: 'with pytest.raises(TypeError):\n    divide(10, "2")',
    },
  ],
  beginnerGuide: {
    summaryInPlainEnglish: 'Always check for zero before dividing.',
    mentalModelTitle: 'Checking the Denominator',
    mentalModelExplanation: 'Check denominators before dividing.',
    stepByStepWalkthrough: ['Step 1: Reject b == 0 with a clear ValueError.'],
    commonMistake: { label: 'No zero guard', code: 'return a / b' },
    pythonicWay: { label: 'Explicit guard', code: 'if b == 0:\n    raise ValueError("Divisor cannot be zero")' },
    quickCheck: {
      question: 'What happens if b is 0 without a guard?',
      options: ['ZeroDivisionError', 'Returns 0', 'Returns None'],
      correctIndex: 0,
      explanation: 'Python raises ZeroDivisionError.',
    },
  },
});

describe('validateAndNormalizeGeminiPayload', () => {
  it('parses valid Gemini JSON and preserves Normal, Boundary, and Invalid Input tests', () => {
    const normalized = validateAndNormalizeGeminiPayload(VALID_GEMINI_JSON, SAMPLE_CODE);
    expect(normalized.status).toBe('issues_found');
    expect(normalized.likelyErrorType).toBe('ZeroDivisionError');
    expect(normalized.problematicLine).toBe(2);
    expect(normalized.testCases.map((t) => t.category)).toEqual([
      'Normal',
      'Boundary',
      'Invalid Input',
    ]);
    expect(normalized.testCases.every((t) => t.usefulness.length > 0)).toBe(true);
  });

  it('strips markdown JSON code fences if present', () => {
    const fenced = '```json\n' + VALID_GEMINI_JSON + '\n```';
    const normalized = validateAndNormalizeGeminiPayload(fenced, SAMPLE_CODE);
    expect(normalized.correctedCode).toContain('raise ValueError');
  });

  it('throws GEMINI_INVALID_JSON on malformed JSON', () => {
    expect(() =>
      validateAndNormalizeGeminiPayload('{not valid json', SAMPLE_CODE)
    ).toThrowError(GeminiServiceError);
  });

  it('throws GEMINI_INCOMPLETE_RESPONSE when correctedCode is missing', () => {
    const incomplete = JSON.stringify({ status: 'clean', testCases: [] });
    expect(() =>
      validateAndNormalizeGeminiPayload(incomplete, SAMPLE_CODE)
    ).toThrowError(GeminiServiceError);
  });
});

describe('analyzeWithGemini', () => {
  it('throws GEMINI_NOT_CONFIGURED when API key is missing', async () => {
    await expect(
      analyzeWithGemini({
        code: SAMPLE_CODE,
        errorMessage: '',
        apiKey: '',
      })
    ).rejects.toMatchObject({ code: 'GEMINI_NOT_CONFIGURED', status: 503 });
  });

  it('sends API key via x-goog-api-key header and returns normalized result', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: VALID_GEMINI_JSON }] } }],
      }),
    });

    const result = await analyzeWithGemini({
      code: SAMPLE_CODE,
      errorMessage: 'ZeroDivisionError: division by zero',
      apiKey: 'secret-test-key',
      model: 'gemini-2.5-flash',
      fetchImpl: mockFetch,
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).not.toContain('secret-test-key');
    expect(init.headers['x-goog-api-key']).toBe('secret-test-key');
    expect(result.problematicLine).toBe(2);
  });

  it('handles HTTP 429 quota exceeded immediately without retrying', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({ error: { message: 'Quota exceeded for current project' } }),
    });
    const mockSleep = vi.fn();

    await expect(
      analyzeWithGemini({
        code: SAMPLE_CODE,
        apiKey: 'secret-test-key',
        fetchImpl: mockFetch,
        sleepImpl: mockSleep,
        maxRetries: 2,
        baseDelayMs: 50,
      })
    ).rejects.toMatchObject({ code: 'GEMINI_QUOTA_EXCEEDED', status: 429 });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockSleep).not.toHaveBeenCalled();
  });

  it('handles HTTP 401/403 invalid API key immediately without retrying', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({ error: { message: 'API_KEY_INVALID' } }),
    });
    const mockSleep = vi.fn();

    await expect(
      analyzeWithGemini({
        code: SAMPLE_CODE,
        apiKey: 'bad-key',
        fetchImpl: mockFetch,
        sleepImpl: mockSleep,
        maxRetries: 2,
        baseDelayMs: 50,
      })
    ).rejects.toMatchObject({ code: 'GEMINI_AUTH_ERROR', status: 502 });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockSleep).not.toHaveBeenCalled();
  });

  it('retries temporary 503 high-demand errors with exponential backoff and succeeds', async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        json: async () => ({ error: { message: 'Model is temporarily overloaded' } }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        json: async () => ({ error: { message: 'High demand' } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: VALID_GEMINI_JSON }] } }],
        }),
      });
    const mockSleep = vi.fn().mockResolvedValue(undefined);

    const result = await analyzeWithGemini({
      code: SAMPLE_CODE,
      apiKey: 'secret-test-key',
      model: 'gemini-custom-test-model',
      fetchImpl: mockFetch,
      sleepImpl: mockSleep,
      maxRetries: 2,
      baseDelayMs: 100,
    });

    expect(mockFetch).toHaveBeenCalledTimes(3);
    expect(mockFetch.mock.calls[0][0]).toContain('gemini-custom-test-model');
    expect(mockSleep).toHaveBeenNthCalledWith(1, 100);
    expect(mockSleep).toHaveBeenNthCalledWith(2, 200);
    expect(result.problematicLine).toBe(2);
  });

  it('retries network errors and throws GEMINI_NETWORK_ERROR if all attempts fail', async () => {
    const mockFetch = vi.fn().mockRejectedValue(new Error('ECONNRESET'));
    const mockSleep = vi.fn().mockResolvedValue(undefined);

    await expect(
      analyzeWithGemini({
        code: SAMPLE_CODE,
        apiKey: 'secret-test-key',
        fetchImpl: mockFetch,
        sleepImpl: mockSleep,
        maxRetries: 2,
        baseDelayMs: 50,
      })
    ).rejects.toMatchObject({ code: 'GEMINI_NETWORK_ERROR', status: 502 });

    expect(mockFetch).toHaveBeenCalledTimes(3);
    expect(mockSleep).toHaveBeenNthCalledWith(1, 50);
    expect(mockSleep).toHaveBeenNthCalledWith(2, 100);
  });
});
