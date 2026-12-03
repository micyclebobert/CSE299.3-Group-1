Title: Commit uncommitted worktree changes and merge into main

Summary:
Committed uncommitted changes from two Agent Manager worktrees and merged them into `main`.

- `glistening-dresser` (worktree): commit b7deca8 "fix(ai): robust JSON extraction and Cache.computeKey in AI builder" — hardened `extractJson` in src/ai/AIBuilder.js (balanced-brace scanning, string/escape tracking, multi-object handling), switched AIBuilderUI cache key from Cache.sha256Hex to Cache.computeKey, plus matching tests in test/ai/AIBuilder.test.js and test/ai/AIBuilderUI.test.js.
- `superficial-rondeletia` (worktree): commit 1057869 "feat(ai): explainPrompt caching and zero-allocation sparse summary" — added module-level `explainPrompt` with content-addressed Cache and deterministic fallback in src/ai/AIExplainer.js, routed IOAnalyzer.enrichWithLLM through `explainPrompt`, made SparseSummary computeMarginals/sparseSummary read from the state facade (zero-allocation), updated test/ai/IOAnalyzer.test.js.

Both worktree branches were based on a4a9aaa (same as `main`) and touched disjoint files, so both merged cleanly into `main` (fast-forward then a no-conflict merge commit). Main is now at 23ab80c, 3 commits ahead of origin/main. Merged branches and worktrees (glistening-dresser, superficial-rondeletia, flying-raclette) were removed.

Verification:
- npm run test:ai: 99 tests, 9 suites, 0 failures.
- The `test/ui/aiExplainerView.test.js` "gate description keys match registered IDs" failure is pre-existing (fails identically on base commit a4a9aaa, unrelated code paths untouched).
- `test/cross-validation` qiskit failures are environmental (Windows `C:\\C:\\` path bug; qiskit-differential.py/python not found), unrelated to these changes.

Changes are committed locally but not pushed to origin.
