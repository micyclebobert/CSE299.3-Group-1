Title: Center CNOT/Toffoli/CZ glyphs and propagate gateId

Summary:
The target glyph was drawn with hardcoded `-4/+5` offsets while the canvas text
alignment/baseline were still at their defaults (`start`/`alphabetic`) whenever no
labelled gate preceded it, so the ⊕ rendered down-left of the circle centre. The
control dot/line were centred, making the symbol look split and off-centre.

`ui/canvasRenderer.js` now sets an explicit bold 13px font with
`textAlign=center` / `textBaseline=middle` and draws ⊕/⊗/Z at the exact cell
centre. `canvas/Renderer.js` includes `gateId` on `targetCircle` descriptors so
Toffoli renders ⊗ instead of falling through to the CNOT ⊕ branch. Symbol
colours now come from the descriptor (`g.color`) so selection/hover/conflict
styling applies.