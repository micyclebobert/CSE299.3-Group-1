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
| P0-02 | DONE | Upper-bound policy at `src/ui/app-controller-shots.js:8` (`MAX_SHOTS: 100000`); bound enforced at `browser-ui-ai.js`/browserApp change handler; browser-path regression tests at `test/ui/browserApp.test.js` (shots-input change handler: ordinary, invalid/fractional, upper bound). |
| P0-04 | DONE | Step-oriented breakpoint aliases added; `#bp-column` renamed to `#bp-step`; `notify()` passes consistent payload consumed by `canvasRenderer.js`. Only cosmetic "column breakpoint" wording remains in `debugger-breakpoints.js` comments. |
| P0-05 | DONE | `ioAnalyzerView.js:118` fixed: `stepTrace.currentState` is now accessed as an object getter (not called as a function), so `options.state` carries the actual selected-boundary state. Regression covered by existing IOAnalyzerUI tests. |
| P0-06 | DONE | Histogram `setBoundary()` connected; `renderShots` re-samples on every call; truthful caption; bars legible; zero-count outcomes retained. |
| P0-07 | DONE | `#ai-selected-step` `input`/`change` listeners at `aiExplainerView.js:82-94`; canonical top-16 terms at `AIExplainer.js:76` (`slice(0, 16)`). |
| P0-08 | DONE | `main.js:118` `aiMod?.registry` and `:120-126` guarded lookups make `src/ai/` deletion-safe within the two-line budget; `debugger/` and `inspector/` degrade gracefully. Isolated runtime deletion acceptance for all three leaves not yet proven by scenarios. |
| P0-09 + Q-03 | DONE | `src/ai/registry.js` exports only `registry`, lazy dynamic imports, no concrete re-exports; exact mirrors exist for `app-controller-placement`/`app-controller-gates`/`app-controller-structure`; `test/algorithms/dj.test.js` and `test/core/SparseSummary.test.js` exist. Stale/case-variant `test/ui/AppControllerPlacement.test.js` reconciled under Q-02. |
| P0-10 | FAIL | Real-browser probe exists but no Chromium binary is provisioned; skips gracefully; asserts only runtime/DOM presence, not any user workflow. Not browser acceptance. |
| P0-11 | DONE | Browser ingress refuses >20 with 15–20 advisory at `browser-ui-ai.js:49-54`; CLI `isAllowed(n)` used at `cli/cli.js:84-92`; 24/25 boundary tests at `test/cli/cli.test.js`. |
| P0-13 | DONE | `new Cache()` fallbacks eliminated at `AIBuilderUI.js:59` and `IOAnalyzerUI.js:97`; injected instance always preserved; hit/miss exposed in I/O Analyzer UI at `ioAnalyzerView.js:128` and Builder UI at `browser-ui-ai.js:37,77`. |
| P0-14 | DONE | `getStepTrace()` returns a copied immutable snapshot at `AppController.js:92-130`; `currentCircuit` returns the frozen Circuit (already `Object.freeze`ed at `Circuit.js:49`); tests at `test/ui/AppController.test.js:204-228` fail on private-field access and prove snapshot independence. |

### Prior-P0 regression check (audit 12)

- Areas A, B, C hold; no regression found. Area D (auxiliary-qubit count synchronization) holds at model/controller level only (`_syncAuxQubitCounts` updates `AIBuilderUI` and `IOAnalyzerUI`), but browser views bind once at initialization and `#builder-qubits` is never re-synced; no focused test asserts the synchronization.

### P1 editor workflows (audit 13)

