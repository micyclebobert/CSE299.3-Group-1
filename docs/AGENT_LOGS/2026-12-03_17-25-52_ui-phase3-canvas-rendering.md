Title: UI Phase 3 - canvas geometry, zoom, glyphs and markers

Summary:
- Added src/editor/gridGeometry.js as the single source of grid geometry (column/row pitch, label gutter, snap offsets, cellCenter, boxHeight); renderer, placement, snapping and drop overlay all use it.
- Zoom is now a render scale (app.setViewScale / canvasToWorld) instead of a CSS transform; wheel zooms only with Ctrl (pinch); the canvas grows to fit the circuit and the panel scrolls; touch-action none on the canvas.
- Renderer: SWAP connector line, Toffoli target glyph, hollow anti-control ring, control lines/dots use the gate colour, control lines stop at box edges, boxed labels clamp width with theta on a second line, markers drawn after gates and centred, breakpoints mapped to editor columns, removed canvas -> ui import.
- Tests added/updated for gridGeometry, Renderer, gateSymbols, placementView, AppControllerPlacement and AppControllerDebugger.
- Verified with headless Chromium at DPR 2: no label collision, no console errors.
