# Naming Issues: filename vs primary export

> **Status:** historical audit, kept for reference. Paths were updated to the current `src/ui/` subfolders after the UI overhaul. Rows for files that no longer exist (the old `BrowserUIAI`, `BrowserUIDebuggerPredicates`, `BrowserUIGateControls`, `BrowserUIO` and `BrowserUITabs` modules) were removed.

Convention: every source file exports a primary symbol matching its base filename.
In Phase 6 of the UI cleanup I added filename-matching alias exports instead of
renaming the real functions, because a rename would touch every import and test.
The real name is still the one the code uses; the alias exists only to satisfy the convention.

## 1. Aliases added next to existing names

| File | Real (primary) name | Added alias (matches filename) | Older alias kept |
| --- | --- | --- | --- |
| src/canvas/Renderer.js | renderCircuit | Renderer | none |
| src/ui/controller/AppControllerDebugger.js | appControllerDebugger | AppControllerDebugger | debuggerMethods |
| src/ui/controller/AppControllerGates.js | appControllerGates | AppControllerGates | gatesMethods |
| src/ui/controller/AppControllerInspector.js | appControllerInspector | AppControllerInspector | inspectorMethods |
| src/ui/controller/AppControllerPlacement.js | appControllerPlacement | AppControllerPlacement | placementMethods |
| src/ui/controller/AppControllerShots.js | appControllerShots | AppControllerShots | shotsMethods |
| src/ui/controller/AppControllerStructure.js | appControllerStructure | AppControllerStructure | structureMethods |
| src/ui/canvas/BrowserUICanvas.js | initCanvasInteraction | BrowserUICanvas | browserUiCanvas |
| src/ui/sidebar/BrowserUICircuitLibrary.js | initCircuitLibrary | BrowserUICircuitLibrary | none |
| src/ui/shell/BrowserUIStorage.js | initStorageAndHash | BrowserUIStorage | browserUiStorage |
| src/ui/shell/layout.js | initLayout | layout | none |
| src/ui/shell/panelView.js | initPanelView | panelView | none |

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

- src/ui/controller/AppController*.js mixins export a camelCase object (`appControllerX`) plus a second `xMethods` alias, so each has three names for one object.
- Several src/ui files use `init*` function names (`initCanvasRenderer`, `initPanelView`, ...) with a trailing camelCase alias, for example `canvasRenderer`. The alias matches the filename but the main symbol does not.

## 4. Status after the UI review follow-up (Steps 1-3)

Reviewed against the current code; the alias situation in section 1 is unchanged.

- Still open: all aliases in section 1 are still unused by any importer (verified by grep). Nothing was renamed or deleted in the follow-up.
- New files added by the UI overhaul, both conforming (primary export matches the filename):
  - src/editor/gridGeometry.js exports `gridGeometry`.
  - src/ui/shell/isEditableTarget.js exports `isEditableTarget`.
- Deleted since this file was first written (no longer a naming concern): the 17 kebab-case `export *` shims in src/ui and src/debugger, and the dead modules aiBuilderView.js, codeView.js and BrowserUISubcircuits.js.
- Duplicate older aliases (`browserUiStorage`, `debuggerMethods`, `gateControls`, ...) are still present next to the filename-matching ones, so each of these modules still exports two names for one function.

### Decision needed

Pick one and apply it to every row of section 1:

1. Rename the real symbol to the filename (`export function BrowserUICanvas(...)`), update importers and tests, delete both aliases. Cleanest, widest diff (touches `src/ui/shell/browserApp.js`, `src/main.js` and the matching tests).
2. Delete the unused aliases and relax the convention for `src/ui` view and controller modules (document `init*` and mixin-object names as allowed). Smallest diff, but changes CONVENTIONS.md, which needs an explicit decision.
3. Keep the aliases as they are and treat this file as the record.

Section 2 modules (toolboxes, registries, mixins, composition root) are not affected by any of these options.

### Update 2026-12-05: facade exports added

- The files listed below now export a frozen facade named after the file (`export const <basename> = Object.freeze({ ... })`) over their existing named exports. Nothing was renamed or removed.
- `src/ui/shell/ToolbarOverflow.js` gets the alias `export const ToolbarOverflow = toolbarOverflow;` instead of a facade.
- Files: src/ai/ollama.js, src/circuit/circuitEdits.js, src/circuit/circuitGroup.js, src/editor/clipboard.js, src/editor/controlEdit.js, src/editor/freeRows.js, src/ui/analysis/rowEntropy.js, src/ui/analysis/verifyDifference.js, src/ui/canvas/cellDescription.js, src/ui/canvas/cursorPainter.js, src/ui/canvas/playheadPainter.js, src/ui/canvas/readoutPainter.js, src/ui/canvas/selectionView.js, src/ui/canvas/stickyGutters.js, src/ui/canvas/stickyPainter.js, src/ui/commands/commandButtons.js, src/ui/commands/keybindings.js, src/ui/controller/stepColumnMap.js, src/ui/details/angleControl.js, src/ui/details/basisCard.js, src/ui/details/basisCardView.js, src/ui/details/blochSpherePainter.js, src/ui/details/columnCard.js, src/ui/details/detailsDom.js, src/ui/details/gateCard.js, src/ui/details/gateCardView.js, src/ui/details/gateWords.js, src/ui/details/infoCardsView.js, src/ui/details/rowCard.js, src/ui/details/summaryCard.js, src/ui/panel/blochGridPainter.js, src/ui/panel/blochProjection.js, src/ui/panel/stateTable.js, src/ui/shell/breakpointStore.js, src/ui/shell/focusTrap.js, src/ui/shell/layoutStore.js, src/ui/shell/storageKeys.js, src/ui/sidebar/paletteButton.js, src/ui/sidebar/subcircuitFiles.js.
- Section 2 files (src/canvas/geom.js, src/sim/kernel.js, src/circuit/GateRegistry.js, src/editor/Layout.js, src/editor/gatePalette.js, src/debugger/DebuggerPlayback.js, src/debugger/DebuggerBreakpoints.js, src/main.js) remain documented exceptions.
