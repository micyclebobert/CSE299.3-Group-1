Title: UI audit Phase 1 — crash, data-corruption, input-blocking and security fixes

Summary:
First phase of the UI issue plan (headless-browser screenshots plus three code audits). Every fix has a regression test; the new ones were confirmed to fail without the fix.

Fixed:
- Gate property edits (setGateParameter, toggleControl, toggleAntiControl, setControlCount, replaceGate) inserted a duplicate column because Circuit.withColumnAt inserts; they now replace the column in place (AppControllerGates._withColumnReplaced).
- New src/ui/isEditableTarget.js; the global keydown handlers in placementView.js and BrowserUICanvas.js no longer swallow typing, Backspace, Enter, Space or Ctrl/Meta combinations inside inputs, textareas, dialogs or buttons. The #tab-main handler only reacts to its own target.
- A plain click on a gate no longer moves it: Interaction.moveGate returns a no-op for a same-cell drop, translates controls and target2 by the row delta (anti-controls and target2 === 0 preserved) and keeps the grab offset for subcircuit boxes. Right-click no longer starts a drag. History.push skips circuits equal to the current entry.
- Gate Properties: theta is no longer converted from degrees twice and the field shows the active unit; the unit choice persists across renders; the Target-2 chooser now applies the chosen row (new setGateTarget2); setControlCount keeps anti-controls.
- Debugger: Debugger gained isPredicateBreakpointEnabled, setPredicateBreakpointEnabled and clearPredicateBreakpoints (they previously threw through AppControllerDebugger); togglePredicateBreakpoint flips enabled instead of deleting; runToBreakpoint advances before checking so it no longer sticks on a breakpoint; checkBreakpoints skips the state copy when no predicate is enabled.
- AI Builder applies the circuit when the build snapshot has status ok (it tested a non-existent result.ok).
- I/O Analyzer output is rendered with textContent (HTML injection via gate ids); Serializer rejects gate names that are not plain identifiers.
- Ctrl+S no longer overwrites a library subcircuit after the circuit was replaced elsewhere (import, share link, AI build, New) or undone past the opened document: AppController.documentEpoch, History.reaches and attach/detach in BrowserUICircuitLibrary.
- Splitter drag handling deduplicated into one bindResize helper in layout.js; the copy in browserApp.js was removed and releasePointerCapture is always called with the pointer id (it threw on every click).
- ai/registry.js and main.js loadLeaf no longer let a deleted or broken leaf reject at top level in browsers; non-missing errors are warned to stderr.

Tests changed because they encoded the old behaviour: box move grab-offset semantics, runToBreakpoint, togglePredicateBreakpoint (BreakpointManager, DebuggerBreakpoints and kebab twin, AppControllerDebugger and kebab twin), and History tests that pushed random circuits now use mutually distinct ones.

Verification: npm run lint passes (238 files); npm test: 1342 pass, 0 fail, 22 skipped (Shor). Headless Chromium loads a share-link circuit with no console errors.

Not yet done (Phases 2-6 of the plan): selection-model split, canvas zoom/scroll and glyph fixes, inspector/debugger pipeline and performance, layout and accessibility polish, shim and dead-code removal.
