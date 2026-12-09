import React from 'react';

interface Token {
  type: 'keyword' | 'builtin' | 'string' | 'comment' | 'number' | 'func' | 'operator' | 'plain';
  text: string;
}

const KEYWORDS = new Set([
  'False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break',
  'class', 'continue', 'def', 'del', 'elif', 'else', 'except', 'finally', 'for',
  'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal', 'not',
  'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield',
]);

const BUILTINS = new Set([
  'abs', 'all', 'any', 'bool', 'dict', 'enumerate', 'filter', 'float', 'int',
  'isinstance', 'len', 'list', 'map', 'max', 'min', 'open', 'print', 'range',
  'round', 'set', 'sorted', 'str', 'sum', 'tuple', 'type', 'zip',
  'Exception', 'ValueError', 'TypeError', 'KeyError', 'IndexError', 'ZeroDivisionError',
]);

function tokenizePythonLine(line: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < line.length) {
    // Comment
    if (line[i] === '#') {
      tokens.push({ type: 'comment', text: line.slice(i) });
      break;
    }

    // String (including f-string prefix)
    if (
      (line[i] === 'f' || line[i] === 'r' || line[i] === 'b') &&
      (line[i + 1] === '"' || line[i + 1] === "'")
    ) {
      const prefix = line[i];
      const quote = line[i + 1];
      let j = i + 2;
      while (j < line.length) {
        if (line[j] === '\\') {
          j += 2;
          continue;
        }
        if (line[j] === quote) {
          j++;
          break;
        }
        j++;
      }
      tokens.push({ type: 'string', text: prefix + line.slice(i + 1, j) });
      i = j;
      continue;
    }

    if (line[i] === '"' || line[i] === "'") {
      const quote = line[i];
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === '\\') {
          j += 2;
          continue;
        }
        if (line[j] === quote) {
          j++;
          break;
        }
        j++;
      }
      tokens.push({ type: 'string', text: line.slice(i, j) });
      i = j;
      continue;
    }

    // Numbers
    if (/\d/.test(line[i]) && (i === 0 || !/[a-zA-Z0-9_]/.test(line[i - 1]))) {
      let j = i;
      while (j < line.length && /[\d._]/.test(line[j])) j++;
      tokens.push({ type: 'number', text: line.slice(i, j) });
      i = j;
      continue;
    }

    // Identifiers / keywords
    if (/[a-zA-Z_]/.test(line[i])) {
      let j = i;
      while (j < line.length && /[a-zA-Z0-9_]/.test(line[j])) j++;
      const word = line.slice(i, j);
      if (KEYWORDS.has(word)) {
        tokens.push({ type: 'keyword', text: word });
      } else if (BUILTINS.has(word)) {
        tokens.push({ type: 'builtin', text: word });
      } else if (line[j] === '(') {
        tokens.push({ type: 'func', text: word });
      } else {
        tokens.push({ type: 'plain', text: word });
      }
      i = j;
      continue;
    }

    // Operators / punctuation
    if (/[=+\-*/%<>!&|^~:]/.test(line[i])) {
      tokens.push({ type: 'operator', text: line[i] });
      i++;
      continue;
    }

    // Plain characters / whitespace
    let j = i;
    while (
      j < line.length &&
      !/[#"'a-zA-Z0-9_=+\-*/%<>!&|^~:]/.test(line[j])
    ) {
      j++;
    }
    if (j === i) j++;
    tokens.push({ type: 'plain', text: line.slice(i, j) });
    i = j;
  }

  return tokens;
}

const TOKEN_CLASSES: Record<Token['type'], string> = {
  keyword: 'text-violet-400 font-medium',
  builtin: 'text-cyan-300',
  string: 'text-emerald-300',
  comment: 'text-slate-500 italic',
  number: 'text-amber-300',
  func: 'text-blue-300',
  operator: 'text-fuchsia-300',
  plain: 'text-slate-200',
};

export function HighlightedPythonLine({ line }: { line: string }) {
  if (!line) return <span>&nbsp;</span>;
  const tokens = tokenizePythonLine(line);
  return (
    <>
      {tokens.map((tok, idx) => (
        <span key={idx} className={TOKEN_CLASSES[tok.type]}>
          {tok.text}
        </span>
      ))}
    </>
  );
}

interface SyntaxCodeBlockProps {
  code: string;
  showLineNumbers?: boolean;
  highlightLines?: number[];
  maxHeightClass?: string;
}

export const SyntaxCodeBlock: React.FC<SyntaxCodeBlockProps> = ({
  code,
  showLineNumbers = true,
  highlightLines = [],
  maxHeightClass = 'max-h-[420px]',
}) => {
  const lines = code.split('\n');
  const highlightSet = new Set(highlightLines);

  return (
    <div
      className={`overflow-auto rounded-xl border border-white/10 bg-[#080B16] font-mono text-[13px] leading-6 ${maxHeightClass}`}
    >
      <div className="min-w-max py-3">
        {lines.map((line, index) => {
          const lineNum = index + 1;
          const isHighlighted = highlightSet.has(lineNum);
          return (
            <div
              key={index}
              className={`flex px-3 ${
                isHighlighted
                  ? 'bg-violet-500/15 border-l-2 border-violet-400'
                  : 'hover:bg-white/[0.02]'
              }`}
            >
              {showLineNumbers && (
                <span className="w-9 shrink-0 select-none pr-3 text-right text-xs leading-6 text-slate-600">
                  {lineNum}
                </span>
              )}
              <pre className="whitespace-pre font-mono">
                <HighlightedPythonLine line={line} />
              </pre>
            </div>
          );
        })}
      </div>
    </div>
  );
};
