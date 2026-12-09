import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeWithGemini, GeminiServiceError } from './geminiAnalyzer.mjs';
import { validatePythonSyntax } from './pythonAstValidator.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  // Malformed JSON body handler
  app.use((err, _req, res, next) => {
    if (err instanceof SyntaxError && 'body' in err) {
      return res.status(400).json({
        ok: false,
        code: 'INVALID_REQUEST_JSON',
        message: 'Request body must be valid JSON.',
      });
    }
    return next(err);
  });

  app.get('/api/health', (_req, res) => {
    const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
    const geminiConfigured = Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()
    );
    res.json({
      ok: true,
      geminiConfigured,
      model,
    });
  });

  app.post('/api/analyze', async (req, res) => {
    const { code, errorMessage = '', language = 'python' } = req.body || {};

    if (typeof code !== 'string' || !code.trim()) {
      return res.status(400).json({
        ok: false,
        code: 'MISSING_CODE',
        message: 'Please enter Python source code to analyse.',
      });
    }

    if (code.length > 50000) {
      return res.status(400).json({
        ok: false,
        code: 'CODE_TOO_LARGE',
        message: 'Source code exceeds the 50,000-character limit.',
      });
    }

    if (typeof errorMessage !== 'string') {
      return res.status(400).json({
        ok: false,
        code: 'INVALID_ERROR_MESSAGE',
        message: 'Optional errorMessage must be a string.',
      });
    }

    try {
      const [originalSyntax, analysis] = await Promise.all([
        validatePythonSyntax(code),
        analyzeWithGemini({
          code,
          errorMessage,
          language: typeof language === 'string' ? language : 'python',
        }),
      ]);

      const correctedSyntax = await validatePythonSyntax(analysis.correctedCode);

      return res.json({
        ok: true,
        engine: 'gemini',
        model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
        data: analysis,
        syntaxValidation: {
          original: originalSyntax,
          corrected: correctedSyntax,
        },
      });
    } catch (err) {
      if (err instanceof GeminiServiceError) {
        return res.status(err.status).json({
          ok: false,
          code: err.code,
          message: err.message,
        });
      }
      return res.status(500).json({
        ok: false,
        code: 'INTERNAL_ERROR',
        message: 'An unexpected server error occurred during analysis.',
      });
    }
  });

  app.post('/api/validate-syntax', async (req, res) => {
    const { originalCode, correctedCode } = req.body || {};

    if (typeof originalCode !== 'string') {
      return res.status(400).json({
        ok: false,
        code: 'MISSING_CODE',
        message: 'originalCode must be a string.',
      });
    }

    const [original, corrected] = await Promise.all([
      validatePythonSyntax(originalCode),
      typeof correctedCode === 'string'
        ? validatePythonSyntax(correctedCode)
        : Promise.resolve({
            available: false,
            valid: null,
            error: null,
            note: 'No corrected code supplied.',
          }),
    ]);

    return res.json({
      ok: true,
      syntaxValidation: { original, corrected },
    });
  });

  // Serve built frontend in production if dist/ exists
  if (fs.existsSync(DIST_DIR)) {
    app.use(express.static(DIST_DIR));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  return app;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isDirectRun) {
  const port = Number(process.env.PORT) || 3001;
  const app = createApp();
  app.listen(port, () => {
    const hasKey = Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()
    );
    console.log(
      `[BugLens AI Server] Listening on http://localhost:${port} (Gemini API key: ${
        hasKey ? 'configured' : 'not set — fallback mode active'
      })`
    );
  });
}
