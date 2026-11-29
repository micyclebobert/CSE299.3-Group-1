Title: Fix resize handle overlaps, bottom handle offset, tab dropdown position, palette selection, missing q labels

Summary:
- Fixed palette selection: placementView.js now uses interaction.getSelectedGate() directly instead of app.selectGate(), which was clearing this._selectedEntry on conflict and preventing gates from being selected from the palette for dropping.
- Fixed resize handle overlaps: removed hardcoded inline positions from resize handles in index.html; added positionResizeHandles() in browserApp.js that dynamically positions left/right/bottom handles based on current panel regions. Left and right handles span full height; bottom handle spans only main panel width (between side panels), preventing corner overlaps. Added z-index: 50.
- Fixed bottom panel resize handle offset: bottom handle now positioned at bottom: <bottomRegion.rect.h>px dynamically instead of hardcoded bottom:140px.
- Fixed resize fails: removed broken hasPointerCapture check that caused early return in pointermove; positionResizeHandles() called in applyLayout() and initial setup so handles track panel boundaries.
- Fixed tab overflow menu positioning: dropdown now measures its own width and clamps horizontally to stay within the tab strip bounds, preventing it from being hidden off-screen.
- Fixed missing q0/q1 labels: resize handles no longer cover the canvas (dynamic positioning, proper z-index), so the circuit editor renders qubit row labels correctly.
- All 1139 tests pass (1 pre-existing Chrome-dependent real-browser integration failure unchanged).
