Title: Complete remaining P0/P1 AI backlog items and update docs/ai.md

Summary:
Completed the remaining P0/P1 AI backlog items from docs/ai.md. All P0, P1, and P2 items are now implemented; only P3 remains.

Code change (src/main.js):
- P1-#3 (cache persistence): Wired up `FileSystemStorage` from `src/ai/Cache.js` as a write-through backing store for the content-addressed cache. Loaded via `loadLeaf('./ai/Cache.js')` so deleting `ai/` degrades gracefully to in-memory cache (preserves the deletable-leaf rule — only a ~2-line diff in main.js). `node:fs` is imported only when `process.versions.node` exists; browsers stay in-memory-only. Cache directory: `.dump/ai-cache`. Uses `const` with an async IIFE to comply with AGENTS.md §8 (zero module-level mutable state).

Docs change (docs/ai.md):
- Marked all P0 items (A–D) as Done with fix notes.
- Marked all P1 items (1–5) as Done with fix notes, including P1-#3 just implemented.
- Marked all P2 items (6–9) as Done with fix notes (implemented in prior worktree merges).
- Updated Section 3 (Suggested Order) to reflect P0–P2 complete; only P3 (#10–#12) remains.
- Section 4 (Architectural Constraints) updated to note `FileSystemStorage` integration also goes through `loadLeaf`.

Verification:
- All 158 AI unit tests pass (`node --test test/ai/`).
- Full `npm test`: 1488 tests, 1411 pass, 70 fail, 7 skipped. All 70 failures are pre-existing environmental issues unrelated to these changes: qiskit cross-validation tests (Qiskit not installed / doubled Windows path) and one `test/ui/aiExplainerView.test.js` assertion (Ollama is running, so `explain()` returns LLM prose instead of the template fallback containing the literal "X-axis rotation").
- No new files created; only `src/main.js` and `docs/ai.md` modified.
