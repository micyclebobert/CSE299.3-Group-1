Title: P1 #1 and P1 #2 — Ollama health check and automatic model fallback

Summary:
Implemented P1 #1 (Ollama health check) and P1 #2 (automatic model fallback) in src/ai/AIExplainer.js and src/ai/AIBuilder.js per docs/ai.md.

P1 #1 — Ollama health check: Added `checkOllamaHealth()` and `listOllamaModels()` helpers that probe `http://localhost:11434/api/tags`. `AIBuilder.build()` runs the health check once before any chat call and returns an actionable error when Ollama is unreachable. `AIExplainer.explain()`/`explainPrompt()` run the health check once and degrade to the existing template fallback when Ollama is down. Configurable via `options.healthCheck` (default true).

P1 #2 — Automatic model fallback: Added `FALLBACK_MODEL = 'qwen2.5:0.5b'`. Both modules now try the primary model, then the fallback model on failure before giving up. Retry semantics per model are preserved.

Tests updated: test/ai/AIBuilder.test.js, test/ai/AIBuilderUI.test.js, test/ai/AIExplainer.test.js mocks now handle the /api/tags health check endpoint and model fallback doubles chat call counts in retry tests.

Verification: `npm run test:ai` — all 124 AI tests pass. `npm run lint` — 0 problems across 213 files. Full `npm test` passes except pre-existing failures unrelated to this change (missing python/CLI paths in cross-validation, and a pre-existing aiExplainerView test failure).
