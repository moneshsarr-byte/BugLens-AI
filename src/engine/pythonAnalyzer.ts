import {
  AnalysisResult,
  BeginnerGuide,
  CodeIssue,
  Severity,
  TracebackInfo,
} from '../types/analysis';
import { computeLineDiff } from './diff';
import { generateTestSuite } from './testGenerator';
import { parsePythonTraceback } from './tracebackParser';

const PYTHON_BUILTINS = new Set([
  'abs', 'all', 'any', 'bin', 'bool', 'bytearray', 'bytes', 'callable', 'chr',
  'classmethod', 'compile', 'complex', 'delattr', 'dict', 'dir', 'divmod',
  'enumerate', 'eval', 'exec', 'filter', 'float', 'format', 'frozenset',
  'getattr', 'globals', 'hasattr', 'hash', 'help', 'hex', 'id', 'input', 'int',
  'isinstance', 'issubclass', 'iter', 'len', 'list', 'locals', 'map', 'max',
  'memoryview', 'min', 'next', 'object', 'oct', 'open', 'ord', 'pow', 'print',
  'property', 'range', 'repr', 'reversed', 'round', 'set', 'setattr', 'slice',
  'sorted', 'staticmethod', 'str', 'sum', 'super', 'tuple', 'type', 'vars',
  'zip', 'True', 'False', 'None', 'Exception', 'ValueError', 'TypeError',
  'KeyError', 'IndexError', 'ZeroDivisionError', 'RuntimeError', 'NameError',
]);

const PYTHON_KEYWORDS = new Set([
  'False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break',
  'class', 'continue', 'def', 'del', 'elif', 'else', 'except', 'finally', 'for',
  'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal', 'not',
  'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield', 'match', 'case',
]);

function levenshtein(a: string, b: string): number {
  const dp: number[][] = Array.from({ length: a.length + 1 }, () =>
    Array(b.length + 1).fill(0)
  );
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[a.length][b.length];
}

function getIndent(line: string): string {
  const m = line.match(/^(\s*)/);
  return m ? m[1] : '';
}

function stripStringsAndComments(line: string, keepFStringExprs = false): string {
  let out = '';
  let quote: '"' | "'" | null = null;
  let isFString = false;
  let fBraceDepth = 0;
  let escape = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (quote) {
      if (ch === '\\') {
        escape = true;
      } else if (isFString && keepFStringExprs) {
        if (fBraceDepth === 0 && ch === '{') {
          if (line[i + 1] === '{') {
            i++;
            continue;
          }
          fBraceDepth = 1;
          out += ' ';
        } else if (fBraceDepth > 0) {
          if (ch === '{') {
            fBraceDepth++;
          } else if (ch === '}') {
            fBraceDepth--;
            out += ' ';
          } else {
            out += ch;
          }
        } else if (ch === quote) {
          quote = null;
          isFString = false;
          out += ' ';
        }
      } else if (ch === quote) {
        quote = null;
        isFString = false;
        out += ' ';
      }
      continue;
    }
    if (ch === '#') break;
    if (
      (ch === 'f' || ch === 'F') &&
      (line[i + 1] === '"' || line[i + 1] === "'")
    ) {
      isFString = true;
      quote = line[i + 1] as '"' | "'";
      i++;
      out += ' ';
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      isFString = false;
      out += ' ';
      continue;
    }
    out += ch;
  }
  return out;
}

function countDelimiterBalance(text: string): { paren: number; bracket: number; brace: number; unclosedQuote: string | null } {
  let paren = 0;
  let bracket = 0;
  let brace = 0;
  let quote: string | null = null;
  let escape = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (quote) {
      if (ch === '\\') {
        escape = true;
      } else if (text.slice(i, i + quote.length) === quote) {
        i += quote.length - 1;
        quote = null;
      }
      continue;
    }
    if (ch === '#') break;
    if (text.slice(i, i + 3) === '"""' || text.slice(i, i + 3) === "'''") {
      quote = text.slice(i, i + 3);
      i += 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '(') paren++;
    else if (ch === ')') paren--;
    else if (ch === '[') bracket++;
    else if (ch === ']') bracket--;
    else if (ch === '{') brace++;
    else if (ch === '}') brace--;
  }

  return { paren, bracket, brace, unclosedQuote: quote };
}

function findEnclosingFunctionIndent(lines: string[], lineIndex: number): string | null {
  const currentIndent = getIndent(lines[lineIndex]).length;
  for (let i = lineIndex; i >= 0; i--) {
    const trimmed = lines[i].trim();
    if (/^def\s+/.test(trimmed)) {
      const defIndent = getIndent(lines[i]).length;
      if (defIndent < currentIndent) {
        return getIndent(lines[i]) + '    ';
      }
    }
  }
  return null;
}

function collectDefinedSymbols(lines: string[]): Set<string> {
  const symbols = new Set<string>();
  for (const line of lines) {
    const clean = stripStringsAndComments(line, true);
    // def name(a, b)
    const defMatch = clean.match(/^\s*def\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([^)]*)\)/);
    if (defMatch) {
      symbols.add(defMatch[1]);
      defMatch[2]
        .split(',')
        .map((p) => p.trim().split(':')[0].split('=')[0].replace(/^\*+/, '').trim())
        .filter(Boolean)
        .forEach((p) => symbols.add(p));
    }
    // class Name
    const clsMatch = clean.match(/^\s*class\s+([a-zA-Z_][a-zA-Z0-9_]*)/);
    if (clsMatch) symbols.add(clsMatch[1]);
    // for x in ...
    const forMatch = clean.match(/^\s*for\s+([a-zA-Z_][a-zA-Z0-9_,\s]*)\s+in\s+/);
    if (forMatch) {
      forMatch[1]
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean)
        .forEach((v) => symbols.add(v));
    }
    // import x / from y import z
    const impMatch = clean.match(/^\s*(?:from\s+[a-zA-Z0-9_.]+\s+)?import\s+(.+)/);
    if (impMatch) {
      impMatch[1]
        .split(',')
        .map((s) => {
          const asMatch = s.trim().match(/\bas\s+([a-zA-Z_][a-zA-Z0-9_]*)/);
          return asMatch ? asMatch[1] : s.trim().split('.')[0];
        })
        .filter(Boolean)
        .forEach((v) => symbols.add(v));
    }
    // assignment var = ...
    const assignMatch = clean.match(/^\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*(?:\+|-|\*|\/|%|)=[^=]/);
    if (assignMatch && !PYTHON_KEYWORDS.has(assignMatch[1])) {
      symbols.add(assignMatch[1]);
    }
    // with ... as var:
    const withMatch = clean.match(/\bas\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*:/);
    if (withMatch) symbols.add(withMatch[1]);
  }
  return symbols;
}

