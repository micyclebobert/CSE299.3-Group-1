Title: UI Phase 4 - inspector/debugger pipeline, performance and regimes

Summary:
- After every edit the trace seeks to the final step for circuits up to 14 qubits (inspector shows the final state); larger circuits stay at step 0 and compute per-qubit readouts (purity, density matrices) on demand via a "Compute now" button (heavyReadoutsEnabled / enableHeavyReadouts).
- simulate() and runToBreakpoint() notify once (_batched); purity is cached per (trace, step) and reused by notify() and draw(); Play stops on a breakpoint.
- State tab shows the top 16 states by probability with a "N more" note (Inspector.topAmplitudes, bounded selection instead of 2^n objects), malformed header fixed, chart uses top-k and truthful captions. densityMatrix math moved from the UI controller into Inspector.
- Debugger tab builds its DOM once, disables Prev/Step/Run at the ends, rejects invalid breakpoint input.
- Bloch view: stale subtab resets, oblique y projection with +-y labels, register overview grid with gamma, DPR-aware canvas.
- Histogram: correct bar width, outcomes taken from the sampled map for large registers, samples cached per (circuit, step, shots); setShots notifies; sampleHistogram uses binary search.
- Tabs: hidden tabs are un-hidden before measuring overflow, ResizeObserver rechecks, the "..." tab no longer becomes the active inspector tab and its menu clicks the real tab; inspector re-renders on resize.
- AI/IO: builder and analyzer are created once and resized (counts synced on every circuit change), builder button disabled while running with stale-response guard, #builder-qubits follows the circuit, fetch timeouts, analyzer reads the selected boundary state.
- JSON editor is not overwritten while it holds unapplied edits; #status moved out of the collapsible panel; qubit-limit import errors no longer say "Invalid JSON".
- Tests updated/added in test/ui, test/inspector; tests that assumed the trace sits at step 0 now rewind first.
