Title: Commit and merge scrawny-umbra and implement-p2-6-and-7 worktrees into main

Summary:
Committed the uncommitted work from two Agent Manager worktrees and merged both into main.

- scrawny-umbra branch (commit 464cfbe): AI explainer state-boundary and prompt-versioning — added stateBoundary/selectedStep prompt filtering, PROMPT_VERSION cache-key invalidation, plus tests and an agent log. Merged into main via commit ca55183 (fast-forward-friendly merge).
- implement-p2-6-and-7 branch (commit e14fa0d): extracted shared Ollama client helpers into src/ai/ollama.js (removing them from AIBuilder.js and AIExplainer.js), added a builder max-qubit guard (HARD_CLI_CAP), streaming support (stream/onChunk), plus tests and an agent log. Merged into main via commit 9f7718b.

A merge conflict in src/ai/AIExplainer.js was resolved by importing the ollama constants/helpers from ollama.js while retaining scrawny-umbra's PROMPT_VERSION, stateBoundary/selectedStep features, and streaming pass-through. The two branches diverged on the same base (08ec8fa == main), so both were committed on their branches then merged into main.

Verification:
- All 65 AI unit tests pass (test/ai/AIExplainer.test.js, AIBuilder.test.js, ollama.test.js), covering the new ollama module, builder max-qubit guard, streaming, state-boundary, and prompt-versioning features.
- Full `npm test` shows failures only in pre-existing environmental categories unrelated to these changes: qiskit cross-validation tests (Qiskit not installed / doubled Windows path) and one test/ui/aiExplainerView.test.js assertion (Ollama is running in this environment, so explain() returns LLM prose rather than the template fallback containing the literal "X-axis rotation"). Both categories are independent of the merged changes.

Both worktrees (.kilo/worktrees/scrawny-umbra, .kilo/worktrees/secretive-gruyere) were removed after merging; git worktree list now shows only main at 9f7718b.
