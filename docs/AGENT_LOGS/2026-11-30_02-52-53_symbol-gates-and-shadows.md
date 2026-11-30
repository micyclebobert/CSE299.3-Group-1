Title: Render symbol-only gates and symbol drag shadows

Summary:
Gates with special glyphs (CNOT, CZ, SWAP, Toffoli) no longer draw the labelled
rectangle on the canvas; they render only their symbol (⊕, Z, ×, ⊗) plus control
lines/dots. The palette keeps its text buttons.

Added `src/canvas/gateSymbols.js` (pure lookup: `gateSymbol`, `hasSpecialSymbol`)
with a 1:1 test. `canvas/Renderer.js` skips the `gate` descriptor for symbol
gates and colours the glyph by selection/hover/conflict state; CNOT/CZ/Toffoli
target glyphs and SWAP crosses are emitted regardless of control/target2
presence.

`ui/browser-ui-canvas.js` now renders the drag ghost and drop shadow as a
translucent grey/red version of the special glyph (no rectangle) when the
picked/armed entry is a symbol gate, and keeps the rectangle for regular gates.
`ui/placementView.js` picks the actual gate name when moving an existing gate so
the shadow shows the correct glyph.

Verified in headless Chromium: dragging CNOT shows `⊕` in both overlays with
`border:none`, and placement writes the expected CNOT canonical JSON.