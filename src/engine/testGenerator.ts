import { CodeIssue, GeneratedTestCase } from '../types/analysis';

export interface ParsedFunction {
  name: string;
  params: Array<{
    name: string;
    typeHint?: string;
    defaultValue?: string;
  }>;
  bodyText: string;
  startLine: number;
}

/**
 * Extracts top-level and class-level Python `def` signatures and bodies.
 */
export function extractPythonFunctions(code: string): ParsedFunction[] {
  const lines = code.split('\n');
  const functions: ParsedFunction[] = [];
  const defRegex = /^(\s*)def\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([^)]*)\)\s*(?:->\s*[^:]+)?\s*:/;

  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(defRegex);
    if (!match) continue;

    const indent = match[1].length;
    const name = match[2];
    const rawParams = match[3].trim();

    const params = rawParams
      ? rawParams
          .split(',')
          .map((p) => p.trim())
          .filter((p) => p && p !== 'self' && p !== 'cls')
          .map((p) => {
            const [left, defaultValue] = p.split('=').map((s) => s.trim());
            const [paramName, typeHint] = left.split(':').map((s) => s.trim());
            return {
              name: paramName.replace(/^\*+/, ''),
              typeHint,
              defaultValue,
            };
          })
      : [];

    const bodyLines: string[] = [];
    for (let j = i + 1; j < lines.length; j++) {
      const current = lines[j];
      if (current.trim() === '') {
        bodyLines.push(current);
        continue;
      }
      const currentIndent = current.length - current.trimStart().length;
      if (currentIndent <= indent) break;
      bodyLines.push(current);
    }

    functions.push({
      name,
      params,
      bodyText: bodyLines.join('\n'),
      startLine: i + 1,
    });
  }

  return functions;
}

type ParamKind = 'list' | 'dict' | 'string' | 'bool' | 'number' | 'any';

function inferParamKind(name: string, typeHint?: string, bodyText = ''): ParamKind {
  const lower = name.toLowerCase();
  const hint = (typeHint || '').toLowerCase();

  if (hint.includes('list') || hint.includes('sequence') || hint.includes('iterable')) return 'list';
  if (hint.includes('dict') || hint.includes('mapping')) return 'dict';
  if (hint.includes('bool')) return 'bool';
  if (hint.includes('str')) return 'string';
  if (hint.includes('int') || hint.includes('float')) return 'number';

  if (
    /^(items|scores|numbers|nums|arr|values|elements|tasks|data_list|rows|records)$/.test(lower) ||
    (lower.endsWith('s') && (bodyText.includes(`len(${name})`) || bodyText.includes(`${name}[`)))
  ) {
    if (bodyText.includes(`${name}.get(`) || bodyText.includes(`${name}["`) || bodyText.includes(`${name}['`)) {
      return 'dict';
    }
    return 'list';
  }
  if (/^(user|profile|config|record|payload|mapping|counts|d|obj|dict)/.test(lower) || bodyText.includes(`${name}.get(`)) {
    return 'dict';
  }
  if (/^(is_|has_|can_|should_|allow|enable|flag|active)/.test(lower)) {
    return 'bool';
  }
  if (/^(name|text|msg|message|title|task|word|email|username|s|str|key|query)$/.test(lower)) {
    return 'string';
  }
  if (/^(n|count|price|total|amount|age|score|x|y|a|b|index|limit|size|num|value)$/.test(lower)) {
    return 'number';
  }
  if (bodyText.includes(`len(${name})`)) return 'list';
  return 'number';
}

function sampleValueForKind(
  kind: ParamKind,
  variant: 'normal' | 'boundary' | 'invalid',
  index = 0
): string {
  if (variant === 'normal') {
    switch (kind) {
      case 'list':
        return '[10, 20, 30, 40]';
      case 'dict':
        return '{"name": "Avery", "role": "Engineer"}';
      case 'string':
        return index === 0 ? '"sample_input"' : '"item_alpha"';
      case 'bool':
        return 'True';
      case 'number':
        return index === 0 ? '10' : '2';
      default:
        return '"value"';
    }
  }

  if (variant === 'boundary') {
    switch (kind) {
      case 'list':
        return '[]';
      case 'dict':
        return '{}';
      case 'string':
        return '""';
      case 'bool':
        return 'False';
      case 'number':
        return '0';
      default:
        return '[]';
    }
  }

  // invalid
  switch (kind) {
    case 'list':
      return 'None';
    case 'dict':
      return '"not_a_dict"';
    case 'string':
      return 'None';
    case 'bool':
      return 'None';
    case 'number':
      return '"invalid_number"';
    default:
      return 'None';
  }
}

