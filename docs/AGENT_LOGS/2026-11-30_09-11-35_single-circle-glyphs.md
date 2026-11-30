Title: Remove duplicate circle behind CNOT/Toffoli glyphs

Summary:
`targetCircle` stroked a radius-7 arc and then drew the ⊕/⊗ glyph, which already
contains its own circle, producing two concentric circles. `ui/canvasRenderer.js`
now draws only the glyph (bold 16px, centred) with no extra arc, so CNOT and
Toffoli show a single ⊕/⊗ symbol. Control dots remain small filled dots.