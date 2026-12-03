# Naming Issues: filename vs primary export

Convention: every source file exports a primary symbol matching its base filename.
In Phase 6 of the UI cleanup I added filename-matching alias exports instead of
renaming the real functions, because a rename would touch every import and test.
The real name is still the one the code uses; the alias exists only to satisfy the convention.

## 1. Aliases added next to existing names

| File | Real (primary) name | Added alias (matches filename) | Older alias kept |
| --- | --- | --- | --- |
| src/canvas/Renderer.js | renderCircuit | Renderer | none |
| src/ui/AppControllerDebugger.js | appControllerDebugger | AppControllerDebugger | debuggerMethods |
| src/ui/AppControllerGates.js | appControllerGates | AppControllerGates | gatesMethods |
| src/ui/AppControllerInspector.js | appControllerInspector | AppControllerInspector | inspectorMethods |
| src/ui/AppControllerPlacement.js | appControllerPlacement | AppControllerPlacement | placementMethods |
| src/ui/AppControllerShots.js | appControllerShots | AppControllerShots | shotsMethods |
| src/ui/AppControllerStructure.js | appControllerStructure | AppControllerStructure | structureMethods |
| src/ui/BrowserUIAI.js | initAIViews | BrowserUIAI | browserUiAi |
| src/ui/BrowserUICanvas.js | initCanvasInteraction | BrowserUICanvas | browserUiCanvas |
| src/ui/BrowserUICircuitLibrary.js | initCircuitLibrary | BrowserUICircuitLibrary | none |
| src/ui/BrowserUIDebuggerPredicates.js | initDebuggerPredicates | BrowserUIDebuggerPredicates | debuggerPredicates |
| src/ui/BrowserUIGateControls.js | initGateControls | BrowserUIGateControls | gateControls |
| src/ui/BrowserUIO.js | initIOAnalyzer | BrowserUIO | browserUiIo |
| src/ui/BrowserUIStorage.js | initStorageAndHash | BrowserUIStorage | browserUiStorage |
| src/ui/BrowserUITabs.js | initTabStrips | BrowserUITabs | browserUiTabs |
| src/ui/layout.js | initLayout | layout | none |
| src/ui/panelView.js | initPanelView | panelView | none |

Nothing imports the added aliases yet; callers still use the real names.
The "older alias kept" names are non-conforming too (wrong case) and should be removed
once nothing depends on them.

Proper fix: rename the real symbol to the filename (for example `export function BrowserUICanvas(...)`),
update the importers and tests, then delete both aliases.

## 2. Files still without a filename-matching export

I did not add aliases here, because the modules are collections of functions or register themselves.

| File | Exports instead | Why left alone |
| --- | --- | --- |
| src/canvas/geom.js | Point, Rect, hitTest, clamp, ... | toolbox of helpers; no single primary symbol |
| src/sim/kernel.js | apply1QubitOp, applyCnot, applyCz, applyToffoli, ... | toolbox of kernels; each one is a kernel in its own right |
| src/circuit/GateRegistry.js | registerFixedGate, registerParameterizedGate, seal, getFixedGate, ... | registry API; no single primary symbol |
| src/editor/Layout.js | columnX, rowY, columnPitch, rowPitch, ... | toolbox of geometry helpers (see also src/editor/gridGeometry.js) |
| src/editor/gatePalette.js | gateCatalog, gatesByCategory, categoryNames, findGate, ... | catalog API; closest primary is gateCatalog |
| src/debugger/DebuggerPlayback.js | none (mixes methods into Debugger.prototype) | self-registering mixin |
| src/debugger/DebuggerBreakpoints.js | none (mixes methods into Debugger.prototype) | self-registering mixin |
| src/main.js | createShell plus re-exports of gate registry, leaves and UI pieces | composition root; re-exports many symbols by design |

## 3. Other naming inconsistencies noticed

- src/ui/AppController*.js mixins export a camelCase object (`appControllerX`) plus a second `xMethods` alias, so each has three names for one object.
- Several src/ui files use `init*` function names (`initCanvasRenderer`, `initPanelView`, ...) with a trailing camelCase alias, for example `canvasRenderer`. The alias matches the filename but the main symbol does not.
