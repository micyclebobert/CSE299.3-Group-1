Title: Phase 2 step 1 - canvas reads like a circuit

Summary:
- Renderer (src/canvas/Renderer.js): row lines behind gates, |0> input labels beside qN labels, column ruler (headerHeight option, 1-based numbers, breakpoint marker moved into the ruler via src/canvas/rulerItems.js), minColumns (blank circuits show 8 columns) and an empty-state hint item, family tint/outline on gate and subcircuit boxes (src/canvas/gateFamily.js, theme gate-family keys).
- gridGeometry: new rulerHeight; cellCenter and snap.rowOffset include it so hit-testing, drop overlay and drawing agree.
- canvasRenderer paints the new items (translucent family tint keeps foreground labels readable in both themes).
- placementView: mouse hover highlights the gate under the pointer, GateHoverCard (src/ui/canvas/) shows a DOM card after 400 ms using gateHoverInfo.js (interim lookup; Phase 4 injects metadata). Clicking the ruler calls the new AppController.toggleColumnBreakpoint(column), which maps an editor column to its step.
- Palette buttons show the canvas glyph (paletteGlyph in gateSymbols.js, sidebar/paletteButton.js) and a family accent (controls.css).
- Canvas title attribute no longer says "drag"; zoom controls (-, %, +, Reset) added to the editor toolbar and bound to the existing view.zoom* commands via buttonId/bind.
- Tests added/updated for all new modules, Renderer, gridGeometry, placementView, controller debugger, gateSymbols.