/**
 * Formats structured test cases into runnable pytest and unittest code strings.
 */
export function formatTestCodeFromCases(
  correctedCode: string,
  cases: GeneratedTestCase[]
): {
  targetFunctions: string[];
  pytestCode: string;
  unittestCode: string;
} {
  const functions = extractPythonFunctions(correctedCode);
  const funcNames = functions.length > 0 ? functions.map((f) => f.name) : ['<module>'];
  const importBlock =
    functions.length > 0 ? `from solution import ${funcNames.join(', ')}\n` : '';

  const pytestBlocks = cases.map((tc) => {
    const safeName = tc.name.startsWith('test_') ? tc.name : `test_${tc.name}`;
    const body = tc.assertionCode
      .split('\n')
      .map((line) => `    ${line}`)
      .join('\n');
    return `def ${safeName}():\n    # [${tc.category}] Why useful: ${tc.usefulness}\n${body}`;
  });

  const unittestBlocks = cases.map((tc) => {
    const safeName = tc.name.startsWith('test_') ? tc.name : `test_${tc.name}`;
    const body = tc.assertionCode
      .split('\n')
      .map((line) => {
        const trimmed = line.trim();
        if (trimmed.startsWith('assert ')) {
          const expr = trimmed.slice('assert '.length);
          return `        self.assertTrue(${expr})`;
        }
        return `        ${line}`;
      })
      .join('\n');
    return `    def ${safeName}(self):\n        # [${tc.category}] Why useful: ${tc.usefulness}\n${body}`;
  });

  const pytestCode = `import pytest\n${importBlock}\n\n${pytestBlocks.join('\n\n\n')}\n`;
  const unittestCode = `import unittest\n${importBlock}\n\nclass TestBugLensSuite(unittest.TestCase):\n${unittestBlocks.join(
    '\n\n'
  )}\n\n\nif __name__ == "__main__":\n    unittest.main()\n`;

  return {
    targetFunctions: funcNames,
    pytestCode,
    unittestCode,
  };
}

/**
 * Generates Normal, Boundary, and Invalid Input test cases tailored to the analyzed Python code.
 */
