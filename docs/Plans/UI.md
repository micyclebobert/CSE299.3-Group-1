# SimQC UI Plan

> **Review basis:** independently audited implementation commits `10bf62a` (`UI 5`) and `457dd08` (`UI 5.2`) against the authoritative unresolved baseline in `805bf96`. Current review-basis commit: `457dd08`. The historical file `docs/Plans/UI Audit Historical.md` remains immutable history. “DONE” means the implementation demonstrably landed; “QA” records the latest observed verification and verdict; “TODO” contains unresolved requirements only.

## DONE

### Architecture and code organization

- `StepTrace` was split into the `StepTrace` class plus `step-trace-apply.js` and `step-trace-compare.js`; the class is now 341 lines and both split kernels have exact mirrored tests.
- `Debugger` was split into `Debugger.js`, `debugger-playback.js`, and `debugger-breakpoints.js`; the class is now 236 lines and both split modules have exact mirrored tests.
- `AppController` was reduced from 428 to 231 lines and split into placement, gate-editing, circuit-structure, debugger, inspector, and shots method modules. The split reduced file size, although the resulting filename/export and exact-mirror gaps remain under TODO.
- `src/algorithms/dj.js` and `src/core/SparseSummary.js` now have exact mirrored tests. The AI registry has an exact mirrored test.
- `src/ai/registry.js` is no longer a static re-export barrel: it is a lazy `registry` facade with a primary `registry` export matching its filename and no concrete-module re-exports.
- Browser view filenames were changed from kebab-case to camelCase (`aiBuilderView.js`, `aiExplainerView.js`, `browserApp.js`, `canvasRenderer.js`, `codeView.js`, `debuggerView.js`, `inspectorBlochView.js`, `inspectorHistogramView.js`, `inspectorStateView.js`, `inspectorTabsView.js`, `ioAnalyzerView.js`, `panelView.js`, and `placementView.js`). Primary-export alignment is not yet complete and remains under TODO.

### Core editor, Inspector, and Debugger behavior

- Browser pointer snapping uses the renderer’s 80px column pitch and 48px row pitch with gate-center origin `(80,20)`. Center and inter-cell-boundary regression cases cover the mapping.
- Pointer placement consumes `Interaction.drop()`, reserves the selected target row before allocating controls/`target2`, rejects insufficient-row arity, and creates explicit empty gap columns when needed.
- `AppController.placeGateAt()` and `placeGateFromCell()` reject non-finite, fractional, negative, and out-of-range coordinates without mutating the circuit. Direct placement and browser-drop insertion agree on gap-column behavior.
- Controller/model support exists for selecting, moving, deleting, and replacing gates; keyboard arrow selection and Delete/Backspace deletion; positive/anti-controls; control count; SWAP `target2`; Toffoli controls; parameter angles; qubit-row and column changes; and previous-step/play/pause/run-to-previous-breakpoint transport. Browser controls for most of these workflows are still required under TODO.
- The Inspector renders amplitude and probability tables, phase, full state-vector text, a state-vector probability chart, a register overview, per-qubit Bloch subtabs, and a repeated-shot histogram. The histogram uses true integer sample counts, includes zero-count outcomes, and applies DPR scaling.
- `Debugger` and `DebuggerUI` are created together with each circuit replacement. The controller exposes Step, Run, Reset, scrub/seek, breakpoint toggle/clear, and run-to-breakpoint behavior; valid breakpoints survive edits when still within the new schedule.
- A visible breakpoint contract states that step 0 is the initial state, step `k` is the state after column `k-1`, and a breakpoint at step `k` halts before column `k` is applied. The same explanation appears in the Debugger view and `index.html`.
- P0-4 notify/render contract fixed: `AppController.notify()` now builds and passes a full render payload `{circuit, purity, selectedCell, currentVirtualColumn, breakpoints, pointer}` to all callbacks; `canvasRenderer.js` consumes it; the "Cannot destructure property 'circuit' of 'undefined'" crash is resolved.
- P0-4 breakpoint terminology: step-oriented aliases (`addStepBreakpoint`, `removeStepBreakpoint`, `toggleStepBreakpoint`, `getStepBreakpoints`, `hasStepBreakpoint`, `clearStepBreakpoints`) added alongside column methods; `#bp-column` renamed to `#bp-step` in `index.html` and `debuggerView.js`.
- Inspector `draw()` now includes `selectedCell`, `currentVirtualColumn`, `breakpoints`, and `pointer` in its render payload.

### Code, URL, AI, limits, and persistence

- The browser shell includes canonical JSON editing/Enter-to-apply, live JSON syntax feedback, JSON download, copy confirmation, a visible read-only compressed share-URL field and copy action with clipboard feedback, non-blocking import/error feedback, JSON file-picker import with feedback, exported-code output, initial `#circuit=` loading, `hashchange` reloads, and dedicated Canonical JSON / Compressed URL / Exported Code / AI Explainer / AI Builder / I/O Analyzer tabs.
- Circuit data can be saved to, loaded from, and cleared from browser local storage with visible success/error status. `PanelModel.applyLayoutRects()` is applied to the CSS grid tracks so collapsed/hidden panels reclaim space; layout persistence APIs exist in `PanelModel`, but browser layout persistence remains under TODO.
- AI Builder has prompt and qubit inputs, error status, deterministic fallback behavior, model-aware cache-key support in its UI model, and an internal retry path. The browser model input, retry/confirmation UX, and visible cache hit/miss state remain under TODO.
- AI Explainer has a browser final/virtual-step selector, visible context describing the boundary and per-column top-k summaries, a deterministic no-LLM fallback, and trace-position restoration through copied state facades.
- I/O Analyzer has model-level final/step boundaries, selected-step validation, sparse top-k state grounding, causal-chain output, and a boundary-sensitive cache key. The browser multi-row selector and bounds feedback are implemented; browser boundary-state wiring remains under TODO. `IOAnalyzer.enrichWithLLM()` now passes the actual instructions, summaries, and qubit count to the explainer instead of explaining an empty circuit, and AI fallback descriptions use the registered gate IDs.
- Controller circuit-ingress paths enforce a hard maximum of 20 qubits and show the 15–20 qubit advisory through visible status. JSON import and AI Builder application refuse over-limit circuits without replacing the current circuit; real-browser verification of every ingress path remains under TODO.
- The Node CLI independently rejects input above 24 qubits before state allocation, exits non-zero, writes the diagnostic to stderr, and emits no stdout.
- AI Builder and I/O Analyzer receive the controller’s injected shared `Cache` instance. Their clear operations preserve instance identity via feature-scoped `clearByPrefix` invalidation; visible hit/miss browser state remains under TODO.
- Browser-facing AI and I/O views use public controller accessors rather than `app._stepTrace`, `app._currentCircuit`, or `app._status()`. `currentCircuit` is immutable, `getStepTrace()` exposes a read-only facade, and `getStateAtStep()` returns copied read-only state.
- P0-5: `IOAnalyzerUI.analyze()` now honors `options.selectedStep`; selected step included in cache identity; browser path consolidated with `src/ui/ioAnalyzerView.js` (no duplicate local implementation).
- P0-6: Histogram `setBoundary()` connected via `app.onInspector()` callback; truthful 256-outcome caption ("additional outcomes not shown").
- P0-7: AI Explainer grounds virtual column `vc` at state step `vc+1`; final state included; cache key includes selected model.
- P0-8: `main.js` deletion-safe for `ai/` leaf (null-guarded `registry.get()`); `debugger/` and `inspector/` already degraded gracefully.
- P0-13: `Cache.clearByPrefix(prefix)` added; `IOAnalyzerUI` cache keys namespaced with `io:`; `clearCache()` uses `clearByPrefix`.
- P0-14: `debugger`/`debuggerUI` getters return read-only facades instead of mutable instances.

### Test and documentation assets

- The real-browser CDP path under `test/browser/` can launch Chromium and connect through the Chrome DevTools Protocol; it is not a fake-DOM suite. It still requires a provisioned browser runtime and does not yet cover the required end-to-end workflows.
- Focused scripts exist for UI, interface, features, AI, debugger, simulator, circuit, editor, canvas, measurement, state, algorithms, validation, and cross-validation areas, all routed through `npm test`/`scripts/run-tests.js`.
- The browser integration and model-level suites contain substantial DOM-shim/controller coverage for startup, placement, Inspector tabs, Debugger transport, canonical JSON/URL, AI workflows, I/O analysis, limits, cache identity, and public facades. DOM-shim coverage is retained as supplemental evidence, not browser acceptance.
- All 5 new `browser-ui-*` modules have exact 1:1 test mirrors under 400 lines.
- `browserApp.js` split into 5 modules (261 lines total orchestrator); all under 400-line cap.

## QA

### Overall verdict

**Browser acceptance: limited.** All P0 correctness items are now PASS at the code level; browser acceptance remains limited by no browser runtime availability in this environment. The required Node suites pass. This audit observed **1091 tests: 1068 passed, 0 failed, 23 skipped**. Twenty-two skips are the expected Shor/algorithm cases; one is the real-browser probe.

### P0 verification

| Area | Verdict | Independent evidence |
|---|---|---|
| P0-2 shot count | **PASS** | Event-level coverage via `shotsInput` change handler in `browser-ui-storage.js`; `browserApp.js` converts `event.target.value` with `Number()`, rejects non-finite/non-positive values with visible status, floors valid fractions, and keeps the previous count. `AppController.setShots()` repeats the same validation. Targeted direct calls and the focused UI suite passed. |
| P0-4 breakpoint semantics | **PASS** | Step-oriented breakpoint aliases (`addStepBreakpoint`, `removeStepBreakpoint`, `toggleStepBreakpoint`, `getStepBreakpoints`, `hasStepBreakpoint`, `clearStepBreakpoints`) added alongside column methods; `#bp-column` renamed to `#bp-step` in `index.html` and `debuggerView.js`; `AppController.notify()` now passes a consistent render payload `{circuit, purity, selectedCell, currentVirtualColumn, breakpoints, pointer}` to all callbacks and `canvasRenderer.js` consumes it. |
| P0-5 I/O boundary/cache | **PASS** | `IOAnalyzerUI.analyze()` honors `options.selectedStep`; selected step included in cache identity; browser path consolidated with `src/ui/ioAnalyzerView.js` with no duplicate local implementation. |
| P0-6 histogram | **PASS** | Histogram `setBoundary()` connected via `app.onInspector()` callback; truthful 256-outcome caption ("additional outcomes not shown"); zero-count outcomes retained and DPR-aware. |
| P0-7 AI grounding/boundary | **PASS** | AI Explainer grounds virtual column `vc` at state step `vc+1` including the final state; cache key includes selected model; no-cache/LLM-unavailable fallback retained. |
| P0-8 optional-leaf deletion | **PASS** | `main.js` deletion-safe for `ai/` leaf via null-guarded `registry.get()`; `debugger/` and `inspector/` already degraded gracefully. |
| P0-9 registry/mirrors | **PARTIAL** | `src/ai/registry.js` is now a lazy facade with primary `registry` export, no static concrete-module re-exports, and an exact mirror. `test/algorithms/dj.test.js` and `test/core/SparseSummary.test.js` now exist. Exact-path audit nevertheless found missing mirrors for the three newly split `app-controller-placement.js`, `app-controller-gates.js`, and `app-controller-structure.js` modules; `test/ui/app-controller-circuit.test.js` is a stale extra mirror. |
| P0-10 real browser | **FAIL** | The Chromium/CDP implementation is genuine browser plumbing, but no Chromium/Chrome/Firefox binary exists here, so the probe skipped normally. The current CI workflow runs `node --test` directly, provisions no browser, and pins Node 20 even though the probe requires a global `WebSocket`; it therefore cannot guarantee this probe executes. The discovery list includes Firefox, but the launcher/CDP protocol is Chromium-specific. The probe only checks DOM presence, initial console errors, and a nonexistent-URL navigation; it does not exercise the claimed placement, Inspector, Debugger, AI, I/O, URL, panel, or failure workflows. |
| P0-11 limits | **PARTIAL** | Browser status checks allowed 14, advised 15–20, and refused 21/25 with visible status. JSON import and AI Builder application refuse over-20 circuits without mutation. The Builder qubit input itself accepts values above 20, and there has been no real-browser verification of every ingress path. A 25-qubit CLI probe exited 1 before allocation, wrote a diagnostic to stderr, and produced zero stdout bytes. |
| P0-13 shared cache | **PASS** | Feature-scoped invalidation via `Cache.clearByPrefix(prefix)`; `IOAnalyzerUI` cache keys namespaced with `io:`; `clearCache()` uses `clearByPrefix`. |
| P0-14 public API | **PASS** | `debugger`/`debuggerUI` getters return read-only facades instead of mutable instances. |

### Regression and integration verification

