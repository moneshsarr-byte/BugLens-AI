import { describe, expect, it } from 'vitest';
import { validatePythonSyntax } from './pythonAstValidator.mjs';

describe('validatePythonSyntax (Python AST parser)', () => {
  it('passes valid Python syntax', async () => {
    const res = await validatePythonSyntax(`def add(a, b):\n    return a + b\n`);
    expect(res.available).toBe(true);
    expect(res.valid).toBe(true);
    expect(res.error).toBeNull();
  });

  it('fails on SyntaxError and reports line and message', async () => {
    const res = await validatePythonSyntax(`def broken(x)\n    return x\n`);
    expect(res.available).toBe(true);
    expect(res.valid).toBe(false);
    expect(res.error?.type).toBe('SyntaxError');
    expect(res.error?.line).toBe(1);
    expect(res.error?.message).toBeTruthy();
  });

  it('fails on IndentationError', async () => {
    const res = await validatePythonSyntax(`def bad_indent():\nreturn 1\n`);
    expect(res.available).toBe(true);
    expect(res.valid).toBe(false);
    expect(res.error?.type).toBe('IndentationError');
    expect(res.error?.line).toBe(2);
  });

  it('never executes submitted code (runtime crashes pass AST validation)', async () => {
    const dangerousRuntimeCode = `import os\nos._exit(99)\n1 / 0\nraise RuntimeError("boom")\n`;
    const res = await validatePythonSyntax(dangerousRuntimeCode);
    expect(res.available).toBe(true);
    expect(res.valid).toBe(true);
    expect(res.error).toBeNull();
  });
});