export function generateTestSuite(
  correctedCode: string,
  issues: CodeIssue[]
): {
  targetFunctions: string[];
  cases: GeneratedTestCase[];
  pytestCode: string;
  unittestCode: string;
} {
  const functions = extractPythonFunctions(correctedCode);
  const cases: GeneratedTestCase[] = [];
  const issueTitles = issues.map((i) => i.title.toLowerCase()).join(' ');

  if (functions.length === 0) {
    cases.push(
      {
        id: 'tc-script-normal',
        name: 'test_script_normal_execution',
        category: 'Normal',
        description: 'Runs the corrected Python script end-to-end under normal conditions.',
        inputSummary: 'python solution.py',
        expectedBehavior: 'Completes with exit code 0 and expected output',
        usefulness:
          'Confirms the patched top-level script executes from start to finish without runtime crashes.',
        assertionCode:
          'import subprocess, sys\nproc = subprocess.run([sys.executable, "solution.py"], capture_output=True, text=True)\nassert proc.returncode == 0',
        simulatedStatus: 'passed',
        simulatedDurationMs: 14,
      },
      {
        id: 'tc-script-boundary',
        name: 'test_script_ast_syntax_boundary',
        category: 'Boundary',
        description: 'Parses the entire module AST to verify syntax and indentation boundaries.',
        inputSummary: 'ast.parse(source_code)',
        expectedBehavior: 'Valid Python 3 AST tree with zero SyntaxError/IndentationError',
        usefulness:
          'Catches subtle syntax, unclosed bracket, or whitespace issues before execution.',
        assertionCode:
          'import ast\nwith open("solution.py", "r", encoding="utf-8") as f:\n    assert ast.parse(f.read()) is not None',
        simulatedStatus: 'passed',
        simulatedDurationMs: 8,
      },
      {
        id: 'tc-script-invalid',
        name: 'test_script_missing_file_invalid_input',
        category: 'Invalid Input',
        description: 'Verifies clear error handling when an invalid script path or missing input is supplied.',
        inputSummary: 'Non-existent path "missing_input.py"',
        expectedBehavior: 'Fails predictably with non-zero exit status instead of silent corruption',
        usefulness:
          'Ensures callers and CI pipelines detect invalid file or environment inputs immediately.',
        assertionCode:
          'import subprocess, sys\nproc = subprocess.run([sys.executable, "missing_input.py"], capture_output=True, text=True)\nassert proc.returncode != 0',
        simulatedStatus: 'passed',
        simulatedDurationMs: 11,
      }
    );

    const formatted = formatTestCodeFromCases(correctedCode, cases);
    return { ...formatted, cases };
  }

  for (const fn of functions) {
    const kinds = fn.params.map((p) => inferParamKind(p.name, p.typeHint, fn.bodyText));
    const normalArgs = kinds.map((k, idx) => sampleValueForKind(k, 'normal', idx)).join(', ');
    const boundaryArgs = kinds.map((k, idx) => sampleValueForKind(k, 'boundary', idx)).join(', ');
    const invalidArgs = kinds.map((k, idx) => sampleValueForKind(k, 'invalid', idx)).join(', ');

    // 1. Normal Test Case
    cases.push({
      id: `tc-${fn.name}-normal`,
      name: `test_${fn.name}_normal_input`,
      category: 'Normal',
      description: `Validates ${fn.name}(${fn.params.map((p) => p.name).join(', ')}) produces a valid result on typical input.`,
      inputSummary: `${fn.name}(${normalArgs})`,
      expectedBehavior: 'Returns expected output without raising exceptions',
      usefulness:
        'Verifies the core happy-path logic works properly after applying the bug fix.',
      assertionCode: `result = ${fn.name}(${normalArgs})\nassert result is not None`,
      simulatedStatus: 'passed',
      simulatedDurationMs: 11,
    });

    // Optional second normal test for state isolation if mutable default was detected
    if (issueTitles.includes('mutable default') || fn.bodyText.includes('append(')) {
      const argA = fn.params.length > 0 ? sampleValueForKind(kinds[0], 'normal', 0) : '';
      const argB = fn.params.length > 0 ? sampleValueForKind(kinds[0], 'normal', 1) : '';
      cases.push({
        id: `tc-${fn.name}-isolation`,
        name: `test_${fn.name}_independent_calls`,
        category: 'Normal',
        description: 'Calls the function twice to confirm no state leaks between separate calls.',
        inputSummary: `Call 1: ${fn.name}(${argA}), Call 2: ${fn.name}(${argB})`,
        expectedBehavior: 'Each call returns a distinct, uncontaminated result',
        usefulness:
          'Directly prevents regression of shared mutable default argument bugs across repeated calls.',
        assertionCode: `first = ${fn.name}(${argA})\nsecond = ${fn.name}(${argB})\nassert first is not second`,
        simulatedStatus: 'passed',
        simulatedDurationMs: 12,
      });
    }

    // 2. Boundary Test Case
    cases.push({
      id: `tc-${fn.name}-boundary`,
      name: `test_${fn.name}_boundary_empty_or_zero`,
      category: 'Boundary',
      description: `Exercises ${fn.name} with minimal/empty/zero boundary values.`,
      inputSummary: fn.params.length > 0 ? `${fn.name}(${boundaryArgs})` : `${fn.name}()`,
      expectedBehavior: 'Handles empty collections, missing optional keys, or zero safely',
      usefulness:
        'Catches off-by-one IndexErrors, ZeroDivisionErrors, and KeyErrors at edge boundaries.',
      assertionCode:
        fn.params.length > 0
          ? `result = ${fn.name}(${boundaryArgs})\nassert result is not None`
          : `result = ${fn.name}()\nassert result is not None`,
      simulatedStatus: 'passed',
      simulatedDurationMs: 9,
    });

    // 3. Invalid Input Test Case
    cases.push({
      id: `tc-${fn.name}-invalid`,
      name: `test_${fn.name}_invalid_input_handling`,
      category: 'Invalid Input',
      description: `Passes malformed or wrong-type input to check defensive error behavior.`,
      inputSummary: fn.params.length > 0 ? `${fn.name}(${invalidArgs})` : `${fn.name}(None)`,
      expectedBehavior: 'Raises explicit TypeError/ValueError or returns safe fallback',
      usefulness:
        'Exposes missing type validation early so bad caller data cannot silently corrupt results.',
      assertionCode:
        fn.params.length > 0
          ? `with pytest.raises((TypeError, ValueError, KeyError, AttributeError)):\n    ${fn.name}(${invalidArgs})`
          : `with pytest.raises(TypeError):\n    ${fn.name}(None)`,
      simulatedStatus: 'passed',
      simulatedDurationMs: 10,
    });
  }

  const formatted = formatTestCodeFromCases(correctedCode, cases);
  return { ...formatted, cases };
}
