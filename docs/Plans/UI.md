# SimQC UI Plan

> **Review basis:** current committed HEAD `d2fdba1` (`UI 6.2`). Baseline tracker: `805bf96` (`UI Plan 5`). Excluded and un-audited: `c10db0c` (`Skip shor by default`); no behavior introduced only by `c10db0c` is credited here. "DONE" means the implementation demonstrably landed in the reviewed source and was re-verified against the committed tree at this basis. "QA" records the latest observed verdict with concrete `file:line` evidence. "TODO" contains unresolved requirements only, every entry unchecked (`- [ ]`). This file keeps exactly one `## DONE`, one `## QA`, and one `## TODO`, in that order, with no other `##` headings. `docs/Plans/UI Audit Historical.md` is byte-for-byte unchanged history.

## DONE

### Architecture, code organization, and hygiene

- `StepTrace` split into the `StepTrace` class plus `step-trace-apply.js` and `step-trace-compare.js`; `Debugger` split into `Debugger.js`, `debugger-playback.js`, `debugger-breakpoints.js`; `AppController` reduced and split into placement/gates/structure/debugger/inspector/shots mixin modules. Resulting file sizes are all under the 400-line ceiling (Q-01 RESOLVED: no `.js` file exceeds 400 lines; `src/ui/browserApp.js` is now 264 lines, down from 756).
- Browser view filenames renamed kebab→camelCase and primary exports aligned for: `browserApp.js` (`browserApp`, line 24), `theme.js` (`theme`), the split `app-controller-*` modules (`appControllerPlacement`/`appControllerGates`/`appControllerStructure`/`appControllerDebugger`/`appControllerInspector`/`appControllerShots`), and `src/ai/registry.js` (`registry`).
- `src/ai/registry.js` is a compliant lazy `registry` facade: primary `registry` export (line 23), dynamic `import()` per leaf (line 29), no concrete-module re-exports, zero inter-leaf edges. Compatible with the injected shared cache and deletable optional leaves (P0-9 + Q-03 RESOLVED for the registry facade and the three exact mirrors).
- Exact 1:1 test mirrors exist for the three split controller modules: `test/ui/app-controller-placement.test.js`, `test/ui/app-controller-gates.test.js`, `test/ui/app-controller-structure.test.js`. The stale/oversized `test/ui/AppController.test.js` (618) and `test/cross-validation/serializer-roundtrip.test.js` (410) were replaced with compact mirrors; `test/ui/browser-integration-comprehensive.test.js` (401) no longer exists.
- Optional-leaf deletability: `src/main.js:117-118` loads `./ai/registry.js` via `loadLeaf` and uses `aiMod?.registry`; `src/main.js:120-126` guard every registry lookup with `registry ? ... : undefined`, so deleting `src/ai/` no longer throws during module evaluation (P0-8 RESOLVED for code; isolated runtime deletion acceptance of all three leaves remains under TODO).

### Core editor, Inspector, and Debugger behavior (landed)

- Pointer placement snaps to the renderer's 80px column / 48px row pitch with gate-center origin; `Interaction.drop()` consumes palette metadata, allocates controls/`target2`/default angle, rejects insufficient-row arity, and creates explicit empty gap columns. `AppController.placeGateAt()`/`placeGateFromCell()` reject non-finite, fractional, negative, out-of-range coordinates without mutation (E-01/E-02 RESOLVED at handler level).
- Controller/model support exists for selecting, moving, deleting, and replacing gates; keyboard arrow selection and Delete/Backspace deletion; positive/anti-controls; control count; SWAP `target2`; Toffoli controls; parameter angles; qubit-row and column changes; previous-step/play/pause/run-to-previous-breakpoint transport. Browser controls for most workflows remain under TODO.
- Inspector renders amplitude and probability tables, phase, full state-vector text, a state-vector probability chart, a register overview, per-qubit Bloch subtabs, and a repeated-shot histogram using true integer sample counts with zero-count outcomes (V-01, V-02, V-03, V-05, V-06, V-07 RESOLVED).
- `Debugger` and `DebuggerUI` are created together with each circuit replacement. Controller exposes Step, Run, Reset, scrub/seek, breakpoint toggle/clear, and run-to-breakpoint; valid breakpoints survive edits when still within the new schedule (V-09 RESOLVED: current-column and breakpoint markers rendered).
- P0-4 notify/render contract fixed: `AppController.notify()` (`src/ui/AppController.js:58-70`) builds and passes a full payload `{circuit, purity, selectedCell, currentVirtualColumn, breakpoints, pointer}` to all callbacks; `src/ui/canvasRenderer.js:5-16` consumes it with defaults `={}`; the `Cannot destructure property 'circuit' of 'undefined'` crash is resolved. Breakpoint terminology is step-oriented (`addStepBreakpoint`/`hasStepBreakpoint`/… in `src/debugger/BreakpointManager.js:70-92`, `src/ui/app-controller-debugger.js:94-107`, `#bp-step` in `index.html:189`). Residual "column breakpoint" wording in `src/debugger/debugger-breakpoints.js` doc comments is cosmetic only.
- Canvas renders semantic symbols: CZ → `Z`, CNOT → `⊕`, Toffoli → `⊗`, swapCross/swapLine, control dots (open stroke = anti-control), row glow keyed to linear entropy (V-05, V-07 RESOLVED).
- Purity `gamma_q` and linear entropy `S_L(q)` computed together in `src/inspector/Purity.js:5,31` and exposed via `src/ui/app-controller-inspector.js:5-6` (V-02 RESOLVED).