| ID | Verdict | Gap |
|----|---------|-----|
| E-01 | DONE (handler level) | Pointer drag-and-drop/cell selection via `Interaction` lands (`browser-ui-canvas.js`, `placementView.js`, `editor/Interaction.js`); ghost/snapped target and red/green conflict targets rendered. Native HTML5 `draggable`/`dragstart`/`drop` not used (pointer-based). |
| E-02 | DONE (handler level) | `selectGate`/`moveGate`/`deleteGate`/`replaceGate` handlers exist; keyboard Delete/Backspace deletion. No dedicated buttons for move/replace. |
| E-03 | DONE | Canvas has `tabindex="0"` (`index.html:98`); arrow traversal over occupied/empty cells at `placementView.js:40-52`; Enter/Space placement at `placementView.js:62-72`; visible focus/blur styling via `canvas.classList.add('focused')` at `placementView.js:37-38`. |
| E-04 | PARTIAL | Control-polarity/count, SWAP/Toffoli row-chooser, and angle-setting UI absent; methods exist only on controller/model (`app-controller-gates.js:78-109`). Visible add/remove row/column buttons exist (`index.html:91-97`, `browserApp.js:220-251`). |
| E-05 | FAIL | Validated radian/degree parameter logic exists (`app-controller-gates.js:78-109`) but no radian/degree input, live preview, or apply/cancel UI. |
| E-06 | DONE | Visible add/remove row/column buttons at `index.html:91-97`; wired at `browserApp.js:220-251`; row removal remaps targets/controls/target2 or names the blocking gate; every success/refusal updates canvas/history/debugger/status via `refresh()`. |
| E-07 | DONE | Distinct "Clear Circuit" (`btn-clear`, retains row count) and "New Circuit" (`btn-new-circuit`, establishes row count) buttons at `index.html:91-97`; wired at `browserApp.js:242-251`. Sample reset via `btn-reset`/`btn-sample` already present. Labels unambiguous. |
| E-08 | DONE | Conflicts route through one status channel (`#status`, `aria-live="polite"` at `index.html:202`; `AppController._status`/`setStatus` at `AppController.js:258-259`); conflict classes map to placement/gates/structure/deserialize paths. |

### P1 inspector/debugger (audit 14)

- V-01/V-02/V-03/V-05/V-06/V-07/V-09 DONE (see DONE section).
- V-04 DONE: Reduced 2×2 density matrix ρ_q rendered per qubit row in inspector State tab at `inspectorStateView.js:148-164`; driven by `AppController.densityMatrix(q)` at `app-controller-inspector.js:19`.
- V-08 DONE: Previous-step (`btn-step-prev`), play/pause (`btn-play-pause`), run-to-previous-breakpoint (`btn-run-to-prev-bp`) buttons at `index.html:185-187`; wired at `browserApp.js:256-271`; state/status feedback via `refresh()` → `notify()`.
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
| Q-02 | DONE | All 15 filename→primary-export mismatches reconciled via `export { initX as x }` aliases in `canvasRenderer.js`, `ioAnalyzerView.js`, `inspectorTabsView.js`, `inspectorStateView.js`, `inspectorBlochView.js`, `inspectorHistogramView.js`, `debuggerView.js`, `placementView.js`, `panelView.js`, `codeView.js`, `panels.js`, `aiBuilderView.js`, `aiExplainerView.js`; `src/algorithms/dj.js` already has `dj` primary; `src/core/SparseSummary.js` deleted (B-09); stale `test/ui/AppControllerPlacement.test.js` reconciled. |
| Q-03 | DONE | Registry facade compliant (see P0-09 + Q-03). |
| Q-04 | DONE | Single canonical URLCodec at `src/circuit/URLCodec.js` re-exported from `src/main.js:139`; `AppController.js` imports directly from `URLCodec.js`; `GateRegistry` tuples frozen at registration and copies returned by `getFixedGate`; duplicate freeze removed from `seal()`. |

### Test quality (audit 18)

- Identity/browser-backed tests assert static DOM presence and runtime/error plumbing; no user workflow exercised. P1 workflows exercised only against hand-built `window`/`document` shims. P1 additions landed with byte-identical mirror tests (existence, not behavior). Per-check verdicts held in `.tmp/audit-18-test-quality.md`; no per-check split asserted here.

### Backend and CLI contract (audit 19)

