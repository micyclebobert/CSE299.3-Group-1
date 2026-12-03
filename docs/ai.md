# docs/ai.md — SimQC AI Subsystem Gap & Priority Report

Source: `src/ai/`, `src/ui/aiExplainerView.js`, `src/ui/ioAnalyzerView.js`, `src/ui/BrowserUIAI.js`, `src/main.js`, `AI_INTERFACE.md`, `CONVENTIONS.md`, `SOURCE_OF_TRUTH.md §8`.

---

## 1. Current State — Already Implemented

Per `AI_INTERFACE.md` and `SOURCE_OF_TRUTH.md §8` (build Step 11, built last), the AI subsystem is a **discardable feature leaf** imported exclusively by `src/main.js` via dynamic `import()` with try/catch. Deleting `ai/` requires at most a 2-line diff in `main.js`.

| Capability | Module | Status |
|---|---|---|
| Circuit Explainer (LLM via Ollama + deterministic template fallback) | `AIExplainer.js` | Done |
| Sparse Top-k state grounding (never full 2^n vector) | `SparseSummary.js` | Done |
| Content-addressed SHA-256 explanation cache | `Cache.js` | Done |
| I/O causal analysis (pure + optional LLM enrich) | `IOAnalyzer.js` | Done |
| Circuit builder from natural language (stretch/non-guaranteed) | `AIBuilder.js` | Done |
| UI state machines (Builder, I/O Analyzer) | `AIBuilderUI.js`, `IOAnalyzerUI.js` | Done |
| Browser wiring + explainer / analyzer views | `BrowserUIAI.js`, `aiExplainerView.js`, `ioAnalyzerView.js` | Done |
| Lazy leaf registry | `registry.js` | Done |
| `main.js` dynamic leaf import + exports | `main.js` | Done |
| 1:1 test mirroring (`test/ai/*.test.js`) | All `test/ai/` | Done |

---

## 2. Priority Backlog

### P0 — Must Fix (Correctness / Performance Bugs)

Violate stated architectural invariants or produce silently wrong behavior.

| # | Issue | Module | Why P0 |
|---|---|---|---|
| A | `SparseSummary.sparseSummary()` copies the entire `re`/`im` buffer (O(2^n) allocation + copy on every call) | `SparseSummary.js` | Directly contradicts the zero-allocation kernel principle (`CONVENTIONS.md §7`). For larger n this dominates summary cost. |
| B | `IOAnalyzer.enrichWithLLM()` discards the `analysis` object — passes raw `instructions` to `AIExplainer` instead of the computed causal chain | `IOAnalyzer.js` | The entire purpose of IOAnalyzer is causal grounding; the LLM never sees the input/output row tags or causal summary it just computed. Functional gap. |
| C | `extractJson()` is fragile — balances first `{` to last `}` across potentially multi-object model output | `AIBuilder.js` | Can return the wrong JSON object or fail silently when the model emits prose + JSON. Produces incorrect circuits from AIBuilder. |
| D | Cache key inconsistency — `AIBuilderUI.build()` computes its key inline instead of using `Cache.computeKey()` | `AIBuilderUI.js` | Inconsistent key construction risks cache misses/hits mismatches with `AIExplainer`, breaking the content-addressed cache contract. |

---

### P1 — High (Major UX / Functional Gaps)

| # | Issue | Module | Why P1 |
|---|---|---|---|
| 1 | No Ollama health check — blind `POST /api/chat`; users get opaque template fallback instead of actionable "Ollama not running" / "model not pulled" | `AIExplainer.js`, `AIBuilder.js` | Poor UX; no way to distinguish "LLM chose not to answer" from "Ollama is down." |
| 2 | No automatic model fallback — if `qwen2.5:3b` is unavailable, hard failure to template | `AIExplainer.js`, `AIBuilder.js` | Low-effort resilience improvement; try a smaller model before giving up. |
| 3 | Cache is in-memory only — lost on page refresh (browser) or process restart (Node) | `Cache.js` | Cache contract (`AI_INTERFACE.md §4.4`) implies repeat explanations skip the LLM, but that only works within a single session. |
| 4 | Marginals computation is unconditional — O(2^n × n) pass runs even when only top-k probabilities are needed | `SparseSummary.js` | Easy performance win; add an `includeMarginals` flag. |
| 5 | `num_ctx` is hardcoded to 4096 — no configurability for large circuit JSON prompts | `AIExplainer.js`, `AIBuilder.js` | Large circuits may exceed context; small circuits waste memory. Should be an option. |

---

### P2 — Medium (Polish / Feature Parity)

| # | Issue | Module | Why P2 |
|---|---|---|---|
| 6 | No streaming support — `stream: false` hardcoded; long explanations block until complete | `AIExplainer.js`, `AIBuilder.js` | Improves perceived latency in the browser, but not a correctness issue. |
| 7 | `AIBuilder` doesn't enforce qubit limits — no max-qubit guard at the builder layer | `AIBuilder.js` | Safety guard; browser check exists only in `BrowserUIAI.js`. |
| 8 | No prompt template versioning mechanism — `promptVersion = '1'` baked in, no template registry | `Cache.js`, `AIExplainer.js` | Cache correctness/audit trail; bump when prompt construction changes. |
| 9 | `AIExplainer` has no per-step boundary concept — no way to explain a single step vs. final state | `AIExplainer.js` | Feature parity with `IOAnalyzerUI` (`stateBoundary: 'final' | 'step'`). |

---

### P3 — Low (Future / Optional)

| # | Issue | Module | Why P3 |
|---|---|---|---|
| 10 | No batch/cache warming — no API to pre-compute explanations for multiple circuits | `ai/` | Nice-to-have; on-demand is sufficient for now. |
| 11 | No differential/cross-validation testing for AI-generated circuits — no Python reference to validate `AIBuilder` output state vectors | `test/`, `scripts/` | The CLI differential pipe exists for gates but not AI-generated circuits. |
| 12 | Cache key doesn't include sparse summary identity — `k`, `probThreshold`, `numQubits` not in key input | `Cache.js`, `AIExplainer.js` | Edge case; two circuits with identical JSON but different summary params would collide. |

---

## 3. Suggested Order to Tackle

1. **Fix P0 first** (A–D) — correctness/performance issues within `src/ai/`, low risk, respect the discardable-leaf boundary.
2. **Then P1 #1 and #3** — Ollama health check + cache persistence give the biggest UX lift.
3. **Then P1 #4** — optional marginals flag is a quick performance win.
4. **P2 and P3** can be deferred until the core explainer/builder flow is solid.

All of these are confined to `src/ai/` (and optionally `src/ui/`), so none of them break the rule that deleting `ai/` requires only a ~2-line diff in `main.js`.

---

## 4. Architectural Constraints to Preserve

- **Zero inter-feature edges**: `ai/` never imports `debugger/` or `inspector/`; it only reads `StepTrace` (produced by `sim/Evaluator.js`, owned by no feature).
- **Zero DOM**: All `ai/` modules run in bare Node.js.
- **Deletable**: `ai/` is loaded dynamically in `main.js` via `loadLeaf('./ai/registry.js')` + `registry.get(...)`. Removing the folder requires only removing those import/instantiation lines in `main.js`.
- **Sparse grounding**: Per `CONVENTIONS.md §11`, full `2^n` state vectors are never sent to Ollama — only Top-k (k=16) basis states above `1e-4` probability plus per-row marginals/entropy.