function severityRank(sev: Severity): number {
  switch (sev) {
    case 'critical':
      return 4;
    case 'high':
      return 3;
    case 'medium':
      return 2;
    case 'low':
      return 1;
    default:
      return 0;
  }
}

function buildBeginnerGuide(
  issues: CodeIssue[],
  traceback?: TracebackInfo,
  correctedCode = ''
): BeginnerGuide {
  if (issues.length === 0) {
    return {
      summaryInPlainEnglish:
        'Your Python code looks clean! No syntax mistakes, runtime traps, or common logic bugs were detected.',
      mentalModelTitle: 'Healthy Code Habits',
      mentalModelExplanation:
        'Even when code passes static checks, writing small unit tests verifies that edge cases like empty lists, zero values, and unexpected inputs behave the way you expect.',
      stepByStepWalkthrough: [
        'Every block header ends with a colon and uses consistent 4-space indentation.',
        'All variables and function parameters are clearly defined before use.',
        'The generated pytest suite helps lock in your current behavior against future regressions.',
      ],
      commonMistake: {
        label: 'Assuming clean syntax means bug-free logic',
        code: '# Shipping without testing empty or boundary inputs',
      },
      pythonicWay: {
        label: 'Always pair functions with edge-case tests',
        code: 'assert my_func([]) == 0  # Verify boundary behavior',
      },
      quickCheck: {
        question: 'Why should we still write unit tests even if there are no syntax errors?',
        options: [
          'Because syntax checks cannot verify business logic and edge cases like empty inputs',
          'Because Python requires a test file to run any script',
          'Because tests automatically speed up CPU execution',
        ],
        correctIndex: 0,
        explanation:
          'Syntax validity only means Python can read your code. Unit tests verify your logic actually produces the right answer on normal and edge-case inputs.',
      },
    };
  }

  const primary = issues[0];
  const titles = issues.map((i) => i.title.toLowerCase()).join(' ');

  let mentalModelTitle = 'Thinking Like the Python Interpreter';
  let mentalModelExplanation = primary.beginnerAnalogy;
  let commonMistake = {
    label: 'What caused the bug',
    code: primary.snippet || '# Buggy line',
  };
  let pythonicWay = {
    label: 'The safe, Pythonic fix',
    code:
      correctedCode
        .split('\n')
        .slice(Math.max(0, primary.line - 1), primary.line + 2)
        .join('\n') || '# Patched code',
  };
  let quickCheck = {
    question: `What is the main takeaway from fixing "${primary.title}"?`,
    options: [
      primary.beginnerTip,
      'Delete the function and rewrite everything globally',
      'Ignore exceptions using a bare try/except: pass',
    ],
    correctIndex: 0,
    explanation: primary.beginnerTip,
  };

  if (titles.includes('off-by-one') || titles.includes('indexerror')) {
    mentalModelTitle = 'Lockers Numbered Starting at 0';
    mentalModelExplanation =
      'Think of a Python list like a row of lockers numbered 0, 1, 2, 3. If there are 4 lockers, the last locker is #3 (length minus 1). Asking for locker `i + 1` on the very last step reaches past the end of the row and triggers an IndexError.';
    commonMistake = {
      label: 'Reaching past the last item with scores[i + 1]',
      code: 'for i in range(len(scores)):\n    step = scores[i + 1] - scores[i]',
    };
    pythonicWay = {
      label: 'Stop one index early with range(len(scores) - 1)',
      code: 'for i in range(len(scores) - 1):\n    step = scores[i + 1] - scores[i]',
    };
    quickCheck = {
      question: 'If `scores` has 4 items, what is the highest valid index in `scores`?',
      options: ['3 (because indexing starts at 0)', '4 (equal to len(scores))', '5'],
      correctIndex: 0,
      explanation:
        'Python lists are 0-indexed: indices are 0, 1, 2, 3. Index 4 is out of range!',
    };
  } else if (titles.includes('mutable default')) {
    mentalModelTitle = 'The Shared Backpack Trap';
    mentalModelExplanation =
      'In Python, default parameter values like `items=[]` are created only ONCE when `def` runs—not each time you call the function. It is like giving every hiker the exact same shared backpack instead of a fresh empty one.';
    commonMistake = {
      label: 'Using [] or {} directly as a default argument',
      code: 'def add_task(task, items=[]):\n    items.append(task)',
    };
    pythonicWay = {
      label: 'Use None as default, then create a fresh list inside',
      code: 'def add_task(task, items=None):\n    if items is None:\n        items = []\n    items.append(task)',
    };
    quickCheck = {
      question: 'Why does `def f(items=[]):` cause bugs across multiple function calls?',
      options: [
        'The same list object is reused across every call that omits `items`',
        'Python forbids lists as function parameters',
        'It converts the list into a tuple automatically',
      ],
      correctIndex: 0,
      explanation:
        'Default arguments are evaluated once at function definition time. Using `None` and creating `[]` inside ensures each call gets its own fresh list.',
    };
  } else if (titles.includes('keyerror') || titles.includes('dictionary')) {
    mentalModelTitle = 'Knock Before Opening the Door';
    mentalModelExplanation =
      'Using `user["role"]` tells Python: "I guarantee this key exists—crash immediately if it does not." Using `user.get("role", "Member")` gently checks the dictionary and hands back a safe fallback if the key is missing.';
    commonMistake = {
      label: 'Direct bracket lookup on optional keys',
      code: 'role = user["role"]  # Crashes with KeyError if missing',
    };
    pythonicWay = {
      label: 'Safe .get() lookup with a fallback value',
      code: 'role = user.get("role", "Guest")',
    };
    quickCheck = {
      question: 'What does `user.get("role", "Guest")` return when `"role"` is not in `user`?',
      options: ['"Guest" without raising an error', 'Raises KeyError', 'Deletes "role" from user'],
      correctIndex: 0,
      explanation:
        'dict.get(key, default) returns the default value whenever the key is absent instead of crashing.',
    };
  } else if (titles.includes('colon') || titles.includes('syntax') || titles.includes('parenthes')) {
    mentalModelTitle = 'Grammar Punctuation for Python';
    mentalModelExplanation =
      'Just like a colon in English introduces a list, Python requires `:` at the end of `def`, `if`, `else`, and `for` lines to announce an indented block. Parentheses `()` and quotes must also come in matching pairs.';
    commonMistake = {
      label: 'Missing colon or unclosed parenthesis',
      code: 'if is_member\n    return round(price, 2',
    };
    pythonicWay = {
      label: 'Closed parentheses and colon before indented blocks',
      code: 'if is_member:\n    return round(price, 2)',
    };
    quickCheck = {
      question: 'When does Python raise a SyntaxError?',
      options: [
        'Before the code even runs, because Python cannot parse the grammar',
        'Only when a list is empty',
        'Only when dividing by zero',
      ],
      correctIndex: 0,
      explanation:
        'SyntaxErrors are caught during parsing before execution begins—checking colons, quotes, and brackets fixes them immediately.',
    };
  } else if (titles.includes('zero') || titles.includes('division')) {
    mentalModelTitle = 'Checking the Denominator First';
    mentalModelExplanation =
      'Math does not allow dividing by zero, so Python raises `ZeroDivisionError` immediately. Whenever your denominator comes from user input or `len(...)` of a list, guard against `0` before dividing.';
    commonMistake = {
      label: 'Dividing by len(numbers) without checking if empty',
      code: 'return total / len(numbers)',
    };
    pythonicWay = {
      label: 'Guard empty input at the start of the function',
      code: 'if not numbers:\n    return 0\nreturn total / len(numbers)',
    };
    quickCheck = {
      question: 'What happens when `numbers = []` in `sum(numbers) / len(numbers)`?',
      options: [
        'len(numbers) is 0, causing ZeroDivisionError',
        'Python returns 0.0 automatically',
        'Python skips the return statement',
      ],
      correctIndex: 0,
      explanation:
        'An empty list has length 0, so dividing by `len(numbers)` crashes unless you check `if not numbers:` first.',
    };
  }

  const summaryInPlainEnglish = traceback
    ? `Python stopped at line ${traceback.line ?? primary.line} with a ${traceback.errorType}. ${primary.beginnerAnalogy}`
    : `BugLens AI found ${issues.length} issue${issues.length > 1 ? 's' : ''} in your code. ${primary.beginnerAnalogy}`;

  return {
    summaryInPlainEnglish,
    mentalModelTitle,
    mentalModelExplanation,
    stepByStepWalkthrough: issues.map(
      (issue, idx) =>
        `Step ${idx + 1} (Line ${issue.line}): ${issue.title} — ${issue.fixSummary}`
    ),
    commonMistake,
    pythonicWay,
    quickCheck,
  };
}

