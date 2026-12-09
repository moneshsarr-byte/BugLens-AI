import { TracebackInfo } from '../types/analysis';

const ERROR_PATTERN =
  /([A-Za-z_][A-Za-z0-9_]*(?:Error|Exception|Warning)):\s*(.+)$/m;
const FILE_LINE_PATTERN = /File\s+"[^"]+",\s+line\s+(\d+)/g;
const GENERIC_LINE_PATTERN = /\bline\s+(\d+)\b/i;

/**
 * Extracts structured exception type, message, deepest stack frame line number,
 * and referenced identifier/key from a Python traceback or single-line error.
 */
export function parsePythonTraceback(rawError: string): TracebackInfo | undefined {
  const trimmed = rawError.trim();
  if (!trimmed) return undefined;

  const errorMatch = trimmed.match(ERROR_PATTERN);
  const errorType = errorMatch ? errorMatch[1] : 'RuntimeError';
  const errorMessage = errorMatch ? errorMatch[2].trim() : trimmed.split('\n').pop()?.trim() || trimmed;

  // In a Python traceback, the deepest (last) `File "...", line N` is where the error occurred.
  const lineMatches = [...trimmed.matchAll(FILE_LINE_PATTERN)];
  let line: number | undefined;
  if (lineMatches.length > 0) {
    line = parseInt(lineMatches[lineMatches.length - 1][1], 10);
  } else {
    const genericMatch = trimmed.match(GENERIC_LINE_PATTERN);
    if (genericMatch) {
      line = parseInt(genericMatch[1], 10);
    }
  }

  // Extract quoted symbol name if present, e.g., name 'foo' is not defined or KeyError: 'role'
  let symbol: string | undefined;
  const nameMatch = errorMessage.match(/name\s+'([^']+)'/);
  const keyMatch = errorType === 'KeyError' ? errorMessage.match(/^['"]?([^'"]+)['"]?$/) : null;
  const attrMatch = errorMessage.match(/has no attribute\s+'([^']+)'/);
  const localMatch = errorMessage.match(/local variable\s+'([^']+)'/);

  if (nameMatch) symbol = nameMatch[1];
  else if (keyMatch) symbol = keyMatch[1];
  else if (attrMatch) symbol = attrMatch[1];
  else if (localMatch) symbol = localMatch[1];

  return {
    errorType,
    errorMessage,
    line,
    symbol,
    raw: trimmed,
  };
}
