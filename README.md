# BugLens AI

AI-powered debugging and testing assistant for developers, powered by a secure server-side **Google Gemini API** integration with automatic static-analyzer fallback.

## Features

- **BugLens AI Dark Interface**: Responsive purple & blue accented UI built for laptop and mobile screens.
- **Language Selector**: Supports **Python 3.x** (with upcoming language placeholders).
- **Source Code Editor & Optional Traceback Input**: Line numbers, error-line highlighting, Tab indentation, `Ctrl/Cmd + Enter` shortcut, and curated buggy Python examples.
- **Server-Side Google Gemini Integration (`POST /api/analyze`)**:
  - Reads entered Python code and optional error message/traceback.
  - Identifies the likely programming error and problematic line number.
  - Explains the root cause in beginner-friendly language and technical detail.
  - Generates corrected code with a line-by-line Diff toggle and **Apply Fix to Editor**.
  - Generates **Normal**, **Boundary**, and **Invalid Input** test cases, explaining **why each test case is useful**.
  - Keeps `GEMINI_API_KEY` strictly on the server via `.env` environment variables (never exposed in frontend code or committed to Git).
  - Gracefully handles API failures, rate limits, timeouts, and invalid responses with a built-in static analyzer fallback.
- **Beginner Learning Mode**: Mental models, mistake vs. Pythonic comparisons, step-by-step walkthrough, and interactive Quick Check questions.

## Environment Setup

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Add your Google Gemini API key to `.env`:
   ```env
   GEMINI_API_KEY=your_real_gemini_api_key_here
   GEMINI_MODEL=gemini-2.5-flash
   PORT=3001
   ```
   > **Security note:** `.env` is listed in `.gitignore` so secrets are never committed to GitHub. Never put `VITE_` prefixes on `GEMINI_API_KEY`.

## Run Locally & Deploy

```bash
npm install
npm run dev       # Starts both Express API server (:3001) and Vite frontend (:5173)
```

Production build & start:

```bash
npm test          # Run Vitest unit & server tests
npm run build     # Build frontend bundle into dist/
npm start         # Start Express server serving /api/* and dist/
```
