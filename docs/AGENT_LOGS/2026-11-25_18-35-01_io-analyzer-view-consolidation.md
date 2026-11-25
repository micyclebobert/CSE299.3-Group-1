Title: Consolidate I/O Analyzer browser wiring into ioAnalyzerView.js

Summary:
Rewrote src/ui/ioAnalyzerView.js as the single source of truth for I/O Analyzer
browser wiring. initIOAnalyzerView(app, ioInputRowsEl, ioOutputRowsEl, ioOutputEl)
now accepts text input elements for comma-separated row indices (e.g. "0,1,2"),
adds a boundary selector (final state vs virtual step) with a step input, parses
and validates comma-separated rows, wires setInputRows/setOutputRows, calls
ioAnalyzer.analyze() with stateBoundary + selectedStep + state (from
stepTrace.currentState()), and renders the analysis result, causal chain and
sparse top-k. Uses flattenCircuit from ../circuit/Flatten.js. DOM-only, named
export, const by default, 134 lines.

Rewrote src/ui/browser-ui-io.js as a thin wrapper delegating to
initIOAnalyzerView (removed its duplicate re-implementation).

Verification: node --check passes on both files; wc -l 134 and 12 (under 400).
npm test: 1097 pass, 1 fail (pre-existing test 'browser-app imports and wires
DOM without throwing', fails on baseline too, unrelated to this change), 23
skipped. No new regressions.
