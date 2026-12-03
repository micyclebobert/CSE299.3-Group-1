Title: UI audit Phase 2 — selection model and editor interaction

Summary:
- Armed palette entry and selected canvas gate are now separate: selectGate no longer arms placement; new getSelectedGateEntry feeds Gate Properties; clearArmedEntry clears only the armed entry. Clicking inside #gate-properties no longer clears the selection, so the panel works with the mouse.
- AppController.onChange supports many listeners (Gate Properties refresh, undo/redo button state); selection changes, notify and clearSelection emit it. _setCircuit drops a selection whose gate vanished, stops playback of the old circuit and carries predicate breakpoints (with enabled state) to the rebuilt debugger.
- Keyboard: arrow cursor moves over empty cells; Enter placement no longer throws (placeGateFromCell picks when idle); Escape cancels an in-progress drag; Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y (not inside text fields); undo/redo buttons disable when unavailable.
- Drag robustness: pointer capture, cancel on pointercancel/lostpointercapture, stale drag cancelled before a new pick, release outside the canvas cancels.
- Startup restore (localStorage, share link) becomes the undo baseline (resetHistory) instead of a blank circuit.
- Ctrl+S ignored while the save dialog is open; object URLs revoked after a delay; palette keeps the armed highlight across re-render; category headers are keyboard accessible (role=button, aria-expanded).
Verification: npm run lint clean; UI suite 375 pass; headless Chromium load shows no console errors.