### Code, URL, AI, limits, and persistence (landed)

- Browser shell: canonical JSON editing with Enter-to-apply and live JSON syntax feedback, JSON download, copy confirmation, visible read-only compressed share-URL field with clipboard feedback, non-blocking import/error feedback, JSON file-picker import, exported-code output, initial `#circuit=` loading, `hashchange` reload (retains prior circuit on invalid hash), and six independently reachable tabs (Canonical JSON / Compressed URL / Exported Code / AI Explainer / AI Builder / I/O Analyzer) (C-01, C-02, C-03, C-05 RESOLVED; note: no `#import-textarea` exists by design — import reads `#code-view`).
- Circuit data save/load/clear from browser localStorage with visible success/error status (C-06 RESOLVED for mechanics; privacy disclosure text remains under TODO).
- `PanelModel.applyLayoutRects()` is applied to the CSS grid tracks so collapsed/hidden panels reclaim space (`src/ui/browserApp.js:144-156`, `:157-163`).
- AI Builder: prompt and qubit inputs (`#builder-qubits` wired to `setNumQubits`, `browser-ui-ai.js:44-51`), error status, deterministic fallback, internal retry path, model-aware cache-key support, and visible cache hit/miss (`(cache hit)`/`(cache miss)`, `browser-ui-ai.js:37,77`). The `#builder-model` field is read and passed to `setModel()` before `build()` (`browser-ui-ai.js:53-56,61-64`).
- AI Explainer: browser final/virtual-step selector, visible boundary + per-column top-k context, deterministic no-LLM fallback, trace-position restoration, cache key qualified with selected model (`src/ai/AIExplainer.js:191-194`) and boundary/state identity (`src/ui/aiExplainerView.js:110-113`) (P0-7 partial — see TODO for input listener and topK).
- I/O Analyzer: model-level final/step boundaries, selected-step validation, sparse top-k state grounding, causal-chain output, boundary-sensitive cache key; browser path consolidated into `src/ui/ioAnalyzerView.js` via `src/ui/browser-ui-io.js`, passing `stateBoundary` and `selectedStep` (`ioAnalyzerView.js:111-122`) and using public accessors `app.getStepTrace()`/`app.currentCircuit` (P0-5 partial — see TODO for the `currentState` bug).
- `IOAnalyzer.enrichWithLLM()` passes the actual instruction array/summaries/qubit count to the explainer instead of `explain([])`; AI fallback descriptions use registered gate IDs (C-11 RESOLVED).
- Controller circuit-ingress paths enforce a hard maximum of 20 qubits with a visible 15–20 advisory; JSON import and AI Builder application refuse over-limit circuits without replacing the current circuit (`browser-ui-ai.js:67-71`).
- Node CLI independently rejects input above 24 qubits before state allocation, exits non-zero, writes the diagnostic to stderr, and emits no stdout; `test/sim/limits.test.js:53-58,146-154` covers `isAllowed(24)`/`isAllowed(25)` and `evaluate(24)`/`evaluate(25)` (P0-11 partial — CLI guard still duplicates policy inline, see TODO).
- AI Builder and I/O Analyzer receive the controller's injected shared `Cache` instance; clear operations preserve instance identity via feature-scoped `clearByPrefix` invalidation (`Cache.clearByPrefix`, `IOAnalyzerUI` keys namespaced `io:`, `AIBuilderUI` keys `builder-v1`) and hit/miss is visible in the Builder UI (P0-13 partial — `new Cache()` fallback remains, see TODO).
- Browser-facing AI/I/O views use public controller accessors rather than `app._stepTrace`/`app._currentCircuit`/`app._status()`; `debugger`/`debuggerUI` getters return read-only facades (`src/ui/AppController.js:152-172`) and `getStateAtStep()` returns a copied read-only state (`:96-131`) (P0-14 partial — `getStepTrace().currentState` and `currentCircuit` still return mutable references, see TODO).

### Tests

- The real-browser CDP path under `test/browser/` can launch Chromium and connect through CDP; it is genuine browser plumbing, not a fake-DOM suite, but requires a provisioned browser runtime (absent here) so it skips and is not browser acceptance (P0-10/G-01 under TODO).
- Focused scripts exist for UI, interface, features, AI, debugger, simulator, circuit, editor, canvas, measurement, state, algorithms, validation, and cross-validation, routed through `npm test`/`scripts/run-tests.js`. DOM-shim coverage is supplemental evidence, not browser acceptance.
- All `browser-ui-*` modules have exact 1:1 test mirrors under 400 lines.

## QA

### Overall verdict

**Browser acceptance: limited / FAIL gate not passed.** Correctness contracts are broadly present at the code level, but no browser runtime is available in this environment, so the real-browser acceptance gate (G-01) cannot execute and no P0/E/V/C/P row may be moved to DONE on browser-evidence grounds. Several P1 contracts (editor workflows, inspector/debugger UI widgets, panels/layout/a11y beyond the landed infrastructure, reusable blocks, nested circuits) remain model-only without browser controls. Code hygiene items (Q-02 naming, Q-04 duplicate codec/mutable registry) and audit defects (B-01…B-11, L-01…L-08) remain open. This review ran no tests; verdicts are static readings of committed objects at `d2fdba1`.

### P0 acceptance matrix

| ID | Verdict | Evidence and unresolved gap |
|----|---------|------------------------------|
| P0-02 | PARTIAL | Shots coercion/rejection/floor land at `src/ui/browserApp.js:214-221`; `app-controller-shots.js:8` clamps to `Math.max(1,...)`. No upper bound on accepted shot counts and no browser-path regression test firing a `change` event on `#shots-input` or verifying a bound. |
| P0-04 | DONE | Step-oriented breakpoint aliases (`addStepBreakpoint`/`removeStepBreakpoint`/`toggleStepBreakpoint`/`getStepBreakpoints`/`hasStepBreakpoint`/`clearStepBreakpoints`) added; `#bp-column` renamed to `#bp-step` in `index.html:189` and `debuggerView.js`; `notify()` passes a consistent payload consumed by `canvasRenderer.js`. Only cosmetic "column breakpoint" wording remains in `debugger-breakpoints.js` comments. |
| P0-05 | PARTIAL | `ioAnalyzerView.js:111-122` passes `stateBoundary` and `selectedStep` to `ioAnalyzer.analyze` using public accessors `app.getStepTrace()` (`:113`) and `app.currentCircuit` (`:115`). Unresolved: `ioAnalyzerView.js:118` gates state on `typeof stepTrace.currentState === 'function'`, which is always false (`currentState` is an object getter at `src/sim/StepTrace.js:297`), so `options.state` is always `undefined` and sparse grounding is skipped (`src/ai/IOAnalyzerUI.js:282-288`). |
| P0-06 | DONE | Histogram `setBoundary()` connected via `app.onInspector()` (`browserApp.js:61`, `inspectorTabsView.js:8-14`); `renderShots` re-samples on every call without resetting the boundary (`inspectorHistogramView.js:19-21,41,48`); truthful 256-outcome caption (`:119-127`); bars legible (`MIN_BAR_W=12` at `:6`, `overflowX:auto` at `:12`); zero-count outcomes retained. |
| P0-07 | PARTIAL | Boundary selector, per-virtual-column top-k summaries, cache key qualified with model (`AIExplainer.js:191-194`) and state identity (`aiExplainerView.js:110-113`), no-cache fallback, trace restoration all in place. Unresolved: the numeric `#ai-selected-step` input has no `input`/`change` listener (`aiExplainerView.js:74-80`); `AIExplainer.js:76` truncates `topK.slice(0,8)` instead of the canonical 16 terms (`SparseSummary.TOP_K_DEFAULT = 16` at `SparseSummary.js:10`). |
| P0-08 | DONE (code) | `main.js:118` `aiMod?.registry` and `:120-126` guarded lookups make `src/ai/` deletion-safe within the two-line budget; `debugger/` and `inspector/` degrade gracefully. Isolated runtime deletion acceptance for all three leaves not yet proven by scenarios. |
| P0-09 + Q-03 | DONE | `src/ai/registry.js` exports only `registry`, lazy dynamic imports, no concrete re-exports; exact mirrors exist for `app-controller-placement`/`app-controller-gates`/`app-controller-structure`; `test/algorithms/dj.test.js` and `test/core/SparseSummary.test.js` exist. Stale/case-variant `test/ui/AppControllerPlacement.test.js` remains (reconcile under Q-02). |
| P0-10 | FAIL | Real-browser probe exists (`test/browser/real-browser-integration.test.js`) but no Chromium/Chrome/Firefox binary is provisioned; it skips gracefully and asserts only runtime/DOM presence, not any user workflow. Not browser acceptance. |
| P0-11 | PARTIAL | Browser ingress refuses >20 with a 15–20 advisory; JSON import and AI Builder refuse over-20 without mutation; CLI 24-qubit cap rejects before allocation with a stderr diagnostic and empty stdout. Unresolved: CLI guard duplicates policy inline instead of calling `isAllowed()` (`cli/cli.js:69` vs `src/sim/limits.js:28-30`); the Builder qubit input accepts any `n >= 1` with no 20-qubit cap (`browser-ui-ai.js:44-51`); no focused browser tests cover every ingress path; no CLI 24/25 boundary test driving `cli/cli.js`. |
| P0-13 | PARTIAL | Injected shared `Cache` identity preserved; `clearByPrefix` invalidation; `IOAnalyzerUI` keys namespaced `io:`; Builder hit/miss visible (`browser-ui-ai.js:37,77`). Unresolved: both consumers fall back to `new Cache()` when no instance injected (`AIBuilderUI.js:59`, `IOAnalyzerUI.js:97`); cache key/model qualification for Builder belongs to C-09+C-10 (landed). |
| P0-14 | PARTIAL | Browser views use public accessors; `debugger`/`debuggerUI` getters return read-only facades (`AppController.js:152-172`); `getStateAtStep()` returns a copied read-only state (`:96-131`). Unresolved: `getStepTrace()` returns `currentState` as a mutable reference (`:81`) and `currentCircuit` returns the mutable internal reference (`:74`); direct internal access is not prevented by tests. |

### Prior-P0 regression check (audit 12)

- Areas A, B, C hold; no regression found. Area D (auxiliary-qubit count synchronization) holds at model/controller level only (`_syncAuxQubitCounts` updates `AIBuilderUI` and `IOAnalyzerUI`), but browser views bind once at initialization and `#builder-qubits` is never re-synced; no focused test asserts the synchronization.

### P1 editor workflows (audit 13)

| ID | Verdict | Gap |
|----|---------|-----|
| E-01 | DONE (handler level) | Pointer drag-and-drop/cell selection via `Interaction` lands (`browser-ui-canvas.js`, `placementView.js`, `editor/Interaction.js`); ghost/snapped target and red/green conflict targets rendered. Native HTML5 `draggable`/`dragstart`/`drop` not used (pointer-based). |
| E-02 | DONE (handler level) | `selectGate`/`moveGate`/`deleteGate`/`replaceGate` handlers exist; keyboard Delete/Backspace deletion. No dedicated buttons for move/replace. |
| E-03 | FAIL | No focusable grid (`canvas` has no `tabindex`), no Enter/Space placement handler, no focus styling distinct from color. |
| E-04 | FAIL | Control-polarity/count, SWAP/Toffoli row-chooser, and angle-setting UI absent; methods exist only on controller/model. |
| E-05 | FAIL | Validated radian/degree parameter logic exists (`app-controller-gates.js:78-109`) but no radian/degree input, live preview, or apply/cancel UI. |
| E-06 | FAIL | `addQubitRow`/`removeQubitRow`/`addColumn`/`removeColumn` methods exist (`app-controller-structure.js`) but no visible add/remove row/column buttons or current counts. |
| E-07 | PARTIAL | Reset (`btn-reset`) and sample (`btn-sample`) buttons exist; Clear and New circuit are model-only (`clearCircuit`/`newCircuit` in `app-controller-structure.js`) with no visible distinct buttons. |
| E-08 | DONE | Conflicts route through one status channel (`#status`, `aria-live="polite"` at `index.html:202`; `AppController._status`/`setStatus` at `AppController.js:258-259`); conflict classes map to placement/gates/structure/deserialize paths. |

### P1 inspector/debugger (audit 14)

- V-01/V-02/V-03/V-05/V-06/V-07/V-09 DONE (see DONE section).
- V-04 FAIL: no rendered 2×2 density-matrix readout; `AppController.densityMatrix(q)` computes a single-qubit reduced summary but is not rendered; README still marks density-matrix displays as implemented.
- V-08 FAIL: `stepPrevious`/`playPause`/`runToPreviousBreakpoint` methods exist (`app-controller-debugger.js:29,36,62`) but no previous-step/play-pause/run-to-previous-breakpoint buttons in `index.html`; `btn-run` simulates all rather than play/pause.
- V-10 FAIL: no breakpoint predicate creation/selection/enable/disable/clear-all UI; `StepTrace.findStepWhere(predicate)` exists but is not exposed.

### P1 panels/layout/accessibility (audit 16)

- P-06/P-07 DONE (zoom/pan/large-grid via `browser-ui-canvas.js:44-60,118-128`; ARIA tab roles/state, keyboard tab nav, canvas label/fallback, aria-live status, pointer/touch + drop-target highlight via `browser-ui-tabs.js` and `browser-ui-canvas.js:82-91`).
- P-01 FAIL: no panel resize drag handles (`PanelModel.resizeRegion` at `panels.js:203` unwired).
- P-02 FAIL: no drag/dock UI (`PanelModel.dockRegion` at `panels.js:219` unwired).
- P-03 FAIL: z-order UI absent (all regions `zIndex: 0` at `main.js:77-80`; `setZOrder` unwired).
- P-04 FAIL: `PanelModel.saveLayout()`/`loadLayout()` exist (`panels.js:234,247`) but are not wired to localStorage (`browser-ui-storage.js` persists only circuit).
- P-05 FAIL: responsive breakpoints only at 900px/600px (`index.html:70,74`); no 320×568 breakpoint or narrow-layout acceptance.

### Code quality (audit 17)

| ID | Verdict | Gap |
|----|---------|-----|
| Q-01 | DONE | No `.js` file exceeds 400 lines; `browserApp.js` is 264 lines. |
| Q-02 | FAIL | 15 filename→primary-export mismatches remain: `canvasRenderer.js` (`initCanvasRenderer`), `ioAnalyzerView.js` (`initIOAnalyzerView`), `inspectorTabsView.js` (`initInspectorTabsView`), `inspectorStateView.js` (`initInspectorStateView`), `inspectorBlochView.js` (`initInspectorBlochView`), `inspectorHistogramView.js` (`initInspectorHistogramView`), `debuggerView.js` (`initDebuggerView`), `placementView.js` (`initPlacementView`), `panelView.js` (`initPanelView`), `codeView.js` (`initCodeView`), `panels.js` (no `panels` symbol), `aiBuilderView.js` (`initAIBuilderView`), `aiExplainerView.js` (`initAIExplainerView`), `src/algorithms/dj.js` (`deutschJozsa` vs base `dj`), `src/core/SparseSummary.js` (`marginals` vs base `SparseSummary`). Stale/case-variant extra mirror `test/ui/AppControllerPlacement.test.js` has no matching source. |
| Q-03 | DONE | Registry facade compliant (see P0-09 + Q-03). |
| Q-04 | FAIL | Duplicate URL-codec wiring: `src/main.js:20-21` wraps `encode/decode` and re-exports `URLCodec` at `:141`; `src/ui/AppController.js:1` imports `encode/decode` directly (`:247,:251`). `src/circuit/GateRegistry.js:23-24` holds mutable module-level `Map`s (`FIXED_GATES`, `PARAMETERIZED_GATES`) not frozen/copied; `getFixedGate` returns live array references. No module-scope `let` remains in `src/ui/*.js`. |

### Test quality (audit 18)

- Identity/browser-backed tests assert static DOM presence and runtime/error plumbing; no user workflow exercised. P1 workflows exercised only against hand-built `window`/`document` shims. P1 additions landed with byte-identical mirror tests (existence, not behavior). Per-check verdicts held in `.tmp/audit-18-test-quality.md`; no per-check split asserted here.

### Backend and CLI contract (audit 19)

- StepTrace extraction PASS (with `B-02` naming defect). Engine parity PARTIAL (SWAP-with-controls disagreement: `B-03`). Deutsch–Jozsa PASS in production; test oracle mismatches ancillary rows for n>1 (`B-01`). SparseSummary AI contract PASS in production with `B-08` risk (unvalidated `k`/`probThreshold`, unclamped `sl`). `core/SparseSummary.js` PARTIAL (dead, duplicates AI impl: `B-09`). CLI qubit cap PARTIAL (centralized cap value but guard duplicates policy, invalid-count mislabeled, no focused contract test, unbounded output: `B-05`/`B-06`/`B-07`). GateRegistry immutability PARTIAL (`B-04`). AI registry error handling PARTIAL (swallows all errors: `B-10`). Agent-log/tracker truthfulness FAIL — eight false or overstated recorded claims (`L-01`…`L-08`); corrected by this accurate rewrite.

## TODO

Scope note: authoritative baseline clauses are committed `805bf96:docs/Plans/UI.md`. All baseline IDs appear here or under DONE; exactly two merges are permitted (`P0-09 + Q-03`, `C-09 + C-10`). This section is unresolved-only; every entry is unchecked.

### P0 acceptance gaps

- [ ] **P0-02 — Browser shot-count input:** Add an upper-bound policy for accepted shot counts and a browser-path regression test for the `#shots-input` change handler (ordinary numeric string, invalid/fractional input, visible error, preservation of prior valid count). Coercion/rejection/floor already land at `src/ui/browserApp.js:214-221`.
- [ ] **P0-05 — I/O Analyzer boundary and cache state:** Fix `src/ui/ioAnalyzerView.js:118` so `options.state` is the actual selected-boundary state (not `undefined`): `currentState` is an object getter, not a function. Verify a Bell-state before/after reproduction proves sparse state/cache results match the selected boundary and that different actual states cannot share stale analysis. Use public controller accessors only.
- [ ] **P0-07 — AI Explainer grounding and boundary:** Attach `input`/`change` behavior to the numeric `#ai-selected-step` input (`src/ui/aiExplainerView.js:74-80`); preserve canonical top-16 sparse-summary terms instead of truncating to 8 (`src/ai/AIExplainer.js:76`); qualify read-only-trace semantics. Browser verification of numeric virtual-step editing, later virtual columns using per-column summaries, visible context, distinct cache entries by boundary/state, fallback behavior, canonical top-16 terms, and trace-position restoration.
- [ ] **P0-08 — Optional-leaf deletability acceptance:** Prove isolated runtime scenarios where deletion of `src/ai/`, `src/debugger/`, or `src/inspector/` leaves the application operational with no more than a two-line `src/main.js` diff and zero leaf-to-leaf imports. Code fix is in (`aiMod?.registry`); runtime acceptance scenarios are not.
- [ ] **P0-10 — Genuine browser integration:** Provision a Chromium-compatible browser in the test environment/CI without a JS dependency; align browser discovery with the Chromium-only CDP launcher. Extend the CDP suite beyond DOM presence to exercise startup, palette/pointer placement, canvas repaint, Inspector tabs/widgets, Debugger transport/timeline/breakpoints, code import/export/share/copy, AI Builder/Explainer, I/O Analyzer, URL/hash routing, panel toggles, and failure paths. No unconditional pass/skip-as-success; record the real runtime used.
- [ ] **P0-11 — Browser and CLI qubit limits:** Apply the 20-qubit hard refusal and 15–20 advisory to every browser ingress path including the Builder qubit input before a model request (`browser-ui-ai.js:44-51` currently accepts any `n >= 1`). Independently enforce the Node CLI `n=24` cap by calling `isAllowed(n)` instead of duplicating policy inline (`cli/cli.js:69`); add a focused CLI test proving 25-qubit refusal (non-zero exit, empty stdout, stderr cap diagnostic) plus a 24-qubit allowed case.
- [ ] **P0-13 — Shared-cache lifecycle:** Eliminate the `new Cache()` fallback in `src/ai/AIBuilderUI.js:59` and `src/ai/IOAnalyzerUI.js:97` so the injected instance is always preserved; expose hit/miss in the I/O Analyzer UI as well as the Builder UI.
- [ ] **P0-14 — Public controller API:** Make `getStepTrace()` return a copied immutable snapshot (not the mutable `currentState` reference at `AppController.js:81`) and make `currentCircuit` return a safe facade (not the mutable internal reference at `:74`); add tests that fail on private-field access and prove consumers receive a compatible immutable snapshot.

### Editor interaction and circuit-editing workflows

- [ ] **E-03 — Keyboard-accessible gate placement and editing:** Make the grid/proxy focusable (`index.html:98` `<canvas>` has no `tabindex`), add arrow traversal over occupied/empty cells, keyboard-arm a palette gate and Enter/Space to place it, and provide visible focus/selected/pending states distinct from color (`src/ui/placementView.js`, `src/ui/canvasRenderer.js`).
- [ ] **E-04 — Controls, control count, SWAP target2, Toffoli controls, angles:** Add browser UI to toggle control polarity/count, choose SWAP/Toffoli rows, and set gate parameter angles; automatic row allocation only as an explicit fallback with allocated rows shown before commit (`src/ui/app-controller-gates.js`, `src/editor/Interaction.js`, `src/canvas/Renderer.js`).
- [ ] **E-05 — Gate-properties/parameter editor:** Add validated radian/degree input with live preview and apply/cancel; cancel leaves the model unchanged; palette placement offers an explicit default-angle override (`src/ui/app-controller-gates.js:78-109`, `src/editor/gatePalette.js`).
- [ ] **E-06 — Add/remove qubit rows and columns:** Add visible controls and current counts; row removal safely remaps targets/controls/target2 or names the exact blocking gate and leaves the circuit unchanged; column removal states whether later columns shift or remain a gap; every success/refusal updates canvas/history/debugger/status (`src/ui/app-controller-structure.js`, `src/ui/browserApp.js`, `index.html`).
- [ ] **E-07 — Clear/new circuit, sample reset, unambiguous resets:** Add distinct visible actions for Clear circuit (retains row count, removes gates), New circuit (establishes chosen row count), and sample reset; `Clear`/`Reset Circuit` labels must not imply behavior they do not perform (`src/ui/app-controller-structure.js:131,139`, `index.html`).

### Inspector, debugger, and visualization completeness

- [ ] **V-04 — Density-matrix readout or corrected README:** Visibly render the selected qubit's reduced 2×2 matrix or explicitly correct `README.md` to state no browser density-matrix readout exists (`src/ui/app-controller-inspector.js:19` computes it but is not rendered).
- [ ] **V-08 — Debugger transport controls:** Add previous-step, play/pause, and run-to-previous-breakpoint buttons with state/status feedback and deterministic end-of-timeline behavior (`src/ui/app-controller-debugger.js:29,36,62`, `src/ui/debuggerView.js`, `index.html`).
- [ ] **V-10 — Breakpoint predicate configuration:** Add predicate creation/selection, enable/disable, clear-all, and active-state UI matching the documented contract (`src/debugger/BreakpointManager.js`, `src/debugger/DebuggerUI.js`, `index.html`).

### Code, URL, AI, and persistence workflows

- [ ] **C-04 — Exported-code view staleness:** `storage.setExportCode(app)` is not called after AI Builder replacement (`browser-ui-ai.js:72` applies the circuit and updates `codeEl` but not the Exported Code view); ensure exported code matches canonical JSON after AI replacement.
- [ ] **C-06 — Circuit/layout persistence privacy disclosure:** Add an explicit statement that persisted data remains in browser storage and is not sent to a server (`index.html:177` area).
- [ ] **C-07 — AI Builder retry/error/model feedback and replacement confirmation:** Add a visible retry action, requested-model/error details, and confirmation before replacing a non-empty edited circuit with a no-mutation cancel path; currently `app.applyCircuit(result.circuit)` runs immediately without confirmation (`browser-ui-ai.js:72`).
- [ ] **C-12 — Reusable blocks and algorithm insertion:** Populate the `Subcircuits` palette category (defined but empty in `src/editor/gatePalette.js:14,19-35`) with saved-block and algorithm-template insertion workflows.
- [ ] **C-13 — Nested-circuit expansion/collapse and breadcrumbs:** Add editor expansion/collapse and breadcrumb inspection for nested circuits (`src/circuit/Flatten.js` supports the data model; no editor views expose expand/collapse or breadcrumbs).

### Panels, layout, responsiveness, and accessibility

- [ ] **P-01 — Layout rectangles reclaim space:** Wire `PanelModel.resizeRegion()` to visible pointer/keyboard resize handles so collapsed panels reclaim track space; persistent keyboard-reachable restore control (`src/ui/panels.js`, `index.html`, `src/ui/browserApp.js`).
- [ ] **P-02 — Resize, drag/dock, z-order, persistence:** Add drag-to-dock and z-order controls altering actual DOM geometry; persist geometry/visibility/dock/z-order to localStorage and restore exactly after reload (`src/ui/panels.js:203,219,234,247` exist but unwired).
- [ ] **P-03 — Responsive/mobile behavior:** Add responsive breakpoints covering 320×568, 360×640, 390×844, 768×1024, 1024×600, 1280×720 and wide desktop; keep every control reachable without clipping/horizontal scroll (`index.html:70,74` only cover 900px/600px).
- [ ] **P-04 — Layout persistence:** Wire `PanelModel.saveLayout()`/`loadLayout()` to browser storage so layout restores after reload (`src/ui/browser-ui-storage.js` persists only circuit).

### Code quality, architecture, and documentation

- [ ] **Q-02 — UI filename/export alignment:** Rename/expose primaries so every primary export matches its base filename (15 mismatches listed under Q-02 above); give `src/algorithms/dj.js` a `dj` primary and `src/core/SparseSummary.js` a `SparseSummary` primary; reconcile or remove the stale/case-variant `test/ui/AppControllerPlacement.test.js` mirror; all imports use explicit `.js` paths.
- [ ] **Q-04 — Unused imports, duplicate codec, module state:** Retain one canonical URL-codec implementation and route every browser/headless caller through it (currently duplicated in `src/main.js:20-21,:141` and `src/ui/AppController.js:1,:247,:251`); freeze or copy the mutable `GateRegistry` maps (`src/circuit/GateRegistry.js:23-24`) or document a canonical exception.
- [ ] **Q-05 — README status accuracy:** Update README browser-UI claims only after browser acceptance: density-matrix display, reusable blocks, entanglement highlighting, drag-and-drop, JSON/URL persistence, and all "Scaffold-only"/"Planned"/"In progress" labels.
- [ ] **Q-06 — One live tracker with exact structure:** Keep this file as the single live checklist with exactly one `## DONE`, one `## QA`, one `## TODO` in that order; no continuation markers, no duplicated historical checklist, 55 baseline IDs represented across DONE + TODO through only the two permitted merges.

### Audit-derived canonical blockers

- [ ] **B-01 — DJ unit-test oracle hardcodes ancilla row 1:** `test/algorithms/dj.test.js:41,45-46` target row 1 while the ancilla is row `n`; only `n=1` exercised. Parameterize helpers by `n`, assert the oracle targets row `n`, add `n=2`/`n=3` constant-one/balanced cases, keep `n=1`.
- [ ] **B-02 — step-trace split kebab filenames:** `src/sim/step-trace-apply.js` exports `applyColumn` and `src/sim/step-trace-compare.js` exports `toleranceFor`/`compareStates`; neither filename matches a primary export. Rename to `stepTraceApply.js`/`stepTraceCompare.js` with matching primaries, update `src/sim/StepTrace.js:19-20` and mirrors, or record a convention exemption.
- [ ] **B-03 — `applyColumn`/`Evaluator` disagree on SWAP with controls:** `src/sim/Evaluator.js:77-80` rejects controls while `src/sim/step-trace-apply.js:40-45` does not. Share one dispatch or add the same control check; add mirror cases for SWAP with controls, CZ, Toffoli, anti-controls, `Rx`.
- [ ] **B-04 — Sealed gate registry content mutable:** `src/circuit/GateRegistry.js:23-24,72-76,84-86` seals the API but maps/tuples stay mutable through the public getter. Freeze/copy stored tuples, use an explicit seal flag, remove duplicate freezes, correct comments.
- [ ] **B-05 — CLI cap guard duplicates `isAllowed()` and mislabels invalid counts:** `cli/cli.js:69-73` re-implements policy; `:70` labels invalid counts as over-cap though `src/circuit/Serializer.js:137-142` rejects them first. Call `isAllowed(n)`; keep Serializer rejection and over-cap paths distinct and correctly worded; keep stdout empty on refusal.
- [ ] **B-06 — CLI 24/25 boundary has no regression test:** no test runs `cli/cli.js`. Add a 25-qubit refusal case (non-zero exit, empty stdout, cap-naming stderr diagnostic) plus a 24-qubit allowed case.
- [ ] **B-07 — CLI n=24 permits multi-gigabyte JSON:** `cli/cli.js:40-53,84` materializes every amplitude/probability with no output envelope. Document/measure the practical envelope or define a sparse/output-size policy while keeping stdout valid JSON and fail-closed.
- [ ] **B-08 — SparseSummary `k`/`probThreshold` unvalidated, `sl` unclamped:** `src/ai/SparseSummary.js:70,83,134`. Validate/clamp `k <= 16`, `probThreshold >= 1e-4`, `sl` into `[0, 0.5]`.
- [ ] **B-09 — `src/core/SparseSummary.js` dead and duplicating:** no production importer at `d2fdba1`; output shape differs from `src/ai/SparseSummary.js`. Delete the dead module and mirror, fix the stale header, or adapt the AI boundary to the core implementation.
- [ ] **B-10 — `src/ai/registry.js` swallows every import error:** `src/ai/registry.js:28-33` catch-all returns `undefined`. Rethrow errors other than module-not-found so a broken leaf surfaces instead of silently yielding `undefined`.
- [ ] **B-11 — Unused import in StepTrace:** `src/sim/StepTrace.js:18` imports `StateVector` but never references it. Remove the import.

### L-items (agent-log/tracker truthfulness)

- [ ] **L-01…L-08:** Eight false/overstated recorded claims (kebab-case CONVENTIONS compliance, "exact mirror" for mismatched export, CLI cap "verified" by manual probe, "all files under 400 lines", largest-file misidentification, "P1+ retained" / "all P0 verified", module-level-mutable-state "fixed", UI.md 1:1 invariant and CLI-cap wording). All are corrected by this accurate rewrite of `docs/Plans/UI.md` against the committed tree at `d2fdba1`; the referenced `docs/AGENT_LOGS/*.md` entries are historical records and remain unchanged.

### Browser acceptance gate

- [ ] **G-01** — Run and record a real-browser acceptance pass (place, edit, run, inspect steps, AI explainer, history, persistence, limits) in a WebSocket-capable browser runtime, replacing the unconditional identity probe (`test/browser/real-browser-integration.test.js:34-50`) and complementing the CDP test (`:52-151`). Until G-01 passes, no P0/E/V/C/P row may move to DONE.

### Tracker maintenance obligations

- [ ] **T-01** — Keep exactly `## DONE`, `## QA`, `## TODO`, once each and in that order, with no other `##` headings.
- [ ] **T-02** — Keep TODO unresolved-only, every entry `- [ ]`, all 55 baseline IDs carried across DONE + TODO through only the two permitted merges (`P0-09 + Q-03`, `C-09 + C-10`), 14 audit-derived entries, seven non-baseline entries (`G-01`, `T-01`…`T-06`).
- [ ] **T-03** — Record review basis (`d2fdba1`, `UI 6.2`), baseline (`805bf96`, `UI Plan 5`), and excluded commit (`c10db0c`, `Skip shor by default`); no continuation marker.
- [ ] **T-04** — Keep `docs/Plans/UI Audit Historical.md` byte-for-byte unchanged; do not modify `docs/Plans/UI.md` until TODO rows are implemented.
- [ ] **T-05** — Before publishing, run `git diff --check` and confirm `git status --short` shows only intended files.
- [ ] **T-06** — When an implementation wave is authorized, run `npm test` plus syntax/browser validation and record results as evidence; this review ran no tests.

### Audit metadata
- Source reports: 20 (`.tmp/audit-01-changeset.md` … `.tmp/audit-19-backend-contract.md`, audit-04 split into `-04a`/`-04b`).
- Baseline requirements reconciled: 55 (11 P0 + 8 E + 10 V + 13 C + 7 P + 6 Q).
- Audit-derived entries: 14 (`B-01`…`B-11`, consolidated `L-01`…`L-08`, two audit-17 hygiene additions).
- Non-baseline entries: 7 (`G-01`, `T-01`…`T-06`).
- Tests executed during this review: none — static reading of committed objects only; browser probes are not browser acceptance.
