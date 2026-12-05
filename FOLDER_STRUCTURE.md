# SimQC — Folder Structure & Domain Grouping

> **Philosophy:** Folder boundaries in SimQC exist for only three reasons: **(1) enforcing the Node/Browser DOM boundary**, **(2) preventing circular dependencies**, and **(3) making optional features deletable with `rm -rf`**. Everything inside a group remains fluid and can grow or merge as the code evolves. This file describes the tree as it exists today.

---

## High-Level Topology

```
simqc/
├── .tmp/ · .dump/                  [1. Scratch & artifacts]
├── src/
│   ├── core/ · circuit/ · sim/ · measurement/ · state/   [2. Headless engine (zero DOM)]
│   ├── gates/ · algorithms/                              [3. Gate catalog & canonical builders]
│   ├── editor/ · canvas/ · ui/                           [4. Browser editor, canvas & shell]
│   ├── debugger/ · inspector/ · ai/ · examples/          [5. Discardable feature leaves]
│   └── _main.js                                           [Bootstrap: the only wiring point]
├── test/                           [6. Mirrored automated verification]
├── cli/ · scripts/                 [7. Headless CLI, test runner & lint guardrails]
├── docs/                           [Agent logs, plans, study notes]
└── index.html                      [Browser entry: imports _main.js and ui/shell/browserApp.js]
```

---

## Group 1: Root Workspace & Scratch Zones

* **Root docs & manifests:** `README.md`, `CONVENTIONS.md`, `SOURCE_OF_TRUTH.md`, `FOLDER_STRUCTURE.md`, `AGENTS.md` / `CLAUDE.md`, `AI_INTERFACE.md`, `package.json` (scripts only, no dependencies), `requirements.txt` (Python verifier only), and the browser entry `index.html`.
* **`.tmp/` (ephemeral scratch):** Throwaway scripts and spikes. Never imported by `src/` or `test/`.
* **`.dump/` (semi-permanent outputs):** Benchmark logs and JSON dumps from differential runs. Created on demand.

---

## Group 2: The Headless Engine (`src/` — pure JS, zero DOM)

Every folder here runs unmodified in bare Node.js (`npm test`).

* **`core/`:** Foundational math and state memory: `Complex.js`, `Matrix.js`, `StateVector.js` (split `re[]` / `im[]` `Float64Array` buffers). Knows nothing about circuits or UI.
* **`circuit/`:** Passive data model and codecs: `Circuit.js`, `GateColumn.js`, `_GateRegistry.js` (gate tables injected by `_main.js`), `Flatten.js`, `Serializer.js`, `URLCodec.js`, plus pure edit helpers `_circuitEdits.js` and `_circuitGroup.js` (subcircuit grouping), `_boxLayout.js` (box widths and collapsed/expanded layout rules) and `_layoutRepair.js` (conflict repairs, raw documents, legacy migration). Never executes gates and never imports `gates/`.
* **`sim/`:** Execution: `_kernel.js` (hot-path scalar kernels), `_Evaluator.js`, `StepTrace.js` with `_stepTraceApply.js` / `_stepTraceCompare.js`, `analytic.js` (analytic state checks), and `_limits.js` (tiered qubit ceilings).
* **`measurement/`:** Single-shot collapse and repeated-shot sampling (`_measurement.js`). Kept as its own engine folder.
* **`state/`:** `History.js`, the linear undo/redo stack of immutable `Circuit` references.

---

## Group 3: Quantum Catalog & Algorithms (`src/` — domain content)

* **`gates/`:** Gate definitions: `_basis.js` (fixed gates), `_param.js` (rotations and `Cu1`), `gateInfo.js` (descriptions for the UI). Imported **only** by `_main.js`.
* **`algorithms/`:** Canonical circuit builders and runners: `_dj.js` (Deutsch–Jozsa and Bernstein–Vazirani), `grover.js`, `qft.js`, `shor.js`. Tests mirror these in `test/algorithms/`.

---

## Group 4: Browser Editor, Canvas & Shell (`src/` — browser UI)

These modules may touch the DOM (`ui/`) or hold DOM-free geometry and painting (`editor/`, `canvas/`). None of them imports a discardable leaf (`debugger/`, `inspector/`, `ai/`, `examples/`); leaves reach the UI only through the dependency bag built by `_main.js`.

* **`editor/` (pure editor logic, no DOM):** `Interaction.js` (drag-and-drop state machine), `_Layout.js` and `gridGeometry.js` (cell coordinate math), `Selection.js`, `hitTest.js`, `_freeRows.js`, `_controlEdit.js`, `rewireGate.js`, `_clipboard.js`, `gateCatalog.js` (gate catalog shown in the palette), `subcircuitLibrary.js`, `_placement.js` (blocked rows and placement errors), `_structurePlans.js` (insert/delete column and row plans), `_boxPlans.js` (expand/collapse plans), `_planKit.js` (shared plan shape), `_definitionChange.js` (effect of a changed sub-circuit width on every instance).
* **`canvas/` (pure painting items, no DOM):** `Renderer.js` plus item builders for the grid: `ribbonItems.js`, `rulerItems.js`, `playheadItems.js`, `selectionItems.js`, `cursorItems.js`, `readoutItems.js` (row-end P(1), Bloch disc, entanglement badge), `gateFamily.js`, `_gateSymbols.js`, `basisBitFlags.js`, `subcircuitBoxItems.js` (sub-circuit box items and mode cue). Readout items are only emitted when a debugger/inspector provider supplies them.
* **`ui/` (the DOM layer):**
  * `shell/`: `browserApp.js` (the DOM orchestrator, the only place views are wired together), `layout.js` / `_layoutStore.js` (dock sizes and persistence), `_panels.js` / `panelView.js` (Left, Main, Right and Bottom regions), `Tabs.js`, `DocumentTabs.js` / `documentTabsModel.js` (circuit and subcircuit tabs), `ActivityBar.js`, `StatusBar.js` / `statusBarItems.js`, `ContextMenu.js`, `Toast.js`, `themeToggle.js`, `unloadGuard.js` (confirm before reload or close with unsaved changes), `_focusTrap.js`, `isEditableTarget.js`, storage (`BrowserUIStorage.js`, `safeStorage.js`, `_storageKeys.js`, `circuitStore.js`, `_breakpointStore.js`, `breakpointPersistence.js`, `ribbonStore.js`), and `ConflictDialog.js` (resolution picker for blocked structural edits), and the setup helpers `debugSetup.js` and `insightsSetup.js`.
  * `commands/`: `CommandRegistry.js` (every action is a registered command), `CommandPalette.js`, `_keybindings.js` (chord dispatcher), `_commandButtons.js`, `contextMenuItems.js`, `systemClipboard.js`, and the `register*Commands.js` groups (App, Edit, Help, Learn, Walkthrough).
  * `controller/`: `AppController.js` composed from `AppController*` mixins: Breakpoints, Debugger, Details, Gates, Inspector, Layout (structural edits and expand/collapse), Placement, Ribbon, Selection, Shots, Structure, Trace, Transport. Plus `_stepColumnMap.js`.
  * `canvas/`: DOM painters and views for the grid: `BrowserUICanvas.js`, `canvasRenderer.js`, `_placementView.js`, `_playheadPainter.js`, `_cursorPainter.js`, `_readoutPainter.js`, `readoutLegend.js`, `_stickyGutters.js` / `_stickyPainter.js`, `_selectionView.js`, `DebugBar.js` (floating step bar), `GateHoverCard.js`, `gateHoverInfo.js`, `_cellDescription.js`, `_boxCuePainter.js` (expanded and collapsed box cues).
  * `details/` (Right panel): `DetailsPanel.js` with pure card models (`gateCard`, `columnCard`, `rowCard`, `basisCard`, `summaryCard`, `detailsKind`) and their DOM renderers (`_gateCardView.js`, `_infoCardsView.js`, `_basisCardView.js`, `_detailsDom.js`). Also `ParameterEditor.js`, `ControlsEditor.js`, `_angleControl.js`, `_blochSpherePainter.js`, `formatComplex.js`, `ketLabel.js`, `_gateWords.js`, `purityWords.js`, `entropyColor.js`.
  * `analysis/` (Insights models, pure): `Scope.js`, `Condition.js`, `Result.js`, `AnalysisRegistry.js` (each analysis is also a `Analyze: …` command), `analyses/` (Explain, Explain with AI, Influence, Find step, Verify, Generate), plus `columnEffects.js`, `_rowEntropy.js`, `verifyCandidates.js`, `_verifyDifference.js`, `gateSentence.js`, `resultText.js`. Dependencies arrive through an injected `ctx`.
  * `panel/` (Bottom panel views): `_inspectorTabsView.js`, `_inspectorStateView.js`, `_inspectorHistogramView.js`, `blochGridView.js` / `_blochGridPainter.js` / `_blochProjection.js`, `_stateTable.js`, `measureOnceView.js`, `codeEditorView.js`, `_markdownPreview.js`, `OutputLog.js` / `outputView.js`, `InsightsPanel.js`, `ResultCard.js`, `ConditionBuilder.js`, `AIStatus.js` (provider manager state and readiness), `AIConnectionBar.js` (provider → model select, status chip, "Providers…"), `ProviderManager.js` (add/remove OpenAI-compatible endpoints), `GeneratePane.js` (separate "Generate circuit" pane), `_providerStore.js` (provider and model persistence in `localStorage`), `_domHelpers.js` (shared DOM builders for these panes).
  * `sidebar/` (Left panel): `SidebarViews.js` (view registry), `BrowserUICircuitLibrary.js` / `LibraryView.js` (with its search box, filtered by `libraryFilter.js`) / `_subcircuitFiles.js` (saved subcircuits), `BreakpointsView.js` (Run & Debug), `ExamplesView.js`, `PaletteDrag.js`, `_paletteButton.js`, `nameDialog.js`, `_libraryCascade.js` (width-change checks when saving a sub-circuit).
  * `learn/`: the learning layer. `WelcomeView.js` and `welcomeStore.js` (Welcome tab), `exampleCard.js`, the pure `Walkthrough.js` step engine with `walkthroughDefs.js`, `walkthroughContext.js` and `walkthroughSetup.js`, `WalkthroughView.js` (coach mark), `coachPlacement.js` and `canvasRegionRect.js`, `glossary.js` with `GlossaryTip.js`, `ShortcutSheet.js` with `shortcutGroups.js`, and `helpSetup.js` / `learnSetup.js`.
  * `style/`: `tokens.css` (design tokens), `shell.css`, `controls.css`, `insights.css`, `learn.css`, and `theme.js` (theme constants). Components use CSS classes and tokens rather than ad-hoc colours.
* **`src/examples/` (leaf, see Group 5):** `exampleCatalog.js` builds the example circuits from `algorithms/`.

---

## Group 5: Discardable Feature Leaves (`src/` — optional modules)

Each folder here is a self-contained island. Deleting any of them must not break the build or any sibling leaf, and no two leaves import each other. `_main.js` is the only file that imports them.

* **`debugger/`:** `Debugger.js` (step state over `StepTrace`), `DebuggerUI.js`, `_DebuggerPlayback.js`, `_DebuggerBreakpoints.js`, `BreakpointManager.js`, `Timeline.js`.
* **`inspector/`:** `Inspector.js`, `InspectorUI.js`, `Bloch.js` (per-qubit Bloch vectors), `Histogram.js` (shot histograms), `Purity.js` (single-qubit purity $\gamma_q$), `StepReadouts.js` (per-step row readouts).
* **`ai/`:** `registry.js` (leaf entry point), `AIExplainer.js`, `AIBuilder.js` / `AIBuilderUI.js` (natural-language to circuit), `IOAnalyzer.js` / `IOAnalyzerUI.js`, `SparseSummary.js` (sparse top-$k$ state grounding), `Cache.js` (SHA-256 keyed cache), `_provider.js` (provider config `{kind, baseUrl, apiKey?}` to endpoints), `ProviderStatus.js` and `_providerClient.js` (talk to local Ollama at `localhost:11434` or any OpenAI-compatible endpoint).
* **`examples/`:** `exampleCatalog.js`, the catalog of example circuits and their sizes, built from `algorithms/`. Without it the Examples sidebar view and the example commands disappear.

---

## Injection Flow (`_main.js` → `browserApp`)

1. **Gates are registered once.** `_main.js` imports `gates/` and calls `registerFixedGate` / `registerParameterizedGate` on `circuit/GateRegistry.js`, then `seal()`s it. This is the single import edge from `gates/` into the app.
2. **Leaves load dynamically.** `_main.js` loads each leaf through `loadLeaf(path)`, a `try`/`catch` dynamic import. A missing leaf folder yields `undefined` instead of a link-time crash. Other load errors are logged as warnings.
3. **Leaf exports are assembled.** AI classes come from `ai/registry.js`, `Debugger` and `DebuggerUI` from `debugger/`, `Inspector` and `InspectorUI` from `inspector/`, and `examples` from `examples/exampleCatalog.js`. Absent leaves become `undefined` or an empty list.
4. **A dependency bag is returned.** `browserDeps()` returns `{ theme, gateInfo, createShell, analytic, examples, Inspector, Debugger, DebuggerUI, AIBuilderUI, IOAnalyzerUI, AIExplainer, AIBuilder, IOAnalyzer, SparseSummary, ProviderStatus }`.
5. **The browser entry calls the shell.** `index.html` (a module script) imports `browserDeps` from `src/_main.js` and `browserApp` from `src/ui/shell/browserApp.js`, then runs `browserApp(browserDeps())`. `browserApp` builds the controller, views, commands and sidebar from these injected pieces. Features whose leaf is missing are not registered.
6. **UI never imports leaves.** `ui/`, `canvas/` and `editor/` receive leaf behaviour only through injected objects, so deleting a leaf needs at most a few lines of diff in `_main.js`.

---

## Group 6: Verification & Tooling (`test/`, `cli/`, `scripts/`)

* **`test/`:** Mirrors the `src/` tree (`test/core/`, `test/circuit/`, `test/sim/`, `test/gates/`, `test/algorithms/`, `test/canvas/`, `test/editor/`, `test/ui/<subfolder>/`, `test/debugger/`, `test/inspector/`, `test/ai/`, `test/examples/`, `test/state/`). Plus cross-cutting suites: `test/browser/` (real-browser integration), `test/cli/`, `test/scripts/`, `test/cross-validation/`, `test/differential.test.js` and `test/discardability.test.js`. Shared fixtures live in `test/helpers/` and `test/fixtures/`.
* **`cli/cli.js`:** Headless runner. Reads canonical JSON from `stdin` and writes deterministic state-vector JSON to `stdout`. Diagnostics go to `stderr`.
* **`scripts/`:** `run-tests.js` (the `npm test` runner), `lint.js` (400-line cap, import-zone rules and the DOM-global ban in the engine, run by `npm run lint`), `retrive.js` (fetches full logs for a failed run), and `ensure_venv.sh` (sets up the Python verifier environment).

---

## Settled Choices

1. **`measurement/`** is its own top-level engine folder (`src/measurement/`).
2. **UI split:** DOM chrome lives in `src/ui/`. Pure painting and geometry live in `src/canvas/` and `src/editor/`.
3. **CLI:** the Node runner lives in `cli/`. The test and lint scripts live in `scripts/`.
