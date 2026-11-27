Title: SimQC Remaining QA Implementation Complete

Summary:
Implemented all remaining QA work from docs/Plans/UI.md TODO section across 8 groups (A-I). Key changes:

**Wave 1 — Audit-derived blockers (B-01…B-11) + P0-14:**
- B-01: DJ test oracle parameterized by `n` (n=1/2/3), asserts oracle targets row n
- B-02: Renamed step-trace-apply.js→stepTraceApply.js, step-trace-compare.js→stepTraceCompare.js (camelCase primaries)
- B-03: Added SWAP-with-controls check to stepTraceApply.js matching Evaluator dispatch
- B-04: GateRegistry tuples frozen at registration, copies returned by getFixedGate, duplicate freeze removed
- B-05: CLI cap guard uses isAllowed(n), distinct invalid-count vs over-cap messages
- B-06: New test/cli/cli.test.js with 25-qubit refusal + 24-qubit allowed cases
- B-07: Documented CLI output envelope policy in cli/cli.js
- B-08: SparseSummary k/probThreshold/sl validation and clamping
- B-09: Deleted dead src/core/SparseSummary.js and its test
- B-10: registry.js rethrows non-module-not-found errors
- B-11: Removed unused StateVector import from StepTrace.js
- P0-14: getStepTrace() returns copied immutable snapshot; currentCircuit returns frozen Circuit facade

**Wave 3 — P0 acceptance gaps + Q-02/Q-04/Q-06:**
- P0-02: Shots upper bound (MAX_SHOTS=100000) + browser-path regression tests
- P0-05: Fixed ioAnalyzerView.js currentState getter (object getter, not function call)
- P0-07: #ai-selected-step input/change listeners; canonical top-16 terms (not 8)
- P0-11: 20-qubit Builder cap via getQubitLimitStatus; CLI uses isAllowed(n)
- P0-13: Eliminated new Cache() fallbacks; cache hit/miss exposed in I/O Analyzer UI
- Q-02: All 15 filename→primary-export mismatches reconciled with export { initX as x } aliases
- Q-04: Single canonical URLCodec; removed duplicate wrapping from main.js
- Q-06: UI.md tracker updated (exactly one DONE/QA/TODO)

**Wave 4+ — Editor, inspector, panels, persistence:**
- E-03: Canvas tabindex="0", arrow traversal, Enter/Space placement, focus styling
- E-06/E-07: Add/remove row/column buttons; Clear Circuit / New Circuit distinct buttons
- V-04: Density matrix ρ_q rendered per qubit row in Inspector State tab
- V-08: Prev-step, Play/Pause, Run-to-Prev-BP buttons
- C-04: setExportCode called after AI Builder replacement
- C-06: Privacy disclosure text in index.html
- C-07: AI Builder retry, error details, replacement confirmation
- P-01: Resize handle wired to PanelModel.resizeRegion()
- P-03: Responsive breakpoints 320×568 through 1280×720
- P-04: saveLayout/loadLayout wired to localStorage

**Test results:** npm test: 1143 tests, 0 failures, 23 skipped.
**Files:** 42 changed (27 modified, 15 deleted, 5 new/untracked including renames).
**Commit:** Not committed (not explicitly asked).