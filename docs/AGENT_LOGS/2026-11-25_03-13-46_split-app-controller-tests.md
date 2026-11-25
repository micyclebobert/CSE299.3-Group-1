Title: Split test/ui/AppController.test.js into focused mirrors under 400 lines each

Summary:
Split the 618-line test/ui/AppController.test.js into focused 1:1 test mirrors, one per source module, all under the 400-line cap.

Files created:
- test/ui/app-controller-placement.test.js (396 lines) — 28 placement tests moved from AppController.test.js: snapCell, placeGateFromCell, placeGateAt, _tryPlace, placeGateFromCell vs _tryPlace equivalence tests. Uses buildApp() helper.
- test/ui/app-controller-gates.test.js (275 lines) — 23 gate editing tests: serialize, deserialize, applyCircuit (including 21/24-qubit reject and 15/20-qubit accept qubit limit tests), setGateParameter, toggleControl, toggleAntiControl, setControlCount, replaceGate.
- test/ui/app-controller-structure.test.js (131 lines) — renamed from test/ui/app-controller-circuit.test.js (stale, mirrored non-existent module). Keeps resetCircuit test; adds newCircuit (with qubit limit test), addQubitRow, removeQubitRow, addColumn, removeColumn, clearCircuit tests.

Files modified:
- test/ui/AppController.test.js (187 lines, down from 618) — kept core controller tests only: constructor/init, notify, currentCircuit getter, numQubits getter, catalog getter, canUndo/canRedo, setStatus, undo/redo, encodeURL/decodeURL, getPointer/setPointer, getSelectedEntry/setSelectedEntry/clearSelection/getSelectedCell, getQubitLimitStatus. Removed all placement, debugger, and shots tests (moved to their dedicated mirrors).

Files deleted:
- test/ui/app-controller-circuit.test.js (233 lines) — stale mirror of non-existent module; replaced by app-controller-structure.test.js.

Unchanged split mirrors (reference only):
- test/ui/app-controller-debugger.test.js (163 lines)
- test/ui/app-controller-inspector.test.js (172 lines)
- test/ui/app-controller-shots.test.js (101 lines)

Test results:
- npm test: 1137 total, 1114 pass, 0 fail, 23 skipped (Shor's tests), all suites green.
