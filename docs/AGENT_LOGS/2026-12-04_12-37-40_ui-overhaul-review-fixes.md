Title: UI overhaul reviewer-finding fixes

Summary:
Fixed confirmed review findings on the UI/UX overhaul, each with a regression test.
- AppController.moveGate: destination column may be past the end (matches canvas preview and Interaction.moveGate).
- Arming a parked (disabled) column breakpoint (addBreakpoint/toggleBreakpoint) removes it from disabledSteps.
- _setCircuit carries breakpoints silently via _carryBreakpoints; steps beyond the new timeline wait and re-arm (undo) instead of being dropped with an "Invalid breakpoint" status. _pauseInfo is cleared on every circuit change.
- _bumpDocumentEpoch now resets document state (breakpoints, conditional breakpoints, selection, highlighted basis, pause info). breakpointPersistence reloads the new document's saved breakpoints on epoch change, guards restore with try/catch, replaces keys created by edits instead of accumulating them, and breakpointStore.load filters non-object elements (adds remove()).
- replaceGateWith keeps the old wiring (target, target2/control rows, polarity, angle) via new editor/rewireGate.js; falls back to re-picking rows when arity of extras differs.
- BrowserUICircuitLibrary.restore baselines the parent against the library-refreshed stored item (child edit no longer detaches the name / marks dirty).
- WalkthroughView.refresh rebuilds the card only when content changes (clicks no longer lost), repositioning every time.
- isEditableTarget strict mode yields to focusable containers (tabindex / role=button), so arrows/Space/Delete no longer act on the canvas from panels.
- DocumentTabs: failed/cancelled parent pop re-renders from the model; arrow keys no longer auto-activate parent tabs.
- browserApp resolves storage via new shell/safeStorage.js (no throw when storage is blocked).
- getChangedSteps memo is keyed on StepTrace.filledSnapshots (new getter) so ticks appear after Simulate.
- Added Show Shots Tab command; Sample Shots reveals the Shots tab.
Test change: AppControllerDebugger breakpoints test now expects whole-document replacement (resetCircuit) to clear breakpoints.