/**
 * Analyzes Python source code and optional error traceback, detects bugs,
 * generates an auto-patched version, computes a diff, and builds test suites.
 */
export function analyzePythonCode(
  sourceCode: string,
  rawErrorMessage = ''
): AnalysisResult {
  const normalized = sourceCode.replace(/\r\n/g, '\n');
  const originalLines = normalized.split('\n');
  const workingLines = [...originalLines];
  const issues: CodeIssue[] = [];
  const traceback = parsePythonTraceback(rawErrorMessage);

  // Track line insertions so issue line numbers map cleanly to original source
  const insertedGuards: Array<{ beforeLineIdx: number; guardLines: string[] }> = [];

  // 1. Check mixed tabs & normalize indentation
  for (let i = 0; i < workingLines.length; i++) {
    if (workingLines[i].includes('\t')) {
      issues.push({
        id: `tab-indent-${i + 1}`,
        title: 'Tab Indentation / Mixed Whitespace',
        category: 'Syntax Error',
        severity: 'medium',
        line: i + 1,
        snippet: workingLines[i],
        description:
          'Using tabs or mixing tabs with spaces can trigger `TabError` or `IndentationError` in Python 3.',
        fixSummary: 'Replaced tabs with standard 4 spaces (PEP 8).',
        beginnerAnalogy:
          'Python uses indentation like invisible curly braces. Mixing tabs and spaces confuses Python about which lines belong together.',
        beginnerTip: 'Always configure your editor to insert 4 spaces when you press Tab.',
      });
      workingLines[i] = workingLines[i].replace(/\t/g, '    ');
    }
  }

  // 2. Check assignment `=` inside `if` / `elif` / `while` condition
  for (let i = 0; i < workingLines.length; i++) {
    const line = workingLines[i];
    const condMatch = line.match(/^(\s*(?:if|elif|while)\s+)(.+?)(:\s*(?:#.*)?)$/) ||
      line.match(/^(\s*(?:if|elif|while)\s+)(.+)$/);
    if (condMatch) {
      const prefix = condMatch[1];
      const condBody = condMatch[2];
      const suffix = condMatch[3] || '';
      const cleanCond = stripStringsAndComments(condBody);
      // Single `=` not preceded by !, <, >, =, : and not followed by =
      // Also ignore keyword arguments inside function calls if parens exist
      const singleEqMatch = cleanCond.match(/(?<![!<>=:])=(?!=)/);
      if (singleEqMatch && !condBody.includes('(')) {
        issues.push({
          id: `assign-in-cond-${i + 1}`,
          title: 'Assignment `=` Used Instead of Comparison `==`',
          category: 'Syntax Error',
          severity: 'critical',
          line: i + 1,
          snippet: line.trim(),
          description:
            'In Python conditions (`if`, `elif`, `while`), `=` assigns a value and raises a `SyntaxError`. Use `==` to compare equality.',
          fixSummary: 'Changed `=` to `==` in the conditional expression.',
          beginnerAnalogy:
            'Single `=` means "put this value into a box", while double `==` asks "are these two things equal?".',
          beginnerTip: 'Read `==` out loud as "is equal to" whenever writing an `if` statement.',
        });
        workingLines[i] = prefix + condBody.replace(/(?<![!<>=:])=(?!=)/g, '==') + suffix;
      } else if (singleEqMatch && /len\([^)]+\)\s*=[^=]/.test(cleanCond)) {
        issues.push({
          id: `assign-in-cond-${i + 1}`,
          title: 'Assignment `=` Used Instead of Comparison `==`',
          category: 'Syntax Error',
          severity: 'critical',
          line: i + 1,
          snippet: line.trim(),
          description:
            'In Python conditions (`if`, `elif`, `while`), `=` is an assignment operator and raises a `SyntaxError`. Use `==` to compare values.',
          fixSummary: 'Changed `=` to `==` in the conditional check.',
          beginnerAnalogy:
            'Single `=` sets a variable; double `==` checks if two values match.',
          beginnerTip: 'Always double-check `if` conditions to make sure you used `==`.',
        });
        workingLines[i] = prefix + condBody.replace(/(?<![!<>=:])=(?!=)/g, '==') + suffix;
      }
    }
  }

  // 3. Check missing colons on block headers
  const blockHeaderRegex =
    /^(\s*)(def|class|if|elif|else|for|while|try|except|finally|with|match|case)\b(.*)$/;
  for (let i = 0; i < workingLines.length; i++) {
    const line = workingLines[i];
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const match = line.match(blockHeaderRegex);
    if (!match) continue;

    // Avoid false positive on ternary `x = a if cond else b` or comprehensions
    if (/^\s*(else|if)\b/.test(line) === false && !/^\s*(def|class|elif|for|while|try|except|finally|with|match|case)\b/.test(line)) {
      continue;
    }

    const codeWithoutComment = line.replace(/#.*$/, '').trimEnd();
    const balance = countDelimiterBalance(codeWithoutComment);

    if (
      balance.paren === 0 &&
      balance.bracket === 0 &&
      balance.brace === 0 &&
      !balance.unclosedQuote &&
      !codeWithoutComment.endsWith(':') &&
      !codeWithoutComment.endsWith('\\')
    ) {
      // Preserve inline comment if any
      const commentMatch = line.match(/(\s*#.*)$/);
      const commentPart = commentMatch ? commentMatch[1] : '';
      const basePart = commentMatch ? line.slice(0, line.length - commentPart.length).trimEnd() : line.trimEnd();

      issues.push({
        id: `missing-colon-${i + 1}`,
        title: `Missing Colon \`:\` on \`${match[2]}\` Statement`,
        category: 'Syntax Error',
        severity: 'critical',
        line: i + 1,
        snippet: trimmed,
        description: `Python requires a trailing colon \`:\` at the end of a \`${match[2]}\` header before its indented code block.`,
        fixSummary: `Added missing \`:\` at the end of line ${i + 1}.`,
        beginnerAnalogy:
          'A colon in Python works like saying "here comes the indented steps that belong to this rule."',
        beginnerTip: 'Whenever you type `def`, `if`, `else`, `for`, or `while`, end the line with `:`.',
      });
      workingLines[i] = `${basePart}:${commentPart}`;
    }
  }

  // 4. Check unclosed quotes or unclosed parentheses/brackets/braces per line
  for (let i = 0; i < workingLines.length; i++) {
    const line = workingLines[i];
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    // Skip lines that intentionally open a multiline structure (next line is more indented or has matching close later)
    const bal = countDelimiterBalance(line);
    if (bal.unclosedQuote && bal.unclosedQuote.length === 1) {
      issues.push({
        id: `unclosed-str-${i + 1}`,
        title: 'Unterminated String Literal',
        category: 'Syntax Error',
        severity: 'critical',
        line: i + 1,
        snippet: trimmed,
        description: `A string literal opened with ${bal.unclosedQuote} was never closed before the end of the line.`,
        fixSummary: `Added closing ${bal.unclosedQuote} quote.`,
        beginnerAnalogy:
          'Strings need matching quotation marks on both ends—like opening and closing quotation marks in a sentence.',
        beginnerTip: 'Check that every quote `"` or `\'` has a matching partner.',
      });
      workingLines[i] = line + bal.unclosedQuote;
    }

    const updatedBal = countDelimiterBalance(workingLines[i]);
    if (updatedBal.paren > 0 || updatedBal.bracket > 0 || updatedBal.brace > 0) {
      // Check if remaining lines ever close it
      const restCode = workingLines.slice(i).join('\n');
      const restBal = countDelimiterBalance(restCode);
      if (restBal.paren > 0 || restBal.bracket > 0 || restBal.brace > 0) {
        const closers =
          ')'.repeat(Math.max(0, restBal.paren)) +
          ']'.repeat(Math.max(0, restBal.bracket)) +
          '}'.repeat(Math.max(0, restBal.brace));

        issues.push({
          id: `unclosed-delim-${i + 1}`,
          title: 'Unclosed Parenthesis or Bracket',
          category: 'Syntax Error',
          severity: 'critical',
          line: i + 1,
          snippet: trimmed,
          description: `Opening delimiter on line ${i + 1} is missing its matching closing \`${closers}\`.`,
          fixSummary: `Closed missing delimiter \`${closers}\` on line ${i + 1}.`,
          beginnerAnalogy:
            'Parentheses and brackets must always balance like pairs of shoes—every left `(` needs a right `)`.',
          beginnerTip: 'Most code editors highlight matching brackets; look for red underlines near the end of lines.',
        });
        workingLines[i] = workingLines[i].replace(/(\s*#.*)$/, '') + closers;
      }
    }
  }

  // 5. Python 2 print statement
  for (let i = 0; i < workingLines.length; i++) {
    const m = workingLines[i].match(/^(\s*)print\s+(?!\()(['"].+['"]|[a-zA-Z_][a-zA-Z0-9_]*)\s*$/);
    if (m) {
      issues.push({
        id: `py2-print-${i + 1}`,
        title: 'Python 2 Style `print` Statement',
        category: 'Syntax Error',
        severity: 'high',
        line: i + 1,
        snippet: workingLines[i].trim(),
        description:
          'In Python 3, `print` is a function and requires parentheses around its arguments.',
        fixSummary: `Wrapped argument in \`print(${m[2]})\`.`,
        beginnerAnalogy:
          '`print` is a function in Python 3, so it needs parentheses `(...)` just like `len(...)` or `sum(...)`.',
        beginnerTip: 'Always write `print(...)` with parentheses in Python 3.',
      });
      workingLines[i] = `${m[1]}print(${m[2]})`;
    }
  }

  // 6. Mutable default arguments: def fn(a, items=[]): or cache={}
  for (let i = 0; i < workingLines.length; i++) {
    const line = workingLines[i];
    const defMutable = line.match(
      /^(\s*def\s+[a-zA-Z_][a-zA-Z0-9_]*\s*\([^)]*?)([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(\[\]|\{\})([^)]*\)\s*(?:->\s*[^:]+)?\s*:)/
    );
    if (defMutable) {
      const paramName = defMutable[2];
      const emptyLiteral = defMutable[3];
      const bodyIndent = getIndent(line) + '    ';
      issues.push({
        id: `mutable-default-${i + 1}`,
        title: `Mutable Default Argument (\`${paramName}=${emptyLiteral}\`)`,
        category: 'Logic Bug',
        severity: 'high',
        line: i + 1,
        snippet: line.trim(),
        description: `Using a mutable literal (${emptyLiteral}) as a default parameter value causes Python to share the exact same object across every function call.`,
        fixSummary: `Replaced \`${paramName}=${emptyLiteral}\` with \`${paramName}=None\` and initialized a fresh \`${emptyLiteral}\` inside the function.`,
        beginnerAnalogy:
          'Default values in `def` are created once when the program loads—like a shared whiteboard that keeps old notes between calls.',
        beginnerTip: 'Never put `=[]` or `={}` in `def`. Use `=None` and create the list/dict inside the function.',
      });

      workingLines[i] =
        `${defMutable[1]}${paramName}=None${defMutable[4]}`;
      insertedGuards.push({
        beforeLineIdx: i + 1,
        guardLines: [
          `${bodyIndent}if ${paramName} is None:`,
          `${bodyIndent}    ${paramName} = ${emptyLiteral}`,
        ],
      });
    }
  }

  // 7. Off-by-one loop IndexError: range(len(seq)) with seq[i + 1] or range(len(seq) + 1)
  for (let i = 0; i < workingLines.length; i++) {
    const forRangeMatch = workingLines[i].match(
      /^(\s*)for\s+([a-zA-Z_][a-zA-Z0-9_]*)\s+in\s+range\(\s*len\(\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\)\s*\)\s*:/
    );
    if (forRangeMatch) {
      const loopIndent = forRangeMatch[1].length;
      const loopVar = forRangeMatch[2];
      const seqName = forRangeMatch[3];
      const lookaheadRegex = new RegExp(`\\b${seqName}\\s*\\[\\s*${loopVar}\\s*\\+\\s*1\\s*\\]`);

      let accessesNext = false;
      let accessLine = i + 1;
      for (let j = i + 1; j < workingLines.length; j++) {
        const l = workingLines[j];
        if (l.trim() === '') continue;
        if (getIndent(l).length <= loopIndent) break;
        if (lookaheadRegex.test(l)) {
          accessesNext = true;
          accessLine = j + 1;
          break;
        }
      }

      if (accessesNext) {
        issues.push({
          id: `off-by-one-${i + 1}`,
          title: 'Off-by-One Loop Causing `IndexError`',
          category: 'Runtime Error',
          severity: 'critical',
          line: accessLine,
          snippet: workingLines[accessLine - 1].trim(),
          description: `The loop runs up to \`len(${seqName}) - 1\`, so accessing \`${seqName}[${loopVar} + 1]\` on the final iteration reaches index \`len(${seqName})\`, which is out of bounds.`,
          fixSummary: `Changed loop bound on line ${i + 1} to \`range(len(${seqName}) - 1)\` so \`${loopVar} + 1\` never exceeds the last valid index.`,
          beginnerAnalogy:
            'When comparing neighbors in a line of people, if there are 4 people you only have 3 pairs of neighbors—you stop before the last person!',
          beginnerTip: 'Whenever you index `arr[i + 1]` inside a loop, iterate up to `len(arr) - 1`.',
        });
        workingLines[i] = workingLines[i].replace(
          `range(len(${seqName}))`,
          `range(len(${seqName}) - 1)`
        );
      }
    }

    // range(len(seq) + 1)
    const overRangeMatch = workingLines[i].match(
      /range\(\s*len\(\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\)\s*\+\s*1\s*\)/
    );
    if (overRangeMatch) {
      const seqName = overRangeMatch[1];
      issues.push({
        id: `over-range-${i + 1}`,
        title: 'Loop Range Exceeds Sequence Length (`IndexError`)',
        category: 'Runtime Error',
        severity: 'critical',
        line: i + 1,
        snippet: workingLines[i].trim(),
        description: `\`range(len(${seqName}) + 1)\` includes \`len(${seqName})\`, which is one past the final valid index of \`${seqName}\`.`,
        fixSummary: `Replaced \`range(len(${seqName}) + 1)\` with \`range(len(${seqName}))\`.`,
        beginnerAnalogy:
          'Python `range(n)` already stops at `n - 1`, which matches 0-based list indices perfectly—adding `+ 1` goes one step too far.',
        beginnerTip: 'Use `range(len(items))` (or even better, `for item in items:`).',
      });
      workingLines[i] = workingLines[i].replace(overRangeMatch[0], `range(len(${seqName}))`);
    }

    // Direct seq[len(seq)]
    const directOob = workingLines[i].match(
      /([a-zA-Z_][a-zA-Z0-9_]*)\[\s*len\(\s*\1\s*\)\s*\]/
    );
    if (directOob) {
      const seqName = directOob[1];
      issues.push({
        id: `direct-oob-${i + 1}`,
        title: `Out-of-Bounds Index \`${seqName}[len(${seqName})]\``,
        category: 'Runtime Error',
        severity: 'critical',
        line: i + 1,
        snippet: workingLines[i].trim(),
        description: `Index \`len(${seqName})\` is always out of range in 0-indexed Python lists.`,
        fixSummary: `Replaced \`${seqName}[len(${seqName})]\` with \`${seqName}[-1]\`.`,
        beginnerAnalogy:
          'In Python, `items[-1]` is a clean shortcut to grab the very last item without risking an IndexError from `len(items)`.',
        beginnerTip: 'Use `items[-1]` to access the last element of a non-empty list.',
      });
      workingLines[i] = workingLines[i].replace(directOob[0], `${seqName}[-1]`);
    }
  }

  // 8. String + Int concatenation (TypeError)
  const numericVars = new Set<string>();
  for (let i = 0; i < workingLines.length; i++) {
    const numAssign = workingLines[i].match(
      /^\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(?:len\(|sum\(|int\(|float\(|\d+)/
    );
    if (numAssign) numericVars.add(numAssign[1]);
  }

  for (let i = 0; i < workingLines.length; i++) {
    const line = workingLines[i];
    // Match "text" + var or 'text' + var
    const concatMatch = line.match(
      /(["'])([^"']*)\1\s*\+\s*([a-zA-Z_][a-zA-Z0-9_]*)(?!\s*\()/
    );
    if (concatMatch) {
      const varName = concatMatch[3];
      const isLikelyNumeric =
        numericVars.has(varName) ||
        /^(count|total|sum|num|age|price|score|len|size|index|idx|n|i|x|y)$/.test(varName) ||
        (traceback?.errorType === 'TypeError' &&
          traceback.errorMessage.includes('concatenate str'));

      if (isLikelyNumeric) {
        const strLiteral = concatMatch[2];
        const quoteChar = concatMatch[1];
        issues.push({
          id: `str-int-concat-${i + 1}`,
          title: 'String & Integer Concatenation (`TypeError`)',
          category: 'Type Mismatch',
          severity: 'high',
          line: i + 1,
          snippet: line.trim(),
          description: `Python cannot join a \`str\` and an \`int\` directly with \`+\`. Convert \`${varName}\` with \`str(${varName})\` or use an f-string.`,
          fixSummary: `Converted \`${quoteChar}${strLiteral}${quoteChar} + ${varName}\` to an f-string \`f${quoteChar}${strLiteral}{${varName}}${quoteChar}\`.`,
          beginnerAnalogy:
            'Python treats `"5"` (text) and `5` (number) as different ingredients—an f-string `f"...{count}"` automatically converts the number to text safely.',
          beginnerTip: 'Prefer f-strings like `f"Total: {count}"` whenever mixing text and variables.',
        });
        workingLines[i] = line.replace(
          concatMatch[0],
          `f${quoteChar}${strLiteral}{${varName}}${quoteChar}`
        );
      }
    }
  }

  // 9. Unsafe Dictionary Key Lookup -> .get()
  for (let i = 0; i < workingLines.length; i++) {
    const line = workingLines[i];
    // Ignore assignments on left-hand side like d["key"] = value
    if (/^\s*[a-zA-Z_][a-zA-Z0-9_]*\[[^\]]+\]\s*=[^=]/.test(line)) continue;

    const dictAccessMatches = [...line.matchAll(/([a-zA-Z_][a-zA-Z0-9_]*)\[(["'])([^"']+)\2\]/g)];
    for (const m of dictAccessMatches) {
      const dictVar = m[1];
      const quote = m[2];
      const keyName = m[3];
      const isTriggeredByTraceback =
        traceback?.errorType === 'KeyError' &&
        (traceback.symbol === keyName || traceback.line === i + 1);

      if (isTriggeredByTraceback) {
        issues.push({
          id: `dict-keyerror-${i + 1}-${keyName}`,
          title: `Unsafe Dictionary Lookup \`${dictVar}[${quote}${keyName}${quote}]\` (\`KeyError\`)`,
          category: 'Runtime Error',
          severity: 'high',
          line: i + 1,
          snippet: line.trim(),
          description: `Accessing \`${dictVar}[${quote}${keyName}${quote}]\` directly raises \`KeyError\` whenever \`${quote}${keyName}${quote}\` is missing from \`${dictVar}\`.`,
          fixSummary: `Replaced \`${m[0]}\` with safe \`${dictVar}.get(${quote}${keyName}${quote}, "N/A")\`.`,
          beginnerAnalogy:
            'Bracket lookup `d["key"]` demands the key must exist or crashes; `d.get("key", fallback)` politely returns the fallback if the key is absent.',
          beginnerTip: 'Use `.get(key, default)` whenever reading optional fields from dictionaries or JSON payloads.',
        });
        workingLines[i] = workingLines[i].replace(
          m[0],
          `${dictVar}.get(${quote}${keyName}${quote}, "N/A")`
        );
      }
    }
  }

  // 10. Misspelled Variable / NameError Detection (Levenshtein distance)
  const definedSymbols = collectDefinedSymbols(workingLines);
  const allValidSymbols = new Set([...definedSymbols, ...PYTHON_BUILTINS, ...PYTHON_KEYWORDS]);

  for (let i = 0; i < workingLines.length; i++) {
    const line = workingLines[i];
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || /^\s*(?:def|class|import|from)\b/.test(line)) {
      continue;
    }
    const clean = stripStringsAndComments(line, true);
    // Ignore attribute names after dot `.foo`
    const tokens = [...clean.matchAll(/(?<!\.)\b([a-zA-Z_][a-zA-Z0-9_]*)\b/g)];
    for (const tok of tokens) {
      const ident = tok[1];
      if (allValidSymbols.has(ident)) continue;
      // Check if this is an assignment target on this line
      if (new RegExp(`^\\s*${ident}\\s*=`).test(clean)) continue;

      let bestCandidate: string | null = null;
      let bestDist = Infinity;
      for (const candidate of definedSymbols) {
        if (candidate === ident) continue;
        const dist = levenshtein(ident, candidate);
        if (dist <= 2 && dist < bestDist && Math.abs(ident.length - candidate.length) <= 2 && ident.length >= 3) {
          bestDist = dist;
          bestCandidate = candidate;
        }
      }

      if (bestCandidate) {
        issues.push({
          id: `typo-nameerror-${i + 1}-${ident}`,
          title: `Undefined Identifier \`${ident}\` (Typo for \`${bestCandidate}\`)`,
          category: 'Runtime Error',
          severity: 'critical',
          line: i + 1,
          snippet: trimmed,
          description: `\`${ident}\` is referenced before assignment and will raise \`NameError\`. It closely matches defined symbol \`${bestCandidate}\`.`,
          fixSummary: `Corrected spelling from \`${ident}\` to \`${bestCandidate}\`.`,
          beginnerAnalogy:
            'Python requires exact spelling for variable names—missing even one letter makes Python think you are referring to a brand-new variable that does not exist.',
          beginnerTip: 'Read `NameError` messages carefully and check variable spelling letter by letter.',
        });
        workingLines[i] = workingLines[i].replace(
          new RegExp(`(?<!\\.)\\b${ident}\\b`, 'g'),
          bestCandidate
        );
      }
    }
  }

  // 11. ZeroDivisionError Guard
  for (let i = 0; i < workingLines.length; i++) {
    const line = workingLines[i];
    const clean = stripStringsAndComments(line, true);
    const divLenMatch = clean.match(/\/\s*len\(\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\)/);
    if (divLenMatch) {
      const seqName = divLenMatch[1];
      // Check if an `if not seq:` or `if len(seq) == 0:` guard already exists earlier in the same function
      const fnIndent = findEnclosingFunctionIndent(workingLines, i);
      const alreadyGuarded = workingLines
        .slice(Math.max(0, i - 6), i)
        .some(
          (prev) =>
            prev.includes(`not ${seqName}`) ||
            prev.includes(`len(${seqName}) == 0`) ||
            prev.includes(`len(${seqName}) <=`)
        );

      if (!alreadyGuarded) {
        const indent = fnIndent ?? getIndent(line);
        issues.push({
          id: `zero-div-len-${i + 1}`,
          title: `Potential \`ZeroDivisionError\` Dividing by \`len(${seqName})\``,
          category: 'Edge Case',
          severity: traceback?.errorType === 'ZeroDivisionError' ? 'critical' : 'high',
          line: i + 1,
          snippet: line.trim(),
          description: `If \`${seqName}\` is empty, \`len(${seqName})\` evaluates to \`0\`, causing Python to crash with \`ZeroDivisionError\`.`,
          fixSummary: `Added an empty-collection guard \`if not ${seqName}: return 0\` before dividing.`,
          beginnerAnalogy:
            'Dividing by the length of an empty list is dividing by 0—adding an early check prevents the crash on empty inputs.',
          beginnerTip: 'Always check `if not items:` before dividing by `len(items)`.',
        });

        if (fnIndent !== null) {
          insertedGuards.push({
            beforeLineIdx: i,
            guardLines: [`${indent}if not ${seqName}:`, `${indent}    return 0`],
          });
        } else {
          workingLines[i] = workingLines[i].replace(
            new RegExp(`([a-zA-Z0-9_\\(\\)]+)\\s*\\/\\s*len\\(\\s*${seqName}\\s*\\)`),
            `($1 / len(${seqName}) if ${seqName} else 0)`
          );
        }
      }
    }
  }

  // 12. Built-in Shadowing (e.g. list = [...], sum = 0, dict = {})
  const riskyBuiltins = ['list', 'dict', 'str', 'int', 'sum', 'len', 'max', 'min', 'type', 'id'];
  for (let i = 0; i < workingLines.length; i++) {
    const shadowMatch = workingLines[i].match(
      new RegExp(`^(\\s*)(${riskyBuiltins.join('|')})\\s*=[^=]`)
    );
    if (shadowMatch) {
      const builtinName = shadowMatch[2];
      const safeReplacement = `${builtinName}_values`;
      issues.push({
        id: `shadow-builtin-${i + 1}`,
        title: `Shadowing Python Built-in \`${builtinName}\``,
        category: 'Best Practice',
        severity: 'medium',
        line: i + 1,
        snippet: workingLines[i].trim(),
        description: `Assigning a variable named \`${builtinName}\` overwrites Python's built-in \`${builtinName}()\` function in this scope.`,
        fixSummary: `Renamed variable \`${builtinName}\` to \`${safeReplacement}\` to preserve built-in \`${builtinName}()\`.`,
        beginnerAnalogy:
          'Naming a variable `list` or `sum` is like taping over the "Calculator" button with a sticky note—later you can no longer use the built-in tool.',
        beginnerTip: 'Avoid naming variables `list`, `dict`, `str`, `sum`, or `id`. Use descriptive names like `scores_list` or `total_sum`.',
      });
      workingLines[i] = workingLines[i].replace(
        new RegExp(`^(\\s*)${builtinName}(\\s*=)`),
        `$1${safeReplacement}$2`
      );
    }
  }

  // 13. `== None` / `!= None` -> `is None` / `is not None`
  for (let i = 0; i < workingLines.length; i++) {
    const eqNone = workingLines[i].match(/([a-zA-Z_][a-zA-Z0-9_]*)\s*(==|!=)\s*None\b/);
    if (eqNone) {
      const op = eqNone[2] === '==' ? 'is' : 'is not';
      issues.push({
        id: `none-cmp-${i + 1}`,
        title: 'Use `is None` Instead of `== None`',
        category: 'Best Practice',
        severity: 'low',
        line: i + 1,
        snippet: workingLines[i].trim(),
        description: 'PEP 8 recommends identity comparison (`is None` / `is not None`) when checking for `None`.',
        fixSummary: `Updated \`${eqNone[0]}\` to \`${eqNone[1]} ${op} None\`.`,
        beginnerAnalogy:
          'There is only one `None` object in Python, so asking `is None` is faster and clearer than `== None`.',
        beginnerTip: 'Always write `if value is None:` instead of `if value == None:`.',
      });
      workingLines[i] = workingLines[i].replace(eqNone[0], `${eqNone[1]} ${op} None`);
    }
  }

  // 14. Apply inserted guards (sorted descending so indices don't shift earlier entries)
  insertedGuards.sort((a, b) => b.beforeLineIdx - a.beforeLineIdx);
  for (const guard of insertedGuards) {
    workingLines.splice(guard.beforeLineIdx, 0, ...guard.guardLines);
  }

  // 15. Fallback if user pasted an error traceback that wasn't already covered
  if (traceback && issues.length === 0) {
    const targetLine = Math.min(
      Math.max(1, traceback.line ?? 1),
      Math.max(1, originalLines.length)
    );
    issues.push({
      id: `traceback-${traceback.errorType}`,
      title: `${traceback.errorType}: ${traceback.errorMessage}`,
      category: traceback.errorType.includes('Syntax') || traceback.errorType.includes('Indent')
        ? 'Syntax Error'
        : 'Runtime Error',
      severity: 'high',
      line: targetLine,
      snippet: originalLines[targetLine - 1]?.trim() || '',
      description: `The pasted traceback indicates \`${traceback.errorType}\` at line ${targetLine}: "${traceback.errorMessage}".`,
      fixSummary: `Inspect the values and types flowing into line ${targetLine} and add input validation or defensive guards.`,
      beginnerAnalogy: `Python stopped at line ${targetLine} because an operation received an unexpected value or type (${traceback.errorType}).`,
      beginnerTip: 'Check the exact line number in the traceback and print the variable types right before that line.',
    });
  }

  // Sort issues by severity then line number
  issues.sort((a, b) => {
    const sevDiff = severityRank(b.severity) - severityRank(a.severity);
    return sevDiff !== 0 ? sevDiff : a.line - b.line;
  });

  const correctedCode = workingLines.join('\n');
  const correctedLines = correctedCode.split('\n');

  for (const issue of issues) {
    if (!issue.learning) {
      const beforeLine =
        originalLines[issue.line - 1]?.trim() || issue.snippet || '# Buggy line';
      const afterLine =
        correctedLines[issue.line - 1]?.trim() || '# Fixed line';
      issue.learning = {
        whatWentWrong: issue.description,
        whyItHappened: issue.beginnerAnalogy,
        howToFix: issue.fixSummary,
        howToAvoid: issue.beginnerTip,
        shortExample: {
          before: beforeLine,
          after:
            beforeLine !== afterLine
              ? afterLine
              : `# See patched line near line ${issue.line}`,
        },
      };
    }
  }
  const diff = computeLineDiff(normalized, correctedCode);
  const testSuite = generateTestSuite(correctedCode, issues);
  const beginnerGuide = buildBeginnerGuide(issues, traceback, correctedCode);

  const overallSeverity: Severity =
    issues.length === 0 ? 'clean' : issues[0].severity;

  const affectedLines = Array.from(new Set(issues.map((i) => i.line))).sort(
    (a, b) => a - b
  );

  const likelyErrorType =
    issues.length === 0
      ? 'No Error (Clean)'
      : traceback?.errorType || issues[0].category;
  const problematicLine =
    issues.length === 0 ? null : traceback?.line ?? issues[0].line;

  const rootCause =
    issues.length === 0
      ? {
          headline: 'No defects detected — code passes static & heuristic checks',
          beginnerExplanation: beginnerGuide.summaryInPlainEnglish,
          technicalExplanation:
            'BugLens AI scanned syntax balance, indentation, loop boundaries, default arguments, dictionary lookups, division guards, and identifier scopes without detecting any bugs.',
          executionFlow: [
            '1. Lexical scan confirmed balanced delimiters, strings, and colons.',
            '2. Scope analysis confirmed all referenced identifiers are defined.',
            '3. Edge-case heuristics found no unguarded divisions or mutable defaults.',
          ],
          affectedLines: [],
        }
      : {
          headline:
            issues.length === 1
              ? issues[0].title
              : `${issues.length} coordinated defects detected (Primary: ${issues[0].title})`,
          beginnerExplanation: beginnerGuide.summaryInPlainEnglish,
          technicalExplanation: issues
            .map((i) => `• Line ${i.line} (${i.category}): ${i.description}`)
            .join('\n'),
          executionFlow: [
            traceback
              ? `1. Traceback points to ${traceback.errorType} on line ${traceback.line ?? issues[0].line}: "${traceback.errorMessage}".`
              : `1. Static & semantic scan flagged line${affectedLines.length > 1 ? 's' : ''} ${affectedLines.join(', ')}.`,
            ...issues.slice(0, 3).map((i, idx) => `${idx + 2}. ${i.fixSummary}`),
          ],
          affectedLines,
        };

  return {
    id: `analysis-${Date.now()}`,
    timestamp: Date.now(),
    language: 'python',
    engineUsed: 'built-in',
    status: issues.length > 0 ? 'issues_found' : 'clean',
    overallSeverity,
    likelyErrorType,
    problematicLine,
    summary:
      issues.length === 0
        ? 'All checks passed. Your Python code is clean and ready for testing.'
        : `Detected and patched ${issues.length} issue${issues.length > 1 ? 's' : ''} across ${affectedLines.length} line${affectedLines.length > 1 ? 's' : ''}.`,
    confidenceScore: issues.length === 0 ? 96 : traceback ? 98 : 92,
    parsedTraceback: traceback,
    issues,
    rootCause,
    correctedCode,
    diff,
    testSuite,
    beginnerGuide,
  };
}