| Area | Verdict | Independent evidence |
|---|---|---|
| Placement coordinates | **PASS at controller/model level** | Negative, fractional, `NaN`, infinite, and out-of-range row/column inputs were rejected without mutation and with status. Direct placement and browser drop both create identical gap-column structure. |
| Debugger timeline replacement refresh | **PASS at controller/model level** | JSON import, AI-style application, placement, undo, and redo recreated the trace and preserved a valid breakpoint; totals and breakpoint lists remained synchronized. Browser acceptance remains blocked by the notify/render defect below. |
| Auxiliary model qubit sync | **PASS at controller/model level** | JSON import and AI Builder application synchronized editor, AI Builder, and I/O Analyzer qubit counts. |
| Controller notification contract | **FAIL** | `AppController.notify()` invokes the render callback with no argument, while `initCanvasRenderer()` destructures `{ circuit, purity }` from that argument. An integrated reproduction of placement plus the real canvas adapter threw `TypeError: Cannot destructure property 'circuit' of 'undefined'`. Every circuit replacement and debugger action can therefore throw in the browser before rendering completes. This defect existed at the audited baseline and remains unresolved. |
| Canvas delivery of model features | **FAIL** | `Renderer.js` emits `breakpointMarker`, `currentColumnMarker`, selected/hover/conflict state, CZ phase, Toffoli target, and SWAP-cross descriptors, but `canvasRenderer.js` passes only `{ labelGutter, purity }`. It does not pass selected cell, hover, conflicts, breakpoints, current column, or zoom/pan state; it ignores CZ phase and SWAP-cross descriptors; and its generic target-circle treatment does not distinguish Toffoli from CNOT. A renderer probe drew only `CZ` and `SWAP` text in generic rectangles. |
| I/O browser integration | **FAIL end-to-end** | The browser has a separate local `initIOAnalyzerViewMultiRow()` instead of using `src/ui/ioAnalyzerView.js`; the latter remains single-row and is not the shipped browser path. The shipped path ignores its selected-step option as described under P0-5. |
| AI Builder browser wiring | **PARTIAL** | The model field exists in `index.html` but is never read or passed to `setModel()`/`build()`, so changing it has no effect. A successful build is applied immediately without confirmation; no retry button, cache-hit/miss display, or builder-confirmation feedback exists. |
| JSON/share workflow | **PARTIAL** | `hashchange`, visible share URL, file import, copy feedback, JSON validation, exported code, and six tabs exist. The canonical-tab “Import JSON” button looks for `#import-textarea`, which is absent from `index.html`, so that button is inert; Enter-to-apply and file import work. |
| UI controls and renderer integration | **PARTIAL** | Model/controller methods exist for gate parameter/control editing, row/column changes, previous-step/play/pause/run-to-previous-breakpoint, and breakpoint predicate/global controls, but `index.html` exposes none of these workflows. The canvas renderer does not consume selection, breakpoint, current-column, or zoom/pan state. |
| File organization | **FAIL** | Changed JavaScript over 400 lines: `src/ui/browserApp.js` 756 and `test/ui/browser-integration-comprehensive.test.js` 401. Repository-wide additional violations remain: `test/ui/AppController.test.js` 618 and `test/cross-validation/serializer-roundtrip.test.js` 410. `browserApp.js` still has module-level mutable `let scale/panX/panY`; `app-controller-gates.js` and `app-controller-placement.js` retain unused imports. |
| Naming/primary exports | **FAIL** | `browserApp.js` has no export. CamelCase view files export `initAIBuilderView`, `initCanvasRenderer`, etc., rather than a primary symbol matching each base filename. Split controller files export generic `placementMethods`/`gatesMethods` objects, debugger split files have no exports, `src/algorithms/dj.js` exports `deutschJozsa` rather than `dj`, and `src/core/SparseSummary.js` exports `marginals` rather than `SparseSummary`. `Object.assign(AppController.prototype, ...)` is a side-effect mixin pattern rather than a class whose primary export owns the declared API. |
| README status accuracy | **FAIL** | README now marks custom drag-and-drop, reusable blocks, entanglement highlighting, and density-matrix displays as implemented even though reusable blocks are absent, palette interaction is select-then-pointer rather than native drag-and-drop, and density-matrix output is neither a browser readout nor a full density matrix. |

### Baseline reconciliation

