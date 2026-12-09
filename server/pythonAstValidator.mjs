import { spawn } from 'node:child_process';

const AST_CHECK_SCRIPT = `
import sys, ast, json, platform
src = sys.stdin.read()
try:
    ast.parse(src)
    print(json.dumps({
        "available": True,
        "valid": True,
        "pythonVersion": platform.python_version(),
        "error": None
    }))
except SyntaxError as e:
    print(json.dumps({
        "available": True,
        "valid": False,
        "pythonVersion": platform.python_version(),
        "error": {
            "type": type(e).__name__,
            "message": e.msg,
            "line": e.lineno,
            "offset": e.offset,
            "text": (e.text or "").rstrip("\\r\\n")
        }
    }))
`.trim();

function getCandidateCommands() {
  if (process.env.PYTHON_BIN && process.env.PYTHON_BIN.trim()) {
    return [{ cmd: process.env.PYTHON_BIN.trim(), args: ['-c', AST_CHECK_SCRIPT] }];
  }
  if (process.platform === 'win32') {
    return [
      { cmd: 'py', args: ['-3', '-c', AST_CHECK_SCRIPT] },
      { cmd: 'python3', args: ['-c', AST_CHECK_SCRIPT] },
      { cmd: 'python', args: ['-c', AST_CHECK_SCRIPT] },
    ];
  }
  return [
    { cmd: 'python3', args: ['-c', AST_CHECK_SCRIPT] },
    { cmd: 'python', args: ['-c', AST_CHECK_SCRIPT] },
  ];
}

function runAstWithCommand(cmd, args, sourceCode, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      shell: false,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill();
        reject(new Error('Python AST validation timed out.'));
      }
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
    });

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);

      if (code !== 0) {
        reject(new Error(stderr.trim() || `Python exited with code ${code}`));
        return;
      }

      try {
        const parsed = JSON.parse(stdout.trim());
        resolve(parsed);
      } catch {
        reject(new Error('Failed to parse Python AST validator output.'));
      }
    });

    child.stdin.write(sourceCode, 'utf8');
    child.stdin.end();
  });
}

/**
 * Safely validates Python syntax using Python's `ast.parse()` via stdin.
 * Never executes, evals, or imports submitted user code.
 */
export async function validatePythonSyntax(sourceCode) {
  if (typeof sourceCode !== 'string') {
    return {
      available: false,
      valid: null,
      error: null,
      note: 'No source code provided for syntax validation.',
    };
  }

  const candidates = getCandidateCommands();
  let lastError = null;

  for (const candidate of candidates) {
    try {
      const result = await runAstWithCommand(
        candidate.cmd,
        candidate.args,
        sourceCode
      );
      return result;
    } catch (err) {
      lastError = err;
    }
  }

  return {
    available: false,
    valid: null,
    error: null,
    note:
      lastError?.message ||
      'Python AST parser is unavailable in the server environment.',
  };
}
