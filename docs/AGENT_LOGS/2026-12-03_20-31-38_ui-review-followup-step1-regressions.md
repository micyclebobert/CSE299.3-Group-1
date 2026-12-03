Title: UI review follow-up Step 1 — regressions and visible defects

Summary:
- Breakpoint Predicates panel was dead because initDebuggerPredicates ran before the panel was attached; lookups are now scoped to the container (falls back to document for stub containers).
- Sample button resamples again: AppController.resample() bumps a sample epoch included in the histogram cache key.
- Row entanglement glow capped at 0.22 opacity so gates and target glyphs stay readable.
- Status messages fade after 6 s so they stop covering the inspector.
- Toolbar is sticky under the sticky editor title.
- "Clear Saved Data" renamed "Clear Saved Circuit" (it only clears the circuit key) and no longer reports success after a failure.
- Selecting/clearing a gate redraws the canvas so the highlight is correct.
- Tests added for the detached predicate panel, resample epoch and glow cap.
Verification: npm run lint clean; npm test 1211 pass, 0 fail, 22 skipped.
Not yet done: Step 2 (partial items: aux qubit sync, moveGate anti-controls, cursor, regime gating, geometry, Bloch projection, listeners, keyboard subcircuit delete) and Step 3 (tests/hygiene).