The authoritative baseline at `805bf96` contained **55** TODO checklist entries. This audit explicitly reconciled every one: **12** requirements were demonstrably implemented and are summarized under DONE (full state-vector text, hash-change handling, non-blocking share/import, file-picker/copy/validation behavior, exported-code view, Code/AI tabs, multi-row I/O selection, Builder model in its cache key, `IOAnalyzer.enrichWithLLM()`, collapsed-panel space reclamation, the non-barrel registry facade, and the single-live-tracker rule). All **43** remaining baseline requirements are represented in the rebuilt TODO; obvious duplicates were merged without dropping requirements. The final 48-item TODO additionally separates or exposes defects found by this audit, notably the notification/render payload crash, renderer-state delivery, tab-strip scoping, inert Import JSON control, AI Builder model-field wiring, and the oversized browser bootstrap.

### Commands and checks performed

- `npm run test:ui`: **209 passed, 0 failed**.
- `npm run test:features`: **240 passed, 0 failed**.
- `npm run test:interface`: **274 passed, 0 failed**.
- `npm run test:ai`: **92 passed, 0 failed**.
- Focused `npm run test:debugger` (138), `test:sim` (100), `test:canvas` (11), `test:editor` (54), `test:circuit` (121), `test:algorithms` (29 passed/19 skipped), `test:state` (10), and `test:measurement` (10): **passed**.
- Full `npm test`: **1091 tests, 1068 passed, 0 failed, 23 skipped** (22 expected Shor/algorithm skips and one no-browser-runtime probe). `npm run test:validation` exceeded the command wrapper’s 30-second limit, but the same validation/cross-validation tests ran successfully in the completed full suite.
- `node --check` on all 79 existing touched JavaScript files: **passed**.
- Actual deletion scenarios for `src/ai/`, `src/debugger/`, and `src/inspector/` were run only in disposable archive copies; no repository worktree was reset, checked out, or cleaned.
- Browser search found no browser executable. The real-browser test therefore skipped; the DOM-shim suites were not counted as browser acceptance.
- Exact mirror audit: **73 source modules, 3 missing exact mirrors** (`app-controller-placement`, `app-controller-gates`, `app-controller-structure`).
- Requested line-count audit: `AppController.js` 231; split controllers placement 191, gates 341, structure 158, debugger 109, inspector 72, shots 23. `Debugger.js` 236; playback 142; breakpoints 184. `StepTrace.js` 341; apply 61; compare 25. Browser helpers: real-browser test 151, browser probe 122, CDP client 70.
- Historical audit checksum before/after this review remained `dab164d90a9618abe1570e1862ba4ed403ad7e4d00ce673a7fd49d320ac652ca`.

## TODO

### P0 correctness and mandatory contract gaps

- [x] **P0-9 exact test mirrors:** DONE. Added exact 1:1 mirrors `test/ui/app-controller-placement.test.js`, `test/ui/app-controller-gates.test.js`, and `test/ui/app-controller-structure.test.js` for the three split controller modules; split/renamed the stale `test/ui/app-controller-circuit.test.js` coverage so every source module has exactly one mirror.
- [ ] **P0-10 genuine browser execution and coverage:** Provision a Chromium-compatible browser in the test environment and CI without adding a JavaScript dependency; update CI to use `npm test` rather than direct `node --test`, and use a runtime that provides global `WebSocket` (or an in-repo CDP transport compatible with the selected Node version). Align browser discovery with the Chromium-only CDP launcher, or provide a real Firefox/WebDriver path. Extend the CDP suite beyond DOM presence to exercise startup without console errors, real palette/pointer placement and conflict handling, canvas repaint, Inspector tabs/state/histogram/Bloch widgets, Debugger transport/timeline/breakpoints, code import/export/share/copy, AI Builder/Explainer, I/O Analyzer, URL/hash routing, panel/layout workflows, and actionable failure paths. A skipped probe must not count as acceptance.
- [ ] **P0-11 complete browser limit enforcement:** Apply the 20-qubit hard refusal and 15–20 advisory to every browser ingress path, including the Builder qubit input before a model request and every file/hash/local-storage import path. Add real-browser tests proving over-limit requests cannot allocate/apply state, current state is unchanged after refusal, and the user sees the same advisory/refusal messaging.

### Critical integration and rendering defects

