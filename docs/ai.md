# docs/ai.md — SimQC AI Subsystem Gap & Priority Report

Source: `src/ai/`, `src/ui/analysis/analyses/explainAIAnalysis.js`, `src/ui/panel/AIStatus.js`, `src/ui/shell/insightsSetup.js`, `src/_main.js`, `AI_INTERFACE.md`, `CONVENTIONS.md`, `SOURCE_OF_TRUTH.md §8`.

---

## 1. Current State — Already Implemented

Per `AI_INTERFACE.md` and `SOURCE_OF_TRUTH.md §8` (build Step 11, built last), the AI subsystem is a **discardable feature leaf** imported exclusively by `src/_main.js` via dynamic `import()` with try/catch. Deleting `ai/` requires at most a 2-line diff in `_main.js`.

| Capability | Module | Status |
|---|---|---|
| Circuit Explainer (LLM via Ollama + deterministic template fallback) | `AIExplainer.js` | Done |
| Sparse Top-k state grounding (never full 2^n vector) | `SparseSummary.js` | Done |
| Content-addressed SHA-256 explanation cache | `Cache.js` | Done |
| I/O causal analysis (pure + optional LLM enrich) | `IOAnalyzer.js` | Done |
| Circuit builder from natural language (stretch/non-guaranteed) | `AIBuilder.js` | Done |
| UI state machines (Builder, I/O Analyzer) | `AIBuilderUI.js`, `IOAnalyzerUI.js` | Done |
| Browser wiring + explainer / analyzer views | `ui/shell/insightsSetup.js`, `ui/analysis/analyses/explainAIAnalysis.js`, `ui/panel/AIStatus.js` (replaces the former `BrowserUIAI.js`, `aiExplainerView.js`, `ioAnalyzerView.js`) | Done |
| Lazy leaf registry | `registry.js` | Done |
| `_main.js` dynamic leaf import + exports | `_main.js` | Done |
| 1:1 test mirroring (`test/ai/*.test.js`) | All `test/ai/` | Done |

---

## 2. Priority Backlog

All P0, P1, and P2 items are complete. Only P3 remains.

### P0 — Must Fix (Correctness / Performance Bugs) — All Done

| # | Issue | Module | Status | How fixed |
|---|---|---|---|---|
| A | `SparseSummary.sparseSummary()` copies the entire `re`/`im` buffer (O(2^n) allocation + copy on every call) | `SparseSummary.js` | Done | Reads amplitudes via `state.getRe(i)`/`state.getIm(i)` facade; `computeMarginals` takes the zero-allocation path when a state facade is passed. |
| B | `IOAnalyzer.enrichWithLLM()` discards the `analysis` object — passes raw `instructions` to `AIExplainer` instead of the computed causal chain | `IOAnalyzer.js` | Done | Builds the prompt from `analysis.summary` + `analysis.causalChain`; test verifies causal chain is passed to the explainer. |
| C | `extractJson()` is fragile — balances first `{` to last `}` across potentially multi-object model output | `AIBuilder.js` | Done | Brace-depth scanning with string/escape tracking; tries each `{` candidate until one parses. |
| D | Cache key inconsistency — `AIBuilderUI.build()` computes its key inline instead of using `Cache.computeKey()` | `AIBuilderUI.js` | Done | Uses `Cache.computeKey(...)` for the builder cache key. |

---

### P1 — High (Major UX / Functional Gaps) — All Done

| # | Issue | Module | Status | How fixed |
|---|---|---|---|---|
| 1 | No Ollama health check — blind `POST /api/chat`; users get opaque template fallback instead of actionable "Ollama not running" / "model not pulled" | `AIExplainer.js`, `AIBuilder.js` | Done | `checkOllamaHealth()` probed before chat calls; actionable error surfaced on failure. |
| 2 | No automatic model fallback — if `qwen2.5:3b` is unavailable, hard failure to template | `AIExplainer.js`, `AIBuilder.js` | Done | Tries primary model, then `FALLBACK_MODEL` (`qwen2.5:0.5b`) on failure. |
| 3 | Cache is in-memory only — lost on page refresh (browser) or process restart (Node) | `Cache.js`, `_main.js` | Done | `FileSystemStorage` wired in `_main.js` via `loadLeaf` + `node:fs` for Node.js; browsers stay in-memory. Write-through backing store persists across restarts. |
| 4 | Marginals computation is unconditional — O(2^n × n) pass runs even when only top-k probabilities are needed | `SparseSummary.js` | Done | `includeMarginals` parameter (default `true`) on `sparseSummary()` / `SparseSummary.summarize()`; pass `false` to skip the marginals pass. |
| 5 | `num_ctx` is hardcoded to 4096 — no configurability for large circuit JSON prompts | `AIExplainer.js`, `AIBuilder.js` | Done | `options.num_ctx` passed through to `callOllami`; defaults to `DEFAULT_NUM_CTX` (4096) when unset. |

---

### P2 — Medium (Polish / Feature Parity) — All Done

| # | Issue | Module | Status | How fixed |
|---|---|---|---|---|
| 6 | No streaming support — `stream: false` hardcoded; long explanations block until complete | `AIExplainer.js`, `AIBuilder.js`, `ollama.js` | Done | `stream: true` / `onChunk` forwarded through to `callOllami`; NDJSON chunk reading in `ollama.js`. |
| 7 | `AIBuilder` doesn't enforce qubit limits — no max-qubit guard at the builder layer | `AIBuilder.js` | Done | `numQubits > HARD_CLI_CAP` returns `{ok: false}` before any Ollama call. |
| 8 | No prompt template versioning mechanism — `promptVersion = '1'` baked in, no template registry | `Cache.js`, `AIExplainer.js`, `ollama.js` | Done | `PROMPT_VERSION = '1'` included in cache key input; bumping invalidates stale entries. |
| 9 | `AIExplainer` has no per-step boundary concept — no way to explain a single step vs. final state | `AIExplainer.js` | Done | `stateBoundary` (`'final'` \| `'step'`) + `selectedStep` filter instructions at build-prompt time. |

---

### P3 — Low (Future / Optional)

| # | Issue | Module | Why P3 |
|---|---|---|---|
| 10 | No batch/cache warming — no API to pre-compute explanations for multiple circuits | `ai/` | Nice-to-have; on-demand is sufficient for now. |
| 11 | No differential/cross-validation testing for AI-generated circuits — no Python reference to validate `AIBuilder` output state vectors | `test/`, `scripts/` | The CLI differential pipe exists for gates but not AI-generated circuits. |
| 12 | Cache key doesn't include sparse summary identity — `k`, `probThreshold`, `numQubits` not in key input | `Cache.js`, `AIExplainer.js` | Edge case; two circuits with identical JSON but different summary params would collide. |

---

## 3. Suggested Order to Tackle

P0, P1, and P2 are complete. Remaining work is P3 only:

1. **P3 #11** — differential/cross-validation testing for AI-generated circuits (would extend the CLI differential pipe to `AIBuilder` output).
2. **P3 #12** — include sparse summary parameters (`k`, `probThreshold`, `numQubits`) in the cache key input to prevent collisions.
3. **P3 #10** — batch/cache warming API (lowest priority; on-demand is sufficient).

All of these are confined to `src/ai/` (and optionally `src/ui/`), so none of them break the rule that deleting `ai/` requires only a ~2-line diff in `_main.js`.

---

## 4. Architectural Constraints to Preserve

- **Zero inter-feature edges**: `ai/` never imports `debugger/` or `inspector/`; it only reads `StepTrace` (produced by `sim/Evaluator.js`, owned by no feature).
- **Zero DOM**: All `ai/` modules run in bare Node.js.
- **Deletable**: `ai/` is loaded dynamically in `_main.js` via `loadLeaf('./ai/registry.js')` + `registry.get(...)`. Removing the folder requires only removing those import/instantiation lines in `_main.js`. The `FileSystemStorage` integration in `_main.js` also goes through `loadLeaf`, so deleting `ai/` degrades gracefully to in-memory cache.
- **Sparse grounding**: Per `CONVENTIONS.md §11`, full `2^n` state vectors are never sent to Ollama — only Top-k (k=16) basis states above `1e-4` probability plus per-row marginals/entropy.
