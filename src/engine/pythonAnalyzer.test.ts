import { describe, expect, it } from 'vitest';
import { CODE_PRESETS } from '../data/presets';
import { analyzePythonCode } from './pythonAnalyzer';
import { parsePythonTraceback } from './tracebackParser';

describe('parsePythonTraceback', () => {
  it('extracts error type, message, line, and symbol from Python traceback', () => {
    const tb = `Traceback (most recent call last):
  File "app.py", line 3, in format_user_badge
    role = user["role"]
KeyError: 'role'`;
    const parsed = parsePythonTraceback(tb);
    expect(parsed).toBeDefined();
    expect(parsed?.errorType).toBe('KeyError');
    expect(parsed?.line).toBe(3);
    expect(parsed?.symbol).toBe('role');
  });
});

describe('analyzePythonCode', () => {
  it('detects and fixes off-by-one loop, assignment in if, and zero-division guard', () => {
    const preset = CODE_PRESETS.find((p) => p.id === 'off-by-one')!;
    const result = analyzePythonCode(preset.code, preset.errorMessage);

    expect(result.status).toBe('issues_found');
    expect(result.problematicLine).toBe(6);
    expect(result.likelyErrorType).toBe('IndexError');
    expect(result.correctedCode).toContain('if len(scores) == 0:');
    expect(result.correctedCode).toContain('range(len(scores) - 1)');
    expect(result.correctedCode).toContain('if not diffs:');

    const categories = new Set(result.testSuite.cases.map((c) => c.category));
    expect(categories.has('Normal')).toBe(true);
    expect(categories.has('Boundary')).toBe(true);
    expect(categories.has('Invalid Input')).toBe(true);
    expect(result.testSuite.cases.every((c) => c.usefulness.trim().length > 10)).toBe(true);
    expect(result.testSuite.pytestCode).toContain('def test_average_step_growth_');

    // Verify per-error Beginner Learning Mode fields
    expect(result.issues.length).toBeGreaterThan(0);
    for (const issue of result.issues) {
      expect(issue.learning?.whatWentWrong).toBeTruthy();
      expect(issue.learning?.whyItHappened).toBeTruthy();
      expect(issue.learning?.howToFix).toBeTruthy();
      expect(issue.learning?.howToAvoid).toBeTruthy();
      expect(issue.learning?.shortExample.before).toBeTruthy();
      expect(issue.learning?.shortExample.after).toBeTruthy();
    }
  });

  it('fixes mutable default argument and str+int concatenation', () => {
    const preset = CODE_PRESETS.find((p) => p.id === 'mutable-default')!;
    const result = analyzePythonCode(preset.code, preset.errorMessage);

    expect(result.status).toBe('issues_found');
    expect(result.correctedCode).toContain('def add_task(task, items=None):');
    expect(result.correctedCode).toContain('if items is None:');
    expect(result.correctedCode).toContain('f"Total tasks: {count}"');
    expect(result.testSuite.cases.some((c) => c.name.includes('independent_calls'))).toBe(true);
  });

  it('fixes unsafe dictionary lookup and misspelled variable name', () => {
    const preset = CODE_PRESETS.find((p) => p.id === 'dict-keyerror')!;
    const result = analyzePythonCode(preset.code, preset.errorMessage);

    expect(result.status).toBe('issues_found');
    expect(result.correctedCode).toContain('user.get("role"');
    expect(result.correctedCode).toContain('{username}');
  });

  it('fixes missing colons and unclosed parenthesis', () => {
    const preset = CODE_PRESETS.find((p) => p.id === 'syntax-colon')!;
    const result = analyzePythonCode(preset.code, preset.errorMessage);

    expect(result.status).toBe('issues_found');
    expect(result.correctedCode).toContain('def calculate_discount(price, is_member):');
    expect(result.correctedCode).toContain('if is_member:');
    expect(result.correctedCode).toContain('return round(price - discount, 2)');
  });

  it('reports clean status when re-analyzing patched code', () => {
    const cleanCode = `def add_numbers(a, b):
    return a + b


print(add_numbers(2, 3))`;
    const result = analyzePythonCode(cleanCode, '');
    expect(result.status).toBe('clean');
    expect(result.overallSeverity).toBe('clean');
    expect(result.problematicLine).toBeNull();
    expect(result.issues).toHaveLength(0);
    expect(result.beginnerGuide.quickCheck.options.length).toBeGreaterThan(1);
  });
});