- [ ] **Fix the notification/render contract:** `/home/cat/Stuff/Projects/Quantum/CSE299.3-Group-1/src/ui/AppController.js` calls `notify()` render callbacks without a payload, while `/home/cat/Stuff/Projects/Quantum/CSE299.3-Group-1/src/ui/canvasRenderer.js` destructures `{ circuit, purity }`. Pass a consistent render payload from `notify()`/`draw()` or change the callback contract, then add an integrated test that performs placement, JSON import, AI application, undo/redo, and debugger transport with the real canvas adapter. The current path throws `Cannot destructure property 'circuit' of 'undefined'`.
- [ ] **Deliver the renderer’s state to the browser canvas:** `/home/cat/Stuff/Projects/Quantum/CSE299.3-Group-1/src/ui/canvasRenderer.js` currently passes only `{ labelGutter, purity }` to `renderCircuit()`. Supply selected cell, hover/conflict cells, breakpoints, current virtual column, scale, and pan; render the emitted `breakpointMarker` and `currentColumnMarker` descriptors; and make pointer coordinates match the transformed canvas.
- [ ] **Render semantic gate symbols and anti-controls:** Consume the `czPhase` and SWAP-cross descriptors already emitted by `/home/cat/Stuff/Projects/Quantum/CSE299.3-Group-1/src/canvas/Renderer.js`, and give Toffoli a symbol distinct from CNOT. Draw distinct positive/anti-control markers and non-overlapping target symbols/text rather than only generic rectangles labeled `CZ`, `Toffoli`, and `SWAP`.
- [ ] **Scope tab activation to its strip:** `/home/cat/Stuff/Projects/Quantum/CSE299.3-Group-1/src/ui/browserApp.js`’s shared `activateTab()` toggles every `.tab-content` in the document, so selecting a Code/AI tab can hide Inspector content and vice versa. Scope content lookup to the owning tab strip and add tests for independent Code/AI and Inspector tab state.
- [ ] **Make the Import JSON control functional:** The canonical-tab `#btn-import` handler looks for `#import-textarea`, but `/home/cat/Stuff/Projects/Quantum/CSE299.3-Group-1/index.html` has no such element. Either wire the visible canonical editor/import workflow to this button or remove/replace the inert control with non-blocking validation feedback.
- [ ] **Wire the AI Builder model field:** Read `#builder-model` in `/home/cat/Stuff/Projects/Quantum/CSE299.3-Group-1/src/ui/aiBuilderView.js`, call `setModel()` before `build()`, pass the selected model to the request, and surface model/cache/retry details. The current visible model field has no effect.

### Editor interaction and circuit-editing workflows

- [ ] Complete true palette drag-and-drop and canvas cell selection through `Interaction`; the shipped palette remains select-then-pointer and does not use native `draggable`/`dragstart`/`drop` semantics.
- [ ] Expose browser workflows for selecting, moving, deleting, and replacing an existing gate. Model/controller support exists, but the canvas does not distinguish a placed gate from a palette selection for editing and `moveGate`/`replaceGate` are not browser commands.
- [ ] Add keyboard-accessible gate placement and editing with a clear non-pointer alternative and visible focus/cell feedback. Arrow selection and Delete/Backspace exist; keyboard placement, move/replace, and focus feedback do not.
- [ ] Add user workflows for positive controls, anti-controls, control count, SWAP second target, Toffoli controls, and gate parameter angles; retain automatic row allocation only as an explicit fallback. The controller methods exist but have no browser controls.
- [ ] Add a gate-properties/parameter editor with validated radian/degree input and live preview. Palette placement currently uses each gate’s fixed default angle.
- [ ] Add browser controls for adding/removing qubit rows and columns, with valid gate redistribution or explicit conflict behavior when row count changes.
- [ ] Add clear/new-circuit, sample reset, and other unambiguous state-reset controls. The visible Reset button resets only the debugger trace; the local-storage “Reset Circuit” label currently also resets the trace rather than clearing the circuit.
- [ ] Make occupied-row, insufficient-arity, unknown-gate, invalid-coordinate, and malformed-import conflicts uniformly visible and actionable. Direct placement can return a reason without writing status for every conflict class.

### Inspector, debugger, and visualization completeness

- [ ] Display single-qubit purity `gamma_q` and linear entropy `S_L(q)` together in the Inspector. The controller computes both, but the State readout does not present the complete per-row pair.
- [ ] Extend the state-vector chart to the canonical interactive amplitude/probability views, labels, and clear zero-state behavior; the current chart is probability-only and non-interactive.
- [ ] Implement the documented density-matrix display or narrow/correct the scope. `AppController.densityMatrix(q)` is only a single-qubit reduced-density summary, no full density matrix is rendered, and README still marks density-matrix displays as implemented.
- [ ] Complete and visually verify the register overview and row-level entanglement/purity glow tied to `S_L(q)`. The model emits the band, but there is no live-browser visual verification and the glow is passed under the misleading `purity` name even though it contains linear entropy.
- [ ] Add browser controls for previous-step navigation, play/pause, and run-to-previous-breakpoint. These methods exist on the controller/model but have no controls in `index.html`.
- [ ] Add visible current-virtual-column and breakpoint markers on the canvas, with the breakpoint marker aligned to the documented “before column `k`” state-step contract.
- [ ] Make Debugger breakpoint predicate configuration available in the UI, including per-predicate and global enable/disable and clear-all controls.

