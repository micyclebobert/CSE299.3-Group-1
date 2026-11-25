Title: Primary-export aliases and duplicate method resolution for split AppController modules

Summary:
Renamed split controller module exports to follow the primary-export naming convention (appController*) with backward-compatible aliases (exports as original names), and resolved duplicate method ownership:

1. app-controller-placement.js: Renamed placementMethods -> appControllerPlacement, added `export { appControllerPlacement as placementMethods }`. Removed clearSelection (duplicate in AppController class, line 196) and replaceGate (gates version in app-controller-gates.js is more complete, kept there). Kept Circuit import (used in _tryPlace).
2. app-controller-gates.js: Renamed gatesMethods -> appControllerGates, added `export { appControllerGates as gatesMethods }`. Removed unused `import { Circuit }`. Kept replaceGate (gates version with proper cell lookup).
3. app-controller-structure.js: Renamed structureMethods -> appControllerStructure, added backward-compat alias.
4. app-controller-debugger.js: Renamed debuggerMethods -> appControllerDebugger, added backward-compat alias.
5. app-controller-inspector.js: Renamed inspectorMethods -> appControllerInspector, added backward-compat alias.
6. app-controller-shots.js: Renamed shotsMethods -> appControllerShots, added backward-compat alias.
7. AppController.js: Updated all imports and Object.assign() call to use new names. clearSelection remains in the class definition.

All 7 files pass `node --check`. All 105 tests across the 7 test suites pass with 0 failures.
