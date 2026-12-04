Title: Final codebase inspection: verified fixes across engine, CLI, lint, UI and conventions

Summary:
A whole-codebase review covered a mechanical rule sweep and a per-folder judgment review. Every finding was checked by an independent verifier; findings that were uncertain or disputed went to a three-lens adversarial panel. Changes made:

Engine
- Implemented the test/debug per-gate normalization hook from SOURCE_OF_TRUTH 4.5 and 9.2. Passing `{ checkNorm: true }` to `evaluate()` or `StepTrace` makes each gate throw on NaN or Infinity, and warn and renormalize when drift exceeds 1e-9. It is off by default. New test file: test/sim/stepTraceApply.norm.test.js.
- Dense-mode `StepTrace.verify()` no longer moves the trace.
- Gate control objects are now frozen.
- `subcircuitClosure` uses a null-prototype table, so subcircuits named like `toString` or `constructor` work.

Load paths
- Added `GateRegistry.assertRegisteredGates()`. `deserialize` and `applyCircuit` now validate gate ids and theta before replacing the circuit. Before this, a failed import still overwrote the user's circuit.

CLI
- Output is streamed, byte-identical to before. A 24-qubit circuit (the documented cap) no longer crashes with RangeError, and write errors go to stderr with a non-zero exit.

main.js
- The AI cache storage is now awaited. Before, it was an un-awaited Promise and was silently unused.
- `loadLeaf` no longer swallows real load errors from a leaf that exists.
- Corrected the comment about leaf removal.

Lint
- `stripCode` now understands regex literals. Before, a quote inside a regex hid the rest of the file from every rule.
- `export let` is now flagged.

Editor and debugger
- `moveGate` validates the destination.
- `Debugger.findStepWhere` restores the trace position.
- `Timeline.peekState` matches the StateVectorView shape.

AI
- A stale AI build result is ignored once the inputs change.
- An I/O Analyzer cache hit no longer returns a null sparse summary when state is supplied.
- `callOllami` throws on a streamed error line.

UI
- Markdown links allow only safe URL schemes (XSS fix) and handle nested parentheses.
- The storage migration no longer deletes the breakpoint index.
- Restored layouts are validated and clamped, and applied all-or-nothing.
- Whole-document replacement clears the subcircuit parent stack.
- Home/End no longer leave a subcircuit.
- A context menu with every entry disabled now closes on Escape.
- Duplicate no longer overwrites the clipboard.
- `formatComplex` no longer prints a signed zero or a zero modulus.
- An empty step condition is rejected.
- The screen-reader cell description now works on real Gate instances.
- A palette click after a drag is no longer swallowed.
- Welcome "Recent circuits" lists saved circuits.
- Library import validates items, reports skipped and replaced counts, and export skips unreadable items.
- The coach-mark readouts ring is aligned.

Conventions
- Added filename-matching frozen facades to 39 files and the `ToolbarOverflow` alias. Section 2 exceptions in docs/NamingIssues.md are unchanged.
- Changed `let` to `const` in IOAnalyzer.

Docs
- Renamed the space-named docs to docs/DEAD_CODE_2026-12-03.md and docs/Plans/UI_AUDIT_HISTORICAL.md, and updated their references in docs/Plans/UI.md.
- Recorded the opt-in norm check and the load-boundary gate check in SOURCE_OF_TRUTH.md.

Not changed (verified, but documented design or unreachable)
- GateRegistry's module-level tables. Their API is prescribed by FOLDER_STRUCTURE.md.
- Leaf removal needing more than 2 lines. `loadLeaf` makes removal need zero lines.
- The verb "wire" in identifiers.
- Plain JSDoc tags.
- Supplementary split test files.
- StateVector numQubits range, Debugger's single onBreakpointHit slot, and selection after removeColumn. None is reachable from callers.

npm test: 2225 tests, 2216 pass, 0 fail, 9 skipped (Shor, gated by WITH_SHOR). Lint: 491 files, 0 problems.