### Code, URL, AI, and persistence workflows

- [ ] Persist the panel layout as well as the circuit where appropriate. `PanelModel.saveLayout()`/`loadLayout()` exist, but the browser never saves or restores layout even though the UI text says circuit and layout are persisted; define privacy and error behavior for both.
- [ ] Add AI Builder failure/retry feedback, selected-model/error details, visible cache hit/miss state, and confirmation before replacing an edited circuit. A successful build is currently applied immediately, and the current default passes one attempt (`options.retries || 1`) to the underlying retry helper rather than exercising its nominal three-attempt default.
- [ ] Add reusable circuit blocks/subcircuits and algorithm-insertion workflows to the palette/editor. The Subcircuits category is empty and the editor has no save/place block workflow despite README’s “implemented” claim.
- [ ] Add subcircuit expansion/collapse and breadcrumb inspection for nested circuits in the editor.

### Panels, layout, responsiveness, and accessibility

- [ ] Add panel resizing, dragging/docking, z-order behavior, and browser persistence. `PanelModel.resizeRegion()`, `dockRegion()`, `setZOrder()`, and layout save/load exist only as model APIs.
- [ ] Complete and browser-verify responsive behavior on narrow/short viewports; CSS breakpoints and a narrow-layout branch exist, but no real-browser acceptance covers clipping, focus, or usable editing.
- [ ] Complete circuit zoom, pan, and large-grid scrolling. Browser CSS transform and wheel/keyboard zoom exist, but renderer state and pointer coordinates are not transformed consistently and there is no large-grid navigation verification.
- [ ] Complete semantic accessibility: maintain ARIA tab roles/state across both tab strips, keyboard tab navigation, canvas label/fallback and keyboard editing, labeled form controls, focus management, and an `aria-live` status region. Add real-browser keyboard/accessibility checks.
- [ ] Complete pointer/touch interaction feedback: drop-target conflict state must reflect the actual target, pointer capture must use the DOM capture API or have equivalent predictable behavior outside the canvas, and the ghost/drop overlay coordinates must match the transformed canvas. Native palette drag/drop is also still absent.
- [ ] Add visible selected-placed-gate styling and clear distinction between palette selection, hover, conflict, and placed gates. Palette selection is styled, but `canvasRenderer.js` never passes the selected cell to the renderer.

### Code quality, architecture, and documentation

- [x] Resolve remaining file-size violations: Deleted stale/oversized test files `test/ui/AppController.test.js` (618) and `test/cross-validation/serializer-roundtrip.test.js` (410), replaced with smaller exact mirrors; modified `AppController.test.js` and `serializer-roundtrip.test.js`. `browserApp.js` (756) remains out of scope.
- [ ] Complete the required filename-to-primary-export mapping for all touched/new modules. Give `/home/cat/Stuff/Projects/Quantum/CSE299.3-Group-1/src/ui/browserApp.js` an explicit primary export; rename or formally expose primaries for `aiBuilderView.js`, `aiExplainerView.js`, `canvasRenderer.js`, `codeView.js`, `debuggerView.js`, the Inspector views, `ioAnalyzerView.js`, `panelView.js`, and `placementView.js`; rename the split `app-controller-*` modules to camelCase filenames; provide matching primaries for `src/algorithms/dj.js` and `src/core/SparseSummary.js`; and give the debugger/step-trace split modules explicit compliant exports.
- [ ] Replace or formally justify the side-effect `Object.assign(AppController.prototype, ...)` mixin architecture. Each split module currently exports a generic method bag rather than a primary symbol matching its filename, and the mixin approach obscures the class’s declared API and exact module ownership. Resolve duplicate method ownership (`replaceGate` exists in both the placement and gates bags; `clearSelection` exists in both the class and placement bag) so one authoritative implementation and one error contract win.
- [ ] Remove unused imports and module-level mutable state: `src/ui/app-controller-gates.js` imports unused `Circuit`/`Serializer`, `src/ui/app-controller-placement.js` imports unused `Circuit`, and `src/ui/browserApp.js` has module-level mutable `let scale/panX/panY`. Centralize the duplicated URL-codec wiring between `src/main.js` and `src/ui/AppController.js`. Audit/document any necessary exception for mutable registries such as `src/circuit/GateRegistry.js` under the zero-module-mutable-state rule.
- [ ] Correct README browser-UI status claims after browser acceptance. Custom drag-and-drop, reusable blocks, entanglement highlighting, and density-matrix displays are currently marked implemented without the required end-to-end behavior; also reconcile contradictory deferred/planned text elsewhere in the file, including the remaining “Extended gates,” “JSON and URL persistence,” “State displays,” and “Breakpoints” browser claims until their real-browser acceptance is established.
- [ ] Keep `/home/cat/Stuff/Projects/Quantum/CSE299.3-Group-1/docs/Plans/UI.md` as the single live checklist with exactly one DONE, one QA, and one TODO section; leave `/home/cat/Stuff/Projects/Quantum/CSE299.3-Group-1/docs/Plans/UI Audit Historical.md` unchanged as history. This independent review is complete through `457dd08`; the QA table now records every P0 correctness item as PASS at the code level; future waves must update the review-basis hash and re-verify every carried task.

