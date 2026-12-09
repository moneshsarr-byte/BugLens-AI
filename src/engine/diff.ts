import { DiffLine } from '../types/analysis';

/**
 * Computes a clean line-by-line diff between original and corrected code
 * using Longest Common Subsequence (LCS) dynamic programming.
 */
export function computeLineDiff(original: string, corrected: string): DiffLine[] {
  const oldLines = original.split('\n');
  const newLines = corrected.split('\n');
  const m = oldLines.length;
  const n = newLines.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (oldLines[i] === newLines[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  let oldNum = 1;
  let newNum = 1;

  while (i < m && j < n) {
    if (oldLines[i] === newLines[j]) {
      result.push({
        type: 'unchanged',
        oldLineNumber: oldNum++,
        newLineNumber: newNum++,
        content: oldLines[i],
      });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({
        type: 'removed',
        oldLineNumber: oldNum++,
        content: oldLines[i],
      });
      i++;
    } else {
      result.push({
        type: 'added',
        newLineNumber: newNum++,
        content: newLines[j],
      });
      j++;
    }
  }

  while (i < m) {
    result.push({
      type: 'removed',
      oldLineNumber: oldNum++,
      content: oldLines[i++],
    });
  }

  while (j < n) {
    result.push({
      type: 'added',
      newLineNumber: newNum++,
      content: newLines[j++],
    });
  }

  return result;
}
