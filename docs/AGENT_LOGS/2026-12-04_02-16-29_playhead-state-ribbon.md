Title: Phase 3 step 2 - playhead between columns and state ribbon

Summary:
- Ruler is now 36 px: breakpoint dot strip (top 10 px), column numbers, playhead label band. gridGeometry gains rulerStrip/rulerBand; hitTest ruler hits carry zone ('breakpoint' | 'number').
- Playhead sits between columns (AppControllerDebugger.getPlayheadBoundary: steps map to top-level column boundaries; mid-subcircuit steps stay before the box column; final step sits after the last column). New canvas/playheadItems.js draws the line, a dimming shade over pending columns and the "start" / "after col k" label. Replaces currentColumnMarker.
- Ruler interaction: number click seeks (seekAfterColumn), strip click toggles the breakpoint (ghost dot on hover via setRulerHover); new command column.seekAfter in the column context menu.
- State ribbon: canvas/ribbonItems.js (probabilities stacked bars / Bloch discs per column from StepReadouts), AppControllerRibbon mixin (mode, availability, per-trace cache), command view.cycleRibbon, status bar item, localStorage persistence via shell/ribbonStore.js. Hidden with a status message without Inspector or Dense trace.
- Tests added/updated for all new modules and the changed ruler behaviour.