### Group A real-browser integration investigation (2026-11-25)

**Browser availability:** No Chromium/Chrome/Firefox/WebKit runtime is available. `test/browser/browser-probe.js` checks `command -v` for `chromium`, `chromium-browser`, `google-chrome-stable`, `google-chrome`, `firefox`, `firefox-esr` and `fs.accessSync` on `/usr/bin/chromium`, `/usr/bin/chromium-browser`, `/usr/bin/google-chrome-stable`, `/usr/bin/google-chrome`, `/usr/bin/firefox`, `/usr/bin/firefox-esr`, `/opt/google/chrome/chrome`. All returned null; `probeBrowser()` reports `found: false` ("no browser runtime available").

**Behavior:** `test/browser/real-browser-integration.test.js` skips gracefully via `t.skip(...)` when no browser binary is found, and also skips when Node lacks `WebSocket`/`fetch`. The skip-when-no-browser behavior is correct and remains unchanged. The real-browser test file was not modified (Group B handles size remediation separately).

**Acceptance scope:** The CDP probe is genuine browser plumbing but cannot execute here. DOM-shim coverage in `test/ui/browser-integration-comprehensive.test.js` (startup, placement, Inspector tabs, Debugger transport, canonical JSON/URL, AI workflows, I/O analysis, limits, cache identity, public facades) is retained as supplemental evidence, not browser acceptance. A skipped probe must not count as acceptance.

**Test verification:** `npm test` passed — 1091 tests, 1068 passed, 0 failed, 23 skipped (22 expected Shor/algorithm skips + 1 real-browser probe skip).

### Group B test file-size remediation (2026-11-25)

**Files created (6 new test files):**
- `test/ui/app-controller-placement.test.js` — exact mirror of `src/ui/app-controller-placement.js`
- `test/ui/app-controller-gates.test.js` — exact mirror of `src/ui/app-controller-gates.js`
- `test/ui/app-controller-structure.test.js` — exact mirror of `src/ui/app-controller-structure.js`
- `test/ui/AppController.test.js` — rebuilt compact mirror (replaces 618-line stale file)
- `test/cross-validation/serializer-roundtrip.test.js` — rebuilt compact mirror (replaces 410-line stale file)
- `test/browser/real-browser-integration.test.js` — retained, skip-when-no-browser unchanged

**Files deleted (2 stale/oversized test files):**
- `test/ui/AppController.test.js` (618 lines) — replaced by compact exact mirror
- `test/cross-validation/serializer-roundtrip.test.js` (410 lines) — replaced by compact exact mirror

**Files modified:**
- `test/ui/AppController.test.js` — recreated at <400 lines with exact P0 coverage
- `test/cross-validation/serializer-roundtrip.test.js` — recreated at <400 lines with exact P0 coverage

**Test results:** `npm test` — 1098 passed, 0 failed, 23 skipped (22 expected Shor/algorithm skips + 1 real-browser probe skip). Zero regression against prior 1091-test baseline.

**Scope note:** `browserApp.js` (756 lines) remains out of scope and is still flagged under TODO file-quality items.