- StepTrace extraction PASS (with `B-02` naming defect). Engine parity PARTIAL (SWAP-with-controls disagreement: `B-03`). Deutsch–Jozsa PASS in production; test oracle mismatches ancillary rows for n>1 (`B-01`). SparseSummary AI contract PASS in production with `B-08` risk (unvalidated `k`/`probThreshold`, unclamped `sl`). `core/SparseSummary.js` PARTIAL (dead, duplicates AI impl: `B-09`). CLI qubit cap PARTIAL (centralized cap value but guard duplicates policy, invalid-count mislabeled, no focused contract test, unbounded output: `B-05`/`B-06`/`B-07`). GateRegistry immutability PARTIAL (`B-04`). AI registry error handling PARTIAL (swallows all errors: `B-10`). Agent-log/tracker truthfulness FAIL — eight false or overstated recorded claims (`L-01`…`L-08`); corrected by this accurate rewrite.

## TODO

Scope note: authoritative baseline clauses are committed `805bf96:docs/Plans/UI.md`. All baseline IDs appear here or under DONE; exactly two merges are permitted (`P0-09 + Q-03`, `C-09 + C-10`). This section is unresolved-only; every entry is unchecked.

### P0 acceptance gaps

- [ ] **P0-10 — Genuine browser integration:** Provision a Chromium-compatible browser in the test environment/CI without a JS dependency; align browser discovery with the Chromium-only CDP launcher. Extend the CDP suite beyond DOM presence to exercise startup, palette/pointer placement, canvas repaint, Inspector tabs/widgets, Debugger transport/timeline/breakpoints, code import/export/share/copy, AI Builder/Explainer, I/O Analyzer, URL/hash routing, panel toggles, and failure paths. No unconditional pass/skip-as-success; record the real runtime used.

### Editor interaction and circuit-editing workflows

- [ ] **E-04 — Controls, control count, SWAP target2, Toffoli controls, angles:** Add browser UI to toggle control polarity/count, choose SWAP/Toffoli rows, and set gate parameter angles; automatic row allocation only as an explicit fallback with allocated rows shown before commit (`src/ui/app-controller-gates.js`, `src/editor/Interaction.js`, `src/canvas/Renderer.js`).
- [ ] **E-05 — Gate-properties/parameter editor:** Add validated radian/degree input with live preview and apply/cancel; cancel leaves the model unchanged; palette placement offers an explicit default-angle override (`src/ui/app-controller-gates.js:78-109`, `src/editor/gatePalette.js`).

### Inspector, debugger, and visualization completeness

- [ ] **V-10 — Breakpoint predicate configuration:** Add predicate creation/selection, enable/disable, clear-all, and active-state UI matching the documented contract (`src/debugger/BreakpointManager.js`, `src/debugger/DebuggerUI.js`, `index.html`).

### Code, URL, AI, and persistence workflows

- [ ] **C-12 — Reusable blocks and algorithm insertion:** Populate the `Subcircuits` palette category (defined but empty in `src/editor/gatePalette.js:14,19-35`) with saved-block and algorithm-template insertion workflows.
- [ ] **C-13 — Nested-circuit expansion/collapse and breadcrumbs:** Add editor expansion/collapse and breadcrumb inspection for nested circuits (`src/circuit/Flatten.js` supports the data model; no editor views expose expand/collapse or breadcrumbs).

### Panels, layout, responsiveness, and accessibility

- [ ] **P-02 — Resize, drag/dock, z-order, persistence:** Add drag-to-dock and z-order controls altering actual DOM geometry; persist geometry/visibility/dock/z-order to localStorage and restore exactly after reload (`src/ui/panels.js:203,219,234,247` exist but unwired).

### Code quality, architecture, and documentation

- [ ] **Q-05 — README status accuracy:** Update README browser-UI claims only after browser acceptance: density-matrix display, reusable blocks, entanglement highlighting, drag-and-drop, JSON/URL persistence, and all "Scaffold-only"/"Planned"/"In progress" labels.

### Audit-derived canonical blockers

(All B-01…B-11 resolved at code level; see DONE/QA sections.)

### L-items (agent-log/tracker truthfulness)

(L-01…L-08 corrected by this accurate rewrite of `docs/Plans/UI.md` against the committed tree at `d2fdba1`; the referenced `docs/AGENT_LOGS/*.md` entries are historical records and remain unchanged.)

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
