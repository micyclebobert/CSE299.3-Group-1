Title: UI review follow-up Step 2 — finishing the partially implemented items

Summary:
- _setCircuit now syncs the AI builder / I/O analyzer qubit counts (+ Row, undo/redo no longer leave them stale).
- moveGate fallback keeps anti-control flags (gateEntry.controlOn).
- Keyboard cursor: Enter places at the cursor, and the cursor is drawn as hover on empty cells.
- Regimes: per-qubit readouts automatic only up to 12 qubits (spec), on demand above; draw() no longer computes unused gammas and computes purity once; the 15-20 advisory is shown after edits; histogram checks its sample cache before replaying the circuit.
- Renderer takes its grid defaults from editor/gridGeometry.js; label gutter widened to 64 (clear gap before column 0); swapLine uses its colour; current-column marker is centred.
- Bloch: orthographic projection consistent with the equator ellipse (every unit vector inside the outline); tests rewritten accordingly.
- onRender/onInspector/onCode accept multiple listeners.
- JSON editor keeps unapplied edits until the circuit itself changes (no longer focus dependent).
- AI Explain button disabled while running with a stale-response guard; negative I/O analyzer step rejected.
- Delete key removes a focused user subcircuit from the palette.
- Tests: InteractionMove.test.js (new), AppControllerStructure, inspectorBlochView.
Verification: npm run lint clean (201 files); npm test 1213 pass, 0 fail, 22 skipped. Headless Chromium render checked.
Remaining: Step 3 (restore lost placement tests, flaky Play test, main.test.js assertion, dead code, stale references, alias exports decision).
