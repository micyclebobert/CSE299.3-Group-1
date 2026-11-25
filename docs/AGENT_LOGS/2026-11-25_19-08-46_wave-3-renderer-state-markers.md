Title: Wave 3 renderer state delivery + gate symbols + markers

Summary:
Extended the render payload contract across three UI files so the canvas renderer receives full circuit state and can render all gate/marker symbols:

1. src/ui/AppController.js — notify() now builds a full render payload including circuit, purity, selectedCell, currentVirtualColumn, breakpoints, and pointer (spread of _pointer or {x:0,y:0}), fanning it to render, inspector, and code callbacks.

2. src/ui/app-controller-inspector.js — draw() now includes the same render state fields (selectedCell, currentVirtualColumn, breakpoints, pointer) alongside the existing circuit/purity/entropy/gamma.

3. src/ui/canvasRenderer.js — rewrote the onRender callback to destructure the full payload (with scale/panX/panY defaults) and pass all state to renderCircuit(); added rendering branches for breakpointMarker, currentColumnMarker, czPhase ('Z'), swapCross, swapLine, controlDot (filled dot for positive control, open circle+center dot for anti-control), and targetCircle distinguishing CNOT (⊕) from Toffoli (⊗) targets.

Verification: node --check passes on all three files; node scripts/run-tests.js on the three matching test files yields 26/26 passing (0 failures).
