# SimQC — Study Guide for a New Agent

Purpose: bring a new agent (or a new engineer) from "I see a repo" to "I can read any line of SimQC and explain how it fits the whole" without asking for hand-holding. The guide is module-split, ordered for learning, and self-contained so it can be pasted into another agent's context window.

> Pre-work for the reader: read `SOURCE_OF_TRUTH.md`, `CONVENTIONS.md`, and `FOLDER_STRUCTURE.md` first. This guide assumes those three canonical documents; it never contradicts them. If anything here conflicts, the three canonical files win.

---

## 0. How to use this guide

Work through the **Study Path** (section 6) in order. Each module entry gives:

- **What it is** — one-sentence mission.
- **Files** — the exact source files to open.
- **Read this first** — the 2–4 most important lines/functions.
- **How it connects** — which modules import it and which it imports.
- **Line-level lens** — what to look at when reading a specific file (function names, invariants, gotchas).
- **Verify** — the targeted `npm test` command and what a pass looks like.

Do not read every file end-to-end on the first pass. Read the entry points and public APIs first, then dive into hot paths only when the module's role requires it.

---

## 1. Repo surface (5 minutes)

Run these to orient yourself before opening any source file:

```bash
# Top-level layout
ls
# Source tree (no spaces allowed anywhere in the tree)
ls -R src | head -100
# Test tree mirrors src 1:1
ls test
# Entry points
cat package.json          # "type": "module", test script = node scripts/run-tests.js
cat cli/cli.js            # headless stdin -> stdout runner (if present)
cat src/_main.js           # application bootstrap & sole importer of gates/ + leaves
```

Key facts that shape every reading decision:

- **Zero external dependencies.** No `npm install`, no `node_modules`, no bundlers, no Qiskit/Cirq/PennyLane in JS. Pure ESM with explicit `.js` extensions.
- **Named exports only.** Default exports are forbidden. Filename matches primary export (`PascalCase.js` = class, `camelCase.js` = bare-function kernel). No barrel/`index.js` files.
- **Max 400 lines per file.** No license headers. No Closure JSDoc. `const` by default; `let` only for loop counters/accumulators; `var` forbidden; zero module-level mutable state.
- **Dual runtime.** Every non-UI module must run unmodified in bare Node.js (`npm test`) and in a modern browser.
- **Terminology:** qubit **row** (never "wire"), rows indexed `q in {0..n-1}` top-to-bottom; **column** for discrete schedule steps; no continuous time `t`.
- **Core thinks in indices; UI thinks in labels.** No ket-string formatting or bit math in `core/`, `circuit/`, `sim/`, `measurement/`.

---

## 2. Module map

SimQC is divided into 12 modules plus the bootstrap. The dependency direction is strict and acyclic:

```
_main.js  (sole importer of gates/ and discardable leaves)
   |
   +--> gates/              (imported ONLY by _main.js; injected into circuit/)
   +--> debugger/           (leaf; imported ONLY by _main.js)
   +--> inspector/          (leaf; imported ONLY by _main.js)
   +--> ai/                 (leaf; imported ONLY by _main.js; built last)
   +--> examples/           (leaf; exampleCatalog.js feeds the Examples view)
   |
   +--> circuit/  <-- gates injected here via GateRegistry
   |      +--> sim/ + measurement/  (read StepTrace, circuit data)
   |      +--> core/
   |
   +--> canvas/ + editor/ + ui/ + state/   (DOM; browser only)
   |
   +--> algorithms/         (canonical builders; uses circuit + sim)
   |
   +--> cli/ scripts/       (headless pipe)
   |
   +--> test/               (1:1 mirrored *.test.js)
```

### Module table

| Module | Folder | Runtime | Mission | May import | Imported by |
|--------|--------|---------|---------|------------|-------------|
| M0 | CLI contract | bare Node | `stdin` canonical v1 JSON → `stdout` state vector; `stderr` only for diagnostics | — | `_main.js` (browser entry) |
| M1 | `src/core/` | Node + browser | Pure math primitives + split-buffer state vector | internal `core/` only | `circuit/`, `sim/`, `measurement/` |
| M2 | `src/circuit/` | Node + browser | Passive immutable data model + serialization + flattening | `core/` + internal `circuit/` | `sim/`, `measurement/`, `_main.js` |
| M3 | `src/sim/` | Node + browser | Hot-path kernels, column evaluator, tiered StepTrace, limits | `core/`, `circuit/` | `_main.js`, leaves |
| M4 | `src/measurement/` | Node + browser | Non-unitary collapse + shot sampling | `core/`, `circuit/` | `sim/`, leaves |
| M5 | `src/gates/` | Node + browser | Gate catalog (flat tuples + rotation builders) | `core/`, `circuit/` | `_main.js` ONLY |
| M6 | `src/algorithms/` | Node + browser | Canonical algorithm builders (DJ, Grover, QFT, Shor) | `core/`, `circuit/` | `_main.js` |
| M7 | `src/state/` | Node + browser | Undo/redo history over immutable `Circuit` refs | internal | `_main.js`, UI |
| M8 | `src/canvas/`, `src/editor/`, `src/ui/` | browser | VS Code-style IDE shell: activity bar and side bar, editor tabs, qubit-row canvas, Details, bottom panel, commands, analyses, learning layer, theme | `editor/`, `canvas/` are DOM-free; `ui/` is the DOM layer | `_main.js` (`browserDeps`/`createShell`), `index.html` via `ui/shell/browserApp.js` |
| M9 | `src/debugger/` | browser | Stepwise playback, breakpoints, timeline (leaf) | `core/`, `circuit/`, `sim/` | `_main.js` ONLY |
| M10 | `src/inspector/` | browser | Amplitudes, histogram, purity row-glow, Bloch spheres (leaf) | `core/`, `circuit/`, `sim/` | `_main.js` ONLY |
| M11 | `src/ai/` | browser | Explainer, I/O analyzer, builder, SHA-256 cache (leaf, built last) | `core/`, `circuit/`, `sim/` | `_main.js` ONLY |

**Load-bearing invariant:** `StepTrace` is produced by `sim/` and owned by no feature. Zero import edges exist between `debugger/`, `inspector/`, and `ai/`. `rm -rf` on any leaf folder leaves the core and all other leaves operational (at most a 2-line diff in `_main.js`).

---

## 3. Module-by-module reading guide

### M0 — CLI pipe contract (`cli/cli.js`, `src/_main.js`)

**What it is:** The headless runner that proves the engine is DOM-free. Reads canonical v1 JSON from `stdin`, writes deterministic JSON state-vector output to `stdout`; all diagnostics go to `stderr`.

**Read this first:** the `stdin` → `stdout` wiring and the JSON schema it expects (`format`, `version`, `bitOrder`, `numQubits`, `columns`).

**Line-level lens:** confirm stdout never carries warnings; confirm the runner instantiates `StateVector`, runs `Evaluator.evaluate` (or `StepTrace`), and serializes `re[]`/`im[]` to JSON.

**Verify:** `npm test` (full suite) — the CLI is exercised through `test/cross-validation/` and `test/differential.test.js`.

---

### M1 — `src/core/` — pure math & state memory (L1)

Files: `Complex.js`, `Matrix.js`, `StateVector.js`. (The per-qubit marginal summarizer `SparseSummary.js` is not in `core/`; it lives in the `ai/` leaf. See M11.)

**What it is:** The mathematical foundation. Knows nothing about circuits, gates, columns, or UI. This is where you learn the *data representation* of quantum state.

**Read this first:**
1. `src/core/StateVector.js` — the split-buffer layout (`#re`, `#im` private `Float64Array`s), `re[0] = 1.0` init invariant, `getRe`/`getIm`/`probability`/`probabilities`/`normSquared`/`clone`/`getRawRe`/`getRawIm`.
2. `src/core/Complex.js` — complex add/mul/conjugate/modulus; used only at gate-definition time and in the `O(4^n)` differential reference, never in hot loops.
3. `src/core/Matrix.js` — general `N×N` ops + Kronecker `tensorProduct`; used only at definition time and in differential tests (`n ≤ 6`), never in execution.

**How it connects:** Imported by `circuit/` (via `Gate`/`GateColumn` flat tuples), `sim/` (kernels read `re`/`im` directly), `measurement/` (collapse reads `re`/`im`), and leaves (read-only state access).

**Line-level lens:** In `StateVector.js`, note `set(i, re, im)` rejects non-numbers; `clone()` uses `getRawRe().set(...)` (zero-allocation TypedArray copy); there is **no** `get()` returning a `Complex` object — that is forbidden in hot paths.

**Verify:** `npm run test:core`

---

### M2 — `src/circuit/` — passive data model (L2)

Files: `GateColumn.js` (contains `Gate` and `GateColumn`), `Circuit.js`, `_GateRegistry.js`, `Flatten.js`, `Serializer.js`, `URLCodec.js`, `Ascii.js`, plus the pure edit helpers `_circuitEdits.js` and `_circuitGroup.js` (subcircuit grouping).

**What it is:** Pure data and structural transforms. Never executes a gate. Never imports `gates/`. The boundary is enforced by `GateRegistry` injection from `_main.js`.

**Read this first:**
1. `src/circuit/Circuit.js` — immutable grid of columns (`column 0` applied first; composite `U = U_k … U_1 U_0`), `numQubits`, `withRows`, `withColumnAt`, `tidy`, `isEqualTo`.
2. `src/circuit/GateColumn.js` — the `Gate` and `GateColumn` classes; a column of `Gate` objects with disjointness rules within a column.
3. `src/circuit/GateColumn.js` (the `Gate` class) — passive frozen record `{ id, flatTuple, rowSpan }`; no drawer, no click handler, no `renderType`.
4. `src/circuit/_GateRegistry.js` — `registerFixedGate(name, flatTuple)`, `registerParameterizedGate(name, fn)`, `seal()`; frozen after seal; looked up by `getGate`/`getFixedGate`/`getParameterizedGate`.
5. `src/circuit/Serializer.js` — `toJson(circuit)` / `fromJson(text)` for canonical v1 JSON (`format`, `version`, `bitOrder: "little-endian"`, `numQubits`, `columns`).
6. `src/circuit/Flatten.js` — `flattenCircuit(circuit) → Instruction[]` (canonical 1D, deterministic key order) and `scheduleColumns(instructions) → ExecutionColumn[]` (2D projection for execution).

**How it connects:** `sim/` and `measurement/` consume `Circuit`/`Instruction[]`/`ExecutionColumn[]`. `_main.js` registers gate tuples into `GateRegistry`, breaking the `circuit/` → `gates/` cycle.

**Line-level lens:** In `Serializer.js`, note strict validation throws on any deviation from the schema; gates are registered string IDs, never inline matrices; angles use `"thetaRad"` in radians. In `Flatten.js`, note the exact `Instruction` key order (`gateId`, `target`, `controls`, `thetaRad`, `column`, `virtualColumn`, `subcircuit`) — this order matters for AI prompt grounding and `SHA-256` cache keys.

**Verify:** `npm run test:circuit`

---

### M3 — `src/sim/` — execution engine (L3)

Files: `_kernel.js`, `_Evaluator.js`, `StepTrace.js`, `_stepTraceApply.js`, `_stepTraceCompare.js`, `_limits.js`, `analytic.js`.

**What it is:** The hot-path simulation. Matrix-free pairwise updates over split `Float64Array` buffers (`re[]`, `im[]`). This is the performance-critical heart.

**Read this first:**
1. `src/sim/_kernel.js` — bare module functions (never static methods). `apply1QubitOp` (unrolled 2×2 scalar complex update over flat 8-tuple `g = [g00re,g00im,g01re,g01im,g10re,g10im,g11re,g11im]`), stride-`2^t` block iteration (`halfBlock = 1 << target`, `fullBlock = 2 << target`), `applyCnot`/`applyCz` index swaps, bit-identical pass-through for non-matching controls (`Object.is(before, after) === true`), disjointness assertions.
2. `src/sim/_Evaluator.js` — `evaluate(schedule, numQubits) → StateVector`; single-buffer execution, zero intermediate allocations, resolves gate IDs via `GateRegistry.getGate`.
3. `src/sim/StepTrace.js` — tiered trace: Dense Mode (`n ≤ 12`, snapshots at column boundaries, O(1) scrubbing) vs Ephemeral Replay Mode (`n > 12`, single mutable buffer pair, fast-forward on `seek`). API: `reset()`, `next()`, `seek(targetCol)`, `findStepWhere(predicate)`, `verify(analyticExpectation)`, read-only `currentState`.
4. `src/sim/_limits.js` — `MAX_DENSE_QUBITS = 12`, `MAX_EPHEMERAL_QUBITS = 20`, `HARD_CLI_CAP = 24`; `evaluate(n)` returns `{ mode, advisory, numQubits }` and throws above the hard cap.
5. `src/sim/analytic.js` — curated closed-form expectations for `StepTrace.verify`.

**How it connects:** Imported by `_main.js`, `debugger/`, `inspector/`, `ai/` (all read-only via `StepTrace`). Imports `core/` and `circuit/` only.

**Line-level lens:** In `_kernel.js`, study the unrolled update (lines ~39-42) — this is the canonical pattern repeated across all single-qubit gates; note `i1 = i0 | halfBlock` pairs every disjoint index exactly once. In `StepTrace.js`, note `seek()` clamps to schedule bounds and Dense Mode uses `Float64Array.set()` for O(1) restore.

**Verify:** `npm run test:sim`

---

### M4 — `src/measurement/` — non-unitary collapse

File: `src/measurement/_measurement.js`.

**What it is:** Measurement is a module, **never** a gate. Lives outside `gates/` because it is non-unitary.

**Read this first:** single-shot collapse (sample index `i` with Born probability `P(i) = re[i]^2 + im[i]^2`, then mutate in place `re[i]=1, im[i]=0`, zero others) and repeated-shot histogram sampling (call `state.clone()` once, draw `S` independent samples from the pre-collapse distribution).

**Line-level lens:** Confirm collapse mutates in place and does not create new `Complex` objects.

**Verify:** `npm run test:measurement`

---

### M5 — `src/gates/` — gate catalog (leaf, imported by `_main.js` only)

Files: `src/gates/_basis.js`, `src/gates/_param.js`.

**What it is:** Defines standard gates as flat 8-tuples and parameterized rotation builders `thetaRad → flatTuple` (radians). Unitarity `||G†G − I||_F < 1e-12` validated at definition time.

**Read this first:** `_basis.js` exports `I, X, Y, Z, H, S, T` as flat tuples; `_param.js` exports `Rx, Ry, Rz, Cu1` as pure functions of `thetaRad`.

**How it connects:** `_main.js` imports these and calls `registerFixedGate` / `registerParameterizedGate` into `circuit/GateRegistry.js`. Multi-qubit gates (CNOT, CZ, SWAP, Toffoli) are catalogued in the palette but dispatched by `gateId` in `_Evaluator.js`/`StepTrace.js` via dedicated kernels — they are **not** registered as flat tuples.

**Line-level lens:** Confirm every flat tuple has exactly 8 numbers; confirm `R_x(π) ≡ -iX` up to global phase is tested as an identity, never hardcoded as a shortcut.

**Verify:** `npm run test:gates`

---

### M6 — `src/algorithms/` — canonical algorithm builders

Files: `_dj.js`, `grover.js`, `qft.js`, `shor.js`.

**What it is:** Verified circuit generators and runners for Deutsch–Jozsa, Grover, QFT, Shor. Built on `circuit/` + `sim/`.

**Read this first:** each file's builder function that returns a `Circuit`, and its runner that calls `Evaluator.evaluate` and checks against the theoretical distribution.

**Line-level lens:** For Shor, note tests are skipped by default (23 tests) and require `WITH_SHOR=1 npm test` (~4–5 min); only run if `src/algorithms` changed or explicitly requested.

**Verify:** `npm run test:algorithms` (skip Shor unless needed)

---

### M7 — `src/state/` — undo/redo history

File: `src/state/History.js`.

**What it is:** Linear undo/redo stack storing immutable `Circuit` object references, compared via `isEqualTo()` — never serialized JSON strings.

**Read this first:** `push`, `undo`, `redo`, `canUndo`, `canRedo`.

**Verify:** `npm run test:state`

---

### M8 — `src/canvas/`, `src/editor/`, `src/ui/` — IDE shell (browser)

Files:
- `editor/` (DOM-free): `_Layout.js`, `Interaction.js`, `gateCatalog.js`, `gridGeometry.js`, `hitTest.js`, `Selection.js`, `_freeRows.js`, `_controlEdit.js`, `rewireGate.js`, `_clipboard.js`, `subcircuitLibrary.js`.
- `canvas/` (DOM-free painting items): `Renderer.js`, `geom.js`, `ribbonItems.js`, `rulerItems.js`, `playheadItems.js`, `selectionItems.js`, `cursorItems.js`, `readoutItems.js`, `gateFamily.js`, `_gateSymbols.js`, `basisBitFlags.js`.
- `ui/` (the only DOM layer): `shell/`, `controller/`, `commands/`, `canvas/`, `details/`, `panel/`, `sidebar/`, `analysis/`, `learn/`, `style/`.
- Leaf: `examples/exampleCatalog.js` (feeds the Examples view; see the leaf note in section 5).

**What it is:** The VS Code-style dark-mode dockable workspace, as the user sees it:

- **Activity bar and side bar (left):** *Gates* (palette, drag or click to place), *Library* (saved subcircuits), *Run & Debug* (breakpoint list, `ui/sidebar/BreakpointsView.js`) and *Examples* (when the `examples/` leaf is present).
- **Editor (centre):** document tabs (the circuit, a subcircuit opened from its parent with a breadcrumb back, and the **Welcome** tab) above the qubit-row canvas. The column ruler doubles as the breakpoint strip (click a column number to seek, click the strip above it to toggle a breakpoint). A playhead marks the debugger step and a floating debug bar (`ui/canvas/DebugBar.js`) holds step, back, play/pause and restart. Each row ends with readouts: a P(1) bar, a mini Bloch disc and an entanglement badge.
- **Details (right):** cards for the current selection: gate, column, row, basis state, or a circuit summary when nothing is selected.
- **Bottom panel:** six tabs in order: **State**, **Bloch Spheres**, **Shots**, **Output**, **Code** (canonical JSON, share URL, export) and **Insights** (the analyses).
- **Status bar** (qubits, columns, step, zoom, theme, AI availability), the **command palette** (`Ctrl+Shift+P`) and the **shortcut sheet** (`?`, generated from the live command registry).

Pure where possible (`editor/Layout.js` is Node-testable without DOM). Every action is a command in `ui/commands/CommandRegistry.js`, so buttons, keys, context menus and the palette all dispatch the same commands.

**Read this first:** `editor/Layout.js` (pure coordinate math), `editor/Interaction.js` (drag-and-drop state machine, `PHASE_IDLE/PICKED/DRAGGING`, `snapCell`), `ui/shell/browserApp.js` (the one place the views are wired together), `ui/controller/AppController.js` (composed from `AppController*` mixins), `ui/style/theme.js` (dark palette), `ui/shell/panels.js` (panel model/regions).

**What each `ui/` folder holds:**
- `shell/`: layout and dock persistence (`layout.js`, `_layoutStore.js`), editor tabs (`DocumentTabs.js`, `documentTabsModel.js`), `ActivityBar.js`, `StatusBar.js`, `ContextMenu.js`, `Toast.js`, the theme toggle, and storage (`safeStorage.js`, `_storageKeys.js`, `circuitStore.js`, `_breakpointStore.js`). Storage uses `localStorage` and degrades if it is unavailable.
- `commands/`: `CommandRegistry.js`, `CommandPalette.js`, `_keybindings.js`, and the `register*Commands.js` groups (App, Edit, Help, Learn, Walkthrough).
- `controller/`: `AppController.js` plus mixins for breakpoints, debugger, details, gates, inspector, placement, ribbon, selection, shots, structure, trace and transport.
- `canvas/`: DOM painters and views for the grid (`BrowserUICanvas.js`, `canvasRenderer.js`, `_readoutPainter.js`, `_playheadPainter.js`, `GateHoverCard.js`).
- `details/`: the Details panel (`DetailsPanel.js`), pure card models (`_gateCard.js`, `_columnCard.js`, `_rowCard.js`, `_basisCard.js`, `_summaryCard.js`) and their renderers.
- `panel/`: bottom-panel views (`_inspectorTabsView.js`, `_inspectorStateView.js`, `blochGridView.js`, `_inspectorHistogramView.js`, `codeEditorView.js`, `OutputLog.js`, `InsightsPanel.js`, `AIStatus.js`).
- `sidebar/`: side-bar views (`SidebarViews.js` registry, `LibraryView.js`, `ExamplesView.js`, `BreakpointsView.js`).
- `analysis/`: the Insights models, all pure. `Scope.js`, `Condition.js`, `Result.js`, `AnalysisRegistry.js` and `analyses/` (Explain, Explain with AI, Influence, Find step where…, Verify, Generate circuit). The `Condition` model is shared with conditional breakpoints (`panel/ConditionBuilder.js`). Dependencies arrive through an injected `ctx`.
- `learn/`: the Welcome tab (`WelcomeView.js`), the walkthroughs (`Walkthrough.js` step engine, `walkthroughDefs.js`, `WalkthroughView.js` coach mark), the glossary (`glossary.js`, `GlossaryTip.js`), and the shortcut sheet (`ShortcutSheet.js`).
- `style/`: `tokens.css` (design tokens), `shell.css`, `controls.css`, `insights.css`, `learn.css`, `theme.js`.

**Line-level lens:** Terminology: `row`/`rowSpan`/`withRows` (never "wire"); big-endian ket labels `|q_{n-1}…q_0⟩` only in UI; no bit math or normalization in UI.

**Verify:** `npm run test:canvas`, `npm run test:editor`, `npm run test:ui` (browser-dependent; may be skipped in headless CI)

---

### M9 — `src/debugger/` — stepwise playback (discardable leaf)

Files: `Debugger.js`, `DebuggerUI.js`, `BreakpointManager.js`, `_DebuggerPlayback.js`, `_DebuggerBreakpoints.js`, `Timeline.js`.

**What it is:** Step state, playback and breakpoint logic over `StepTrace`: column breakpoints plus conditional (predicate) breakpoints via `findStepWhere`. The visible controls are in `ui/`: the floating `DebugBar` (`ui/canvas/DebugBar.js`), the column ruler and the *Run & Debug* view (`ui/sidebar/BreakpointsView.js`). Those views call into this leaf; without it the debugger controls do not appear.

**Read this first:** `BreakpointManager.js` (`addColumnBreakpoint`, `addPredicateBreakpoint`, `checkBreakpoints`, `findNextBreakpoint`).

**How it connects:** Imported by `_main.js` via dynamic `import()` with try/catch so a deleted folder degrades gracefully. Reads `StepTrace` only — never mutates it.

**Verify:** `npm run test:debugger`

---

### M10 — `src/inspector/` — readouts (discardable leaf)

Files: `Inspector.js`, `InspectorUI.js`, `Bloch.js`, `Histogram.js`, `Purity.js`, `StepReadouts.js` (per-step row readouts).

**What it is:** The readout math behind the bottom panel's State, Shots and Bloch Spheres tabs and the row-end readouts: amplitude/probability values, shot histogram, single-qubit purity `γ_q = Tr(ρ_q²)` for the row entanglement badge and tint, and a per-qubit Bloch vector. Reads `StepTrace` only. Without it, the state-dependent cards and row readouts are hidden.

**Read this first:** `Purity.js` (accumulates `ρ_00`, `ρ_11`, `ρ_01` over stride-`2^q` pairs; `γ_q ∈ [0.5, 1.0]`, `S_L = 1 − γ_q`, Bloch vector `r_q = (2·Re[ρ_01], −2·Im[ρ_01], ρ_00 − ρ_11)`).

**Line-level lens:** Never uses the forbidden 2-qubit concurrence formula; computed in `inspector/` using pre-allocated `Float64Array` buffers, never inside `Evaluator`/`StepTrace`.

**Verify:** `npm run test:inspector`

---

### M11 — `src/ai/` — explainers & builder (discardable leaf, built last)

Files: `AIExplainer.js`, `AIBuilder.js`, `AIBuilderUI.js`, `IOAnalyzer.js`, `IOAnalyzerUI.js`, `Cache.js`, `SparseSummary.js`, `ProviderStatus.js`, `_providerClient.js` (AI client: local Ollama or an OpenAI-compatible provider), `registry.js`.

**What it is:** Circuit explainer (the *Explain with AI* analysis in the Insights tab), causal I/O analyzer, natural-language→JSON builder, SHA-256 content-addressed cache. The AI features need a local Ollama server (`http://localhost:11434`); when it is unreachable they are shown as unavailable and the deterministic analyses in `ui/analysis/` still work. Built strictly after `Serializer.js` and `Flatten.js` are frozen.

**Read this first:** `SparseSummary.js` (top-k = 16 terms with `P(i) > 1e-4`, big-endian ket format, plus per-qubit `ρ_00` and `S_L`); `registry.js` (lazy registry used by `_main.js`); `AIExplainer.js` (converts 1D `Instruction[]` + sparse summaries into step-by-step explanations).

**Line-level lens:** Never passes full `2^n` state vectors to LLM prompts; cache key = `SHA-256(canonicalJson + "|" + schemaVersion + "|" + promptVersion)`; never imports `debugger/` or `inspector/`.

**Verify:** `npm run test:ai`

---

## 4. `src/_main.js` — the single wiring point (read this once, early)

`src/_main.js` is the only file permitted to import `gates/` and the discardable leaves. It:

1. Imports `registerFixedGate`, `registerParameterizedGate`, `seal` from `circuit/GateRegistry.js`.
2. Imports gate tuples from `gates/basis.js` and `gates/param.js` and registers them (`I, X, Y, Z, H, S, T`, `Rx, Ry, Rz, Cu1`), then `seal()`s.
3. Assembles the UI shell (`PanelModel`, `PanelRegion`, `Interaction`, `gateCatalog`, `History`).
4. Dynamically loads each leaf (`debugger/Debugger.js`, `inspector/Inspector.js`, `ai/registry.js`, and so on) through `loadLeaf(path)`, a `try/catch` around `await import(path)`. A missing leaf yields an empty module instead of a link-time crash, so deleting a leaf folder requires at most a 2-line diff.
5. Exports `createShell()` and `browserDeps()`. `index.html` calls `browserDeps()` and hands the result to `ui/shell/browserApp.js`, which builds the controller, views, commands and sidebar. Features whose leaf is missing are not registered.

**Reading tip:** Treat `_main.js` as the dependency map. Every import line here is a module boundary. If you want to know "who owns X," find it in `_main.js`.

---

## 5. How the modules relate (dependency graph)

```
core/          Complex, Matrix, StateVector
   ▲
   │  imported by
   │
circuit/       GateColumn (Gate, GateColumn), Circuit, GateRegistry, Flatten, Serializer, URLCodec, Ascii, circuitEdits, circuitGroup
   ▲
   │  imported by (gate tuples injected by _main.js via GateRegistry)
   │
gates/         _basis.js, _param.js   ← imported ONLY by _main.js
   │
   └─ _main.js wires gates into circuit/GateRegistry
   │
sim/           _kernel.js, Evaluator, StepTrace, limits, analytic
   ▲
   │  imports core/ + circuit/
measurement/   _measurement.js       ▲  imports core/ + circuit/
   │                                 │
   │                                 ▼
algorithms/    dj, grover, qft, shor  (circuit + sim)
   │
state/         History.js           (immutable Circuit refs)
   │
canvas/ editor/                     (DOM-free painting and geometry, browser only)
ui/                                 (the DOM layer; imports no leaf directly)
   │
debugger/   inspector/   ai/   examples/   (leaves; _main.js only; no edges between leaves)
   ▲                                     ▲
   │                                     │
   └────────── reads StepTrace only ─────┘

test/          1:1 mirrored *.test.js for every source module
cli/ scripts/  headless stdin→stdout runner, test runner, retrive utility
```

Rules enforced mechanically (`scripts/lint.js`, run by `npm run lint`):
- `core/` imports only `core/`.
- `circuit/` imports `core/` + `circuit/` only (never `gates/`).
- `sim/` + `measurement/` import `core/` + `circuit/` only.
- `gates/` and leaves imported **exclusively** by `_main.js`.
- Zero imports between any two leaves (`debugger/`, `inspector/`, `ai/`).
- No barrel/`index.js` files; explicit `.js` extensions.

---

## 6. Study path (recommended order)

| Step | Module | Goal | Read | Verify |
|------|--------|------|------|--------|
| 1 | Repo surface | Understand rules, runtime contract, terminology | `package.json`, `CONVENTIONS.md`, `SOURCE_OF_TRUTH.md`, `FOLDER_STRUCTURE.md`, `src/_main.js` | `npm test` (shortout) |
| 2 | M1 `core/` | Learn the state-vector data representation | `StateVector.js`, `Complex.js`, `Matrix.js` | `npm run test:core` |
| 3 | M2 `circuit/` | Learn the passive data model + serialization | `Circuit.js`, `GateColumn.js` (`Gate`), `_GateRegistry.js`, `Serializer.js`, `Flatten.js` | `npm run test:circuit` |
| 4 | M5 `gates/` | Learn flat-tuple gate representation | `_basis.js`, `_param.js` | `npm run test:gates` |
| 5 | M3 `sim/` | Learn hot-path kernels + execution + StepTrace | `_kernel.js`, `_Evaluator.js`, `StepTrace.js`, `_limits.js`, `analytic.js` | `npm run test:sim` |
| 6 | M4 `measurement/` | Learn non-unitary collapse | `_measurement.js` | `npm run test:measurement` |
| 7 | M6 `algorithms/` | See canonical algorithms end-to-end | `_dj.js`, `grover.js`, `qft.js` (+ `shor.js` only if needed) | `npm run test:algorithms` |
| 8 | M7 `state/` | Learn immutable undo/redo | `History.js` | `npm run test:state` |
| 9 | M8 `canvas/editor/ui/` | Learn the IDE shell (browser) | `_Layout.js`, `Interaction.js`, `theme.js`, `_panels.js`, `ui/shell/browserApp.js` | `npm run test:canvas/editor/ui` |
| 10 | M9 `debugger/` | Learn breakpoint/timeline leaf | `BreakpointManager.js`, `Debugger.js` | `npm run test:debugger` |
| 11 | M10 `inspector/` | Learn purity + Bloch readouts | `Purity.js`, `Bloch.js`, `Inspector.js` | `npm run test:inspector` |
| 12 | M11 `ai/` | Learn explainer + sparse grounding (last) | `SparseSummary.js`, `AIExplainer.js`, `registry.js` | `npm run test:ai` |
| 13 | M0 CLI | Confirm headless pipe | `cli/cli.js` | `npm test` (cross-validation + differential) |

**Why this order:** Each step builds on the previous one's data structures. You cannot understand `Evaluator` without `StateVector`; you cannot understand `Flatten` without `Circuit`; you cannot understand leaves without `StepTrace`. `gates/` is studied after `circuit/` because the registry injection is the key architectural concept (breaking the `circuit/`→`gates/` cycle).

---

## 7. Line-level reading checklist (what to look for in every file)

When you open a source file, verify these in order:

1. **Header block** — file purpose, layering note, import restrictions (every SimQC source file opens with a comment block stating what it may/may not import).
2. **Export shape** — named export matching base filename (`export class X` or `export function x`); no default export.
3. **Imports** — explicit `.js` extensions; only downward layer imports; no DOM globals in `core/`/`circuit/`/`sim/`/`measurement/`.
4. **Mutability** — `const` by default; `let` only for loop counters; zero module-level mutable state; `var` absent.
5. **Hot-path rules** (in `_kernel.js` only) — bare functions, zero heap allocation in loops, unrolled 2×2 update, stride-`2^t` blocks, bit-identical pass-through, disjointness assertions.
6. **Endianness** — little-endian internal (`row q = bit q`); big-endian ket strings only in UI; tests assert raw indices `0 … 2^n−1`, never big-endian strings.
7. **Bidirectional CNOT** (n=3) — `CNOT(0→1)` swaps `{1,3}` and `{5,7}`; `CNOT(1→0)` swaps `{2,3}` and `{6,7}`.
8. **Size** — ≤ 400 lines; no license header; no Closure JSDoc.
9. **Test mirror** — a `test/<group>/<file>.test.js` exists and passes.

---

## 8. Verification commands

```bash
# Full suite (~1 min; 23 Shor tests skipped by default)
npm test

# Targeted module suites
npm run test:core
npm run test:circuit
npm run test:sim
npm run test:gates
npm run test:algorithms
npm run test:measurement
npm run test:canvas   # etc.

# Short output (error identifiers + tail; full log kept in .tmp/test_logs/<id>.log)
npm test shortout

# Revisit a truncated run's full output
npm run retrive <id>

# Shor tests (only if src/algorithms changed or explicitly requested; ~4–5 min)
WITH_SHOR=1 npm test
```

Before claiming any module is understood: run its targeted test suite, check `git status`/`git diff` confirm only intended files changed, and confirm no hardcoded non-constant values are asserted in tests.

---

## 9. Suggested exercises (to prove understanding)

- Trace one column of a 2-qubit Bell circuit (`H(0)`, then `CNOT(0→1)`) through `Flatten.js` → `_Evaluator.js` → `_kernel.js`, writing down the `re[]`/`im[]` values after each gate.
- Confirm `StepTrace.seek(3)` returns the snapshot at column 3 in O(1) (Dense Mode) and fast-forwards from 0 in Ephemeral Mode.
- Add a temporary `console.error` to `_kernel.js` `apply1QubitOp`, run `npm run test:sim`, observe zero warnings in stdout (diagnostics go to stderr).
- Delete `src/inspector/` and confirm `_main.js` still loads (dynamic `import` with try/catch) — this proves the discardable-leaf invariant.
- Read `Serializer.toJson` then `Serializer.fromJson` and confirm `circuit.isEqualTo(roundtripped)` is true.

---

## 10. Where to go when stuck

Re-read, in this order: `SOURCE_OF_TRUTH.md` (architecture), `CONVENTIONS.md` (actionable rules), `FOLDER_STRUCTURE.md` (domain grouping). If still unclear, stop and ask — do not guess an import path or a math convention.

---

---

## 11. Module Deep Dive #1 — `src/core/` (L1: Pure Math & State Memory)

**Position in stack:** Layer 1 (foundation). Everything above it (`circuit/`, `sim/`, `measurement/`, leaves) builds on the state representation and math primitives defined here. `core/` imports **only** internal `core/` files — it knows nothing about circuits, gates, columns, or the DOM.

**Files (3):**
- `Complex.js` (86 lines) — complex-number value object, authoring-time only
- `Matrix.js` (156 lines) — general `N×N` matrix ops + Kronecker product, authoring-time + differential reference only
- `StateVector.js` (94 lines) — the split `Float64Array` state-vector container, the runtime heart

(`SparseSummary.js`, the per-qubit marginal code, is documented under M11 below because it lives in `src/ai/`.)

### 11.1 Module mission

`core/` answers one question: *How is an n-qubit pure quantum state stored and manipulated in memory?*

SimQC's answer (normative, from `CONVENTIONS.md` §6 and `SOURCE_OF_TRUTH.md` §4.3):

- An n-qubit state is a normalized complex vector of dimension `2^n`: `|ψ⟩ = Σ α_i |i⟩`.
- Storage is **two parallel private `Float64Array` buffers**, `re[]` and `im[]`, each of length `2^n`. Amplitude `α_i = re[i] + i·im[i]`.
- **Never** an interleaved array, **never** an array of `Complex` objects (that would add ~3× memory and GC pressure).
- Initialization invariant: `new StateVector(n)` → `|00…0⟩`: `re[0] = 1.0`, all other entries `0.0`.
- Hot-path kernels (in `sim/kernel.js`) read `re`/`im` directly via `getRawRe()`/`getRawIm()` — zero allocations inside loops.

`Complex` and `Matrix` exist solely for **gate-definition time readability and unitarity validation**, and for the `O(4^n)` differential test harness (`n ≤ 6`). They are **forbidden** inside execution loops.

### 11.2 File-by-file breakdown

#### `src/core/StateVector.js` — the state container (94 lines)

This is the most important file in `core/`. It is the runtime representation that `sim/` kernels mutate directly.

**Class shape:** `export class StateVector` with private fields `#numQubits`, `#size`, `#re`, `#im` (hard private, `#` syntax).

| Lines | Member | What it does |
|-------|--------|--------------|
| 7–13 | `constructor(numQubits)` | Allocates `#re = new Float64Array(1<<n)`, `#im = new Float64Array(1<<n)`, sets `#re[0] = 1.0`. This is the **initialization invariant** — every fresh state is `|00…0⟩`. |
| 15–17 | `numQubits()` | Returns `n`. |
| 19–21 | `size()` | Returns `2^n` (`1 << n`). |
| 23–25 | `getRe(i)` | Returns `this.#re[i]`. Raw read, no copy. |
| 27–29 | `getIm(i)` | Returns `this.#im[i]`. Raw read, no copy. |
| 31–35 | `probability(i)` | Born rule: `re[i]² + im[i]²`. |
| 37–45 | `probabilities()` | Allocates a new `Float64Array(size)`, fills with `|α_i|²` for all i. Used by tests/UI outside hot loops. |
| 47–55 | `normSquared()` | Sum of `re[i]² + im[i]²` over all i. Should be `1.0` (within float error). |
| 57–66 | `renormalize()` | Divides all entries by `√normSquared`. Throws on non-finite or zero norm. **Test/debug only** — not called in production hot path. |
| 68–70 | `get(i)` | Returns `[re[i], im[i]]` as a plain array. **For tests/UI only**, outside hot loops. |
| 72–78 | `set(i, re, im)` | Raw write. Throws `TypeError` if `re`/`im` are not numbers — **passing `Complex` objects is forbidden**. |
| 80–85 | `clone()` | Deep copy: `new StateVector(n)` then `getRawRe().set(this.#re)` and same for im. Uses `TypedArray.set()` — zero-element loop, fast. |
| 87–89 | `getRawRe()` / `getRawIm()` | Returns the underlying `Float64Array` buffer reference. **This is how `sim/kernel.js` gets direct buffer access** for allocation-free inner loops. |

**Line-level lens:** Study the constructor (line 12 — the `|00…0⟩` invariant) and `clone()` (lines 82–83 — the `TypedArray.set()` zero-allocation copy pattern). Note there is **no** method returning a `Complex` object — that design choice keeps the hot path scalar.

#### `src/core/Complex.js` — complex arithmetic (86 lines)

A plain value object. Every operation returns a **new** `Complex` (immutable by convention, though fields are not frozen). Used at gate-definition time and in differential tests only.

| Lines | Member | Purpose |
|-------|--------|---------|
| 1–5 | `constructor(real, imaginary=0)` | Holds `.real`, `.imaginary`. |
| 7–15 | `static from(value)` | Coerces a number or `Complex` into a `Complex`; throws otherwise. Lets all instance methods accept either type. |
| 17–22 | `static fromPolar(magnitude, phase)` | Builds from polar form — used when authoring rotation gates from angles. |
| 24–30 | `add(other)` | `(a+bi) + (c+di)`. |
| 32–38 | `sub(other)` / `subtract(other)` | Subtraction alias. |
| 44–50 | `multiply(other)` | `(a+bi)(c+di) = (ac−bd) + (ad+bc)i`. **This is the single complex-multiplication identity** that `CONVENTIONS.md` §4.4 rule #6 says is implemented once here and once unrolled in the kernel. |
| 52–57 | `scale(scalar)` | Real scalar multiplication. |
| 59–69 | `divide(other)` | Complex division; throws on zero denominator. |
| 71–73 | `conjugate()` | `a−bi`. |
| 75–77 | `magnitudeSquared()` | `a² + b²`. |
| 79–81 | `magnitude()` | `Math.hypot`. |
| 83–85 | `phase()` | `Math.atan2(imag, real)`. |

**Line-level lens:** `multiply()` (lines 44–50) is the canonical `(ac−bd) + (ad+bc)i`. Compare it to the unrolled kernel version in `sim/kernel.js` lines 39–42 — they implement the identical math, but the kernel version operates on raw `number` scalars pulled from `Float64Array`s, never instantiating `Complex`.

#### `src/core/Matrix.js` — general N×N matrix (156 lines)

Used only at gate-definition time (unitarity validation) and in the naive `O(4^n)` Kronecker differential reference for `n ≤ 6`. **Never** in the execution loop.

| Lines | Member | Purpose |
|-------|--------|---------|
| 4–8 | `constructor(data)` | Stores 2D array of `Complex`; derives `.rows`, `.cols`. |
| 10–20 | `static zeros(rows, cols)` | All-zero `Complex` matrix. |
| 22–32 | `static identity(n)` | Identity matrix. |
| 34–47 | `static add(a, b)` / `sub` | Element-wise `Complex` add/sub. |
| 64–74 | `static scalar(matrix, scalar)` | Real scalar times matrix. |
| 76–93 | `static multiply(a, b)` | Standard `O(n³)` matrix product with `Complex` accumulation. |
| 111–121 | `conjugateTranspose()` | `G†` — needed for unitarity check `G†G = I`. |
| 123–131 | `frobeniusNormSquared()` | `Σ |M_ij|²` — used in the unitarity tolerance test. |
| 133–139 | `static isUnitary(matrix, tolerance=1e-12)` | Checks `||G†G − I||_F < tolerance`. **Every gate validates unitarity at construction time using this.** |
| 141–155 | `static tensorProduct(a, b)` | Kronecker product `A ⊗ B`. The `O(4^n)` naive lift that `sim/kernel.js`'s pairwise kernel avoids at runtime. |

**Line-level lens:** `isUnitary()` (lines 133–139) is the gate-construction guard. `tensorProduct()` (lines 141–155) is the textbook `O(4^n)` lift that `sim/kernel.js`'s pairwise `O(2^n)` update replaces — understanding this contrast is the key to understanding why SimQC is fast.

#### `src/ai/SparseSummary.js` — per-qubit marginals (75 lines)

Computes the single-qubit reduced density matrix `ρ_q` for every qubit row `q` directly from the split `re[]`/`im[]` buffers. It sits in the `ai/` leaf and is consumed by the I/O Analyzer (`ai/IOAnalyzerUI.js`) and re-exported through `_main.js`. The inspector's per-row purity and Bloch readouts are computed by `inspector/Purity.js` and `inspector/Bloch.js`, not by this file. **Never** inside `Evaluator`/`StepTrace`.

**Math** (for each row `q`, mask `m = 1<<q`, partner `j = i | m`):

```
ρ00 = Σ_{i: bit q of i = 0} |α_i|²
ρ11 = 1 − ρ00
ρ01 = Σ_{i: bit q of i = 0} α_i · conj(α_j)     where j = i XOR 2^q
γ_q = Tr(ρ_q²) = ρ00² + ρ11² + 2·|ρ01|²        ∈ [0.5, 1.0]
S_L(q) = 1 − γ_q                               ∈ [0, 0.5]   (linear entropy = entanglement)
```

| Lines | Member | Purpose |
|-------|--------|---------|
| 30–74 | `marginals(re, im, n)` | Outer loop over `q` (0..n−1), inner loop over all `i` (0..2^n−1). When `bit q of i == 0`, accumulates `|α_i|²` into `rho00` and `α_i·conj(α_j)` into `rho01`. Returns array of `{row, rho00, rho11, rho01:{re,im}, gamma, S_L}`. |
| 59–61 | gamma | `rho00² + rho11² + 2·(rho01re² + rho01im²)`. |
| 62 | S_L | `1 − gamma`. |

**Line-level lens:** Lines 40–57 are the core accumulation. Note `(i & mask) === 0` selects the half of indices where bit q is 0; `j = i | mask` is the partner with bit q flipped. The complex product `α_i·conj(α_j)` expands to `(aiRe·ajRe + aiIm·ajIm) + i(aiIm·ajRe − aiRe·ajIm)` (lines 54–55). Zero heap allocation inside the inner loop — only primitives.

### 11.3 Mathematical foundations (the "why")

#### Split-buffer vs. interleaved vs. Complex[]

| Layout | Bytes per amplitude | GC pressure | Loop indexing | SimQC choice |
|--------|-------------------|-------------|---------------|--------------|
| `Complex[]` objects | ~40–56 | High (per-amplitude objects) | `state[i].real` | ❌ Forbidden |
| Interleaved `Float64Array(2·2^n)` | 16 | None | `buf[2i]`, `buf[2i+1]` | ❌ Rejected (§4.3) |
| **Split `re[]`, `im[]`** | **16** | **None** | `re[i]`, `im[i]` | ✅ Used |

The split layout lets `sim/kernel.js` inner loops index `re[i0]`, `im[i0]`, `re[i1]`, `im[i1]` with no `2*i` bit-shift clutter and no object overhead. This is the `≈80–100%` GC-pressure reduction and `3–8×` speedup cited in `SOURCE_OF_TRUTH.md` §1.3.

#### Why `O(4^n)` Kronecker lifting is forbidden in execution

Lifting a single-qubit gate `G` on target `t` to `U_t = I^{⊗t} ⊗ G ⊗ I^{⊗(n−1−t)}` builds a `2^n × 2^n` matrix (~34 GB at n=16, 75% zeros even at n=3) and costs `O(4^n)` per gate. SimQC instead uses the **matrix-free pairwise update** (`SOURCE_OF_TRUTH.md` §4.1):

For target row `t`, pair every index `i0` (bit t = 0) with `i1 = i0 | (1<<t)` (bit t = 1), and apply:

```
[α'_{i0}]   [g00 g01] [α_{i0}]
[α'_{i1}] = [g10 g11] [α_{i1}]
```

This visits each of the `2^(n−1)` disjoint pairs exactly once: `O(2^n)` per gate, stride `2^t` block iteration.

#### Little-endian indexing

Qubit row `q` = bit `q` of amplitude index `i`. Row 0 (top editor row) is LSB: mask `1<<0 = 1`, stride 1. Row `q` mask `1<<q`, stride `2^q`. Partner index `j = i ^ (1<<t)`. This is asserted in tests (bidirectional CNOT on n=3) and must never be confused with big-endian UI ket labels (`|q_{n-1}…q_0⟩`).

### 11.4 How `core/` connects to other modules

**Imports (what `core/` pulls in):** `core/` imports **only** `core/` files. `Matrix.js` imports `Complex.js`. That's it. No `window`, `document`, DOM, `circuit/`, `sim/`, `gates/`, or UI.

**Imported by (who pulls `core/` in):**

| Module | What it uses from `core/` |
|--------|---------------------------|
| `circuit/` | `Gate`/`GateColumn` store flat 8-tuples (numbers, not `Complex`); `Circuit` holds `numQubits` |
| `sim/kernel.js` | `StateVector.getRawRe()`/`getRawIm()` for direct buffer access |
| `sim/Evaluator.js` | `new StateVector(numQubits)` |
| `sim/StepTrace.js` | `new StateVector(numQubits)` for working buffers |
| `measurement/` | `re[]`/`im[]` for Born-rule collapse |
| `inspector/` | `Purity.js` / `Bloch.js` compute the same `ρ_q` terms on their own pre-allocated buffers (they do not import `ai/`) |
| `ai/` | `SparseSummary.js` (`marginals(re, im, n)`) for sparse Top-k grounding |
| `ui/` views | `StateVector.getRe`/`getIm`/`probability` for display (read-only) |

**Dependency direction:** `core/` is at the bottom. Nothing in `core/` depends on anything above it. This is the mechanical enforcement of CONVENTIONS.md §3 rule 1.

### 11.5 Design decisions & rationale (concise)

1. **Split `Float64Array`s, not `Complex[]`.** Memory: 16 bytes/amplitude vs 40–56. Zero GC pressure in hot loops. Enables TurboFan scalar inlining.
2. **`Complex` and `Matrix` are authoring-time only.** Gates are defined using them (readable, unitarity-validated), then flattened to `number[8]` tuples at definition time. Execution never touches them.
3. **Hard private fields (`#re`, `#im`).** Encapsulation — external code cannot bypass `getRe`/`set`. But `getRawRe()`/`getRawIm()` give `sim/` direct buffer access for performance.
4. **`renormalize()` exists but is test/debug only.** Production `evaluate()`/`StepTrace.next()` skip the per-gate `O(2^n)` norm check to preserve bandwidth and 60 fps.
5. **No global-phase canonicalization.** `|ψ⟩` and `e^{iφ}|ψ⟩` stay distinct in memory.
6. **`marginals()` in `ai/SparseSummary.js` duplicates the `ρ_q` math** in `inspector/Purity.js` — but it's a pure function on buffers, so it can be unit-tested independently and reused by `ai/` without pulling in UI code.

### 11.6 Line-level guided tour (what to read, in order)

1. **`StateVector.js:7–13`** — constructor. Confirm `re[0] = 1.0`, all else zero. This is the `|00…0⟩` invariant referenced in tests.
2. **`StateVector.js:80–85`** — `clone()`. Note `getRawRe().set(...)`. This is the zero-allocation deep copy used by `StepTrace` snapshots and measurement shot sampling.
3. **`Complex.js:44–50`** — `multiply()`. The `(ac−bd)+(ad+bc)i` identity. Compare to `sim/kernel.js:39–42`.
4. **`Matrix.js:133–139`** — `isUnitary()`. The gate-construction guard (`||G†G−I||_F < 1e-12`).
5. **`Matrix.js:141–155`** — `tensorProduct()`. The `O(4^n)` naive lift that the pairwise kernel replaces.
6. **`src/ai/SparseSummary.js`** (the `ρ_q` accumulation loop, see M11) — note `(i & mask) === 0` and `j = i | mask`, the same stride pattern as `sim/kernel.js`.

### 11.7 Verification

| Target | Command | What a pass means |
|--------|---------|-------------------|
| All core | `npm run test:core` | `Complex`, `Matrix`, `StateVector` tests all pass |
| Full suite | `npm test` | Everything passes (23 Shor tests skipped by default) |
| Short output | `npm test shortout` | Only error identifiers + tail; full log in `.tmp/test_logs/<id>.log` |

Test files (1:1 mirror):
- `test/core/Complex.test.js`
- `test/core/Matrix.test.js`
- `test/core/StateVector.test.js`

Before claiming `core/` is understood: run `npm run test:core`, confirm `git status`/`git diff` show only intended changes, and confirm no test asserts a hardcoded non-constant value.

### 11.8 Common pitfalls / gotchas

- **Do not add a `get()` returning `Complex`.** The facade deliberately returns `[re, im]` arrays or raw scalars. `Complex` objects in hot loops violate CONVENTIONS.md §7 rule 1 (zero heap allocation).
- **Do not confuse row `q` with big-endian bit position.** Internal: row `q` = bit `q` (LSB = row 0). UI: ket strings reversed to `|q_{n-1}…q_0⟩`. Tests assert raw indices `0 … 2^n−1`.
- **`renormalize()` is not called in production.** If you add norm-checking to `evaluate()` or `StepTrace.next()`, you break the `O(2^n)` bandwidth budget and the 60 fps goal.
- **`marginals()` allocates an `Array(n)` of small objects** — that's fine because it's not in a hot execution loop (it's called once per diagnostic frame, not per gate).

---

## 12. Module Deep Dive #2 — `src/circuit/` (L2: Passive Data Model & Serialization)

**Position in stack:** Layer 2 (data model). Sits between `core/` (math) and `sim/` (execution). Holds the immutable circuit grid, serialization, flattening, and the gate registry. **Imports `core/` + internal `circuit/` only — never `gates/`.** The `circuit/` → `gates/` dependency cycle is broken by `_main.js` injecting gate tuples into `GateRegistry`.

**Files (7):**
- `GateColumn.js` (172 lines) — `Gate` (passive value) + `GateColumn` (disjoint-row column)
- `Circuit.js` (98 lines) — immutable ordered column list + `numQubits`
- `_GateRegistry.js` (130 lines) — flat-tuple lookup injected by `_main.js`
- `Flatten.js` (184 lines) — dual-layer flattening (1D `Instruction[]` → 2D `ExecutionColumn[]`)
- `Serializer.js` (283 lines) — canonical v1 JSON `toJson`/`fromJson`
- `URLCodec.js` (244 lines) — zero-dependency deflate-raw + base64url compression
- `Ascii.js` (142 lines) — text diagram → `Circuit` parser

**No `Gate.js` or `SubCircuit.js` exist as separate files.** `Gate` lives inside `GateColumn.js`; subcircuits ship as grouped gate references (`_circuitGroup.js`, the `subcircuitLibrary.js` Library sidebar and subcircuit tabs; the `gate.subcircuit` field is expanded by `Flatten.js`), with no dedicated class.

### 12.1 Module mission

`circuit/` answers: *How is a quantum circuit represented as passive, immutable data before any gate is applied?*

It is the **schema layer**: gates, columns, circuits, serialization, and flattening. No execution happens here — no `re[]`/`im[]` mutation, no kernels, no state-vector math. `core/` provided the state container; `circuit/` provides the program that operates on that state.

**Key invariants:**
- `Gate` is a frozen passive record `{ name, target, controls, target2, thetaRad }` — no drawer, no click handler, no `renderType`.
- `GateColumn` enforces **intra-column disjointness**: no two gates in a column may share a qubit row (target, target2, or control).
- `Circuit` is frozen after construction; edits return new instances (`withColumnAt`, `withRows`).
- `GateRegistry` holds flat `number[8]` tuples keyed by gate name; populated by `_main.js` from `gates/`, then sealed.
- Serialization is strict canonical v1 JSON: `format`, `version`, `bitOrder: "little-endian"`, `numQubits`, `columns`.

### 12.2 File-by-file breakdown

#### `src/circuit/GateColumn.js` — `Gate` + `GateColumn` (172 lines)

Contains two classes: `Gate` (a single operation) and `GateColumn` (a vertical slice of simultaneous operations).

**`Gate` (lines 39–118):**

**Constructor** (lines 40–81): takes `{ name, target, controls = [], target2 = undefined, thetaRad = undefined }`. Validates:
- `name` non-empty string
- `target` non-negative integer
- `target2` (if present) non-negative integer and `!== target`
- `thetaRad` (if present) a number
- `controls` is an array of `{ row, on }` objects (row: non-negative int, on: boolean)

Defensive copy: controls are mapped into fresh `{ row, on }` objects, then `Object.freeze(controlsCopy)`. The whole `Gate` is `Object.freeze(this)` — fully immutable.

**Read-only getters** (lines 83–87): `name`, `target`, `target2`, `thetaRad`, `controls`.

**`toDescriptor()`** (lines 93–102): plain JS object `{ name, target, target2?, controls }`. Key order matters: `name`, `target`, then `target2`, then `controls`. Used by `Serializer.gateToJson()`.

**`isEqualTo(other)`** (lines 104–117): deep structural equality — compares name, target, target2, thetaRad, and each control's `{ row, on }`.

**`GateColumn` (lines 124–170):**

**Constructor** (lines 125–158): takes `{ gates: Gate[] }`. Validates each element is a `Gate`. Then asserts **intra-column disjointness**: builds a `Set` of used rows (target, target2, control rows) across all gates; throws if any row is reused.

```js
// lines 140-155: the disjointness check
const usedRows = new Set();
for (const gate of this._gates) {
  const rows = new Set([gate.target]);
  if (gate.target2 !== undefined) rows.add(gate.target2);
  for (const c of gate.controls) rows.add(c.row);
  for (const row of rows) {
    if (usedRows.has(row)) throw new Error(`GateColumn: qubit row ${row} is used by more than one gate in the same column`);
    usedRows.add(row);
  }
}
```

This is the circuit-level expression of CONVENTIONS.md §7 rule 5: "All instructions within a single ExecutionColumn must target mutually disjoint qubit rows."

**Read-only getter** (line 160): `gates`.

**`isEqualTo(other)`** (lines 162–169): length check + element-wise `Gate.isEqualTo`.

**Line-level lens:** Lines 140–155 are the disjointness invariant. This is why `sim/kernel.js` can process all gates in a column in any order — they provably touch disjoint qubit rows.

#### `src/circuit/Circuit.js` — immutable column list (98 lines)

**Constructor** (lines 34–50): takes `{ numQubits, columns }`. Validates `numQubits` is a positive integer, `columns` is an array of `GateColumn` instances. Freezes `_columns` array and then `Object.freeze(this)`.

**Getters** (lines 52–53): `numQubits`, `columns`.

**`isEqualTo(other)`** (lines 55–63): compares `numQubits`, column count, then element-wise `GateColumn.isEqualTo`. This is the structural-equality backbone used by `state/History.js` undo/redo and by the serializer round-trip test.

**`withColumnAt(index, column)`** (lines 68–84): immutable insert — returns a new `Circuit` with the column spliced in at `index`. Validates `index` range `[0, columns.length]`.

**`withRows(numQubits)`** (lines 90–95): immutable row-count change — returns new `Circuit` with same columns but new `numQubits`. Caller must ensure gate targets remain valid (no validation here).

**Line-level lens:** Line 49 `Object.freeze(this)` — the entire circuit is deeply immutable (columns are already frozen `GateColumn`s). This enables cheap undo/redo and structural diffing (adopted from Quirk's immutable value objects, `SOURCE_OF_TRUTH.md` §2.1).

#### `src/circuit/_GateRegistry.js` — flat-tuple lookup (130 lines)

This is the **dependency-cycle breaker**. `circuit/` needs gate data at execution time (via `Evaluator.getGate`), but `circuit/` may not import `gates/`. So `_main.js` imports `gates/` and registers flat tuples here.

**Two internal maps** (lines 23–24): `FIXED_GATES` (name → `number[8]`), `PARAMETERIZED_GATES` (name → `thetaRad => number[8]`). Mutable during construction, frozen after `seal()`.

| Export | Lines | Purpose |
|--------|-------|---------|
| `registerFixedGate(name, flatTuple)` | 39–48 | Registers a fixed gate's flat 8-tuple. Validates `flatTuple.length === 8`. |
| `registerParameterizedGate(name, fn)` | 57–66 | Registers a rotation builder `thetaRad => flatTuple`. |
| `seal()` | 72–76 | `Object.freeze()` both maps. No further registration. |
| `getFixedGate(name)` | 84–86 | Returns flat tuple or `undefined`. |
| `getParameterizedGate(name)` | 94–96 | Returns the builder fn or `undefined`. |
| `getGate(name, theta)` | 106–121 | Resolves any gate: fixed → returns tuple; parameterized → calls `param(theta)`; unknown → `undefined`. |
| `listGates()` | 128–130 | All registered names. |

**Line-level lens:** `seal()` (lines 72–76) freezes both maps. After `seal()`, `requireUnsealed()` throws on any further `register*` call.

**How `_main.js` uses it:** `src/_main.js:54–65` calls `registerFixedGate('I', I)`, etc., then `seal()` at line 68. This is the single import edge from `gates/` into the application.

#### `src/circuit/Flatten.js` — dual-layer flattening (184 lines)

**Layer 1 — `flattenCircuit(circuit) → Instruction[]`** (lines 44–112): walks columns left-to-right, emitting one canonical instruction per gate. Each instruction carries `column` (top-level editor index) and `virtualColumn` (execution position after subcircuit expansion).

**Instruction shape** (key order significant, lines 15–25):
```js
{
  gateId: "H",           // string gate name
  target: 0,             // target qubit row
  target2: undefined,    // second target (e.g. SWAP)
  thetaRad: undefined,   // rotation angle (radians)
  controls: [{ row: 1, on: true }],
  column: 2,             // top-level column index
  virtualColumn: 3,      // execution column after subcircuit inlining
  subcircuit: undefined  // origin breadcrumb
}
```

**Subcircuit inlining** (lines 74–94): if a gate carries `gate.subcircuit` (a `Circuit`), it's recursively flattened. The subcircuit's gates occupy successive virtual columns, shifting subsequent top-level gates. `virtualColumn` accumulates via `subWidth` (max sub-instruction virtualColumn + 1, or 1 if empty).

**Layer 2 — `scheduleColumns(instructions) → ExecutionColumn[]`** (lines 125–160): buckets instructions by `virtualColumn` into a `Map`, then sorts ascending and returns `{ virtualColumn, instructions }[]`. This is the 2D projection that `Evaluator` and `StepTrace` step across.

**Line-level lens:** Lines 150–157 — the `Map` buckets then `[...buckets.entries()].sort((a,b) => a[0]-b[0])`. This guarantees execution order by virtual column. The `ExecutionColumn[]` output is what `Evaluator.evaluate()` iterates (line 45 of `_Evaluator.js`: `for (let c = 0; c < schedule.length; c++)`).

**`Flatten` class facade** (lines 166–184): static wrappers matching the base-filename export convention.

#### `src/circuit/Serializer.js` — canonical v1 JSON (283 lines)

**Format constants** (lines 28–30): `FORMAT = 'simqc-circuit'`, `VERSION = 1`, `BIT_ORDER = 'little-endian'`.

**`toJson(circuit)`** (lines 42–65): validates `circuit instanceof Circuit`, maps columns → gates → `gateToJson()`, builds `{ format, version, bitOrder, numQubits, columns }`, returns `JSON.stringify(doc, null, 2)`.

**`gateToJson(gate)`** (lines 74–90): `{ gate: gate.name, target: gate.target, target2?, thetaRad?, controls? }`. Note: JSON field is `"gate"` (not `"name"`). Controls emitted only when non-empty, each as `{ row, on }`.

**`fromJson(text)`** (lines 97–113): `JSON.parse` then `parseCircuitDocument()`. Strict validation:
- `format` must equal `'simqc-circuit'`
- `version` must equal `1`
- `bitOrder` must equal `'little-endian'`
- `numQubits` positive integer
- `columns` array of gate arrays
- Each gate: `gate` (non-empty string), `target` (non-negative int), optional `target2`, `thetaRad`, `controls`
- **Rejects unexpected extra keys** (lines 198–205) — canonical format is strict on purpose

**`parseGateDescriptor`** (lines 166–228): builds `new Gate({ name, target, target2, thetaRad, controls })`.

**`parseControlDescriptor`** (lines 230–255): `{ row, on }` with strict key validation.

**`Serializer` class facade** (lines 265–283): static `toJson`/`fromJson`.

**Line-level lens:** Lines 121–135 enforce the three header invariants (`format`, `version`, `bitOrder`). Lines 198–205 reject unknown fields — this strictness is what makes `fromJson(toJson(c)).isEqualTo(c)` round-trips deterministic.

#### `src/circuit/URLCodec.js` — zero-dependency compression (244 lines)

Implements **deflate-raw** (RFC 1951) + base64url encoding from scratch — no `zlib`, no external deps. This is the Tier 2 ephemeral URL codec.

| Export | Lines | Purpose |
|--------|-------|---------|
| `encode(circuitJson)` | 232–237 | `base64urlEncode(deflateRaw(TextEncoder.encode(json)))` |
| `decode(urlSafeBase64)` | 239–244 | `TextDecoder.decode(inflateRaw(base64urlDecode(text)))` |

**Internals:**
- `deflateRaw(input)` (lines 48–131): LZ77 + static Huffman coding. Uses `LEN_BASE`/`LEN_EXTRA`/`DIST_BASE`/`DIST_EXTRA` lookup tables (lines 3–6) and a static `TABLE` (lines 18–38) for literal/length codes.
- `inflateRaw(input)` (lines 133–188): bit reader + table lookup + match copy.
- `base64urlEncode/Decode` (lines 190–230): URL-safe base64 (`[A-Za-z0-9-_]`, no `=` padding).

**Line-level lens:** Lines 48–131 are a hand-rolled deflate compressor — notable because SimQC has zero external dependencies. `writeLiteral` handles the static Huffman literal codes (lines 62–72); the LZ77 match search (lines 82–100) looks back up to 32768 bytes.

**Limitation:** Uses `TextEncoder`/`TextDecoder`, which are browser globals. In bare Node.js, `TextEncoder`/`TextDecoder` are available globally since Node 11, so this works in both runtimes.

#### `src/circuit/Ascii.js` — text diagram parser (142 lines)

Quirk-style ASCII diagram → `Circuit`. Grammar per column:
- `[A-Za-z]` → gate on that row
- `-` / ` ` / `|` → skipped (spacer / vertical line)
- `.` → control dot (positive control on another row's gate in same column)

**Two-pass algorithm:**
1. **First pass** (lines 66–74): collect all `.` positions into `dotsByCol` (col → `[{row, on}]`).
2. **Second pass** (lines 79–115): for each column, for each row with a gate letter, attach control dots from that column (excluding the gate's own row), build `Gate` instances.

**`GATE_LETTERS`** (lines 31–33): `{'H','X','Y','Z','S','T','R','P','C'}`. Note `C` is handled contextually (CNOT/CZ).

**Line-level lens:** Lines 94–103 attach dots as controls: `if (d.row !== r) gateControls.push({ row: d.row, on: d.on })`. The dot's row becomes a positive control on the gate's target row.

### 12.3 How `circuit/` connects to other modules

**Imports (what `circuit/` pulls in):**
| File | Imports | From |
|------|---------|------|
| `GateColumn.js` | → `Circuit.js` (GateColumn type check) |
| `Circuit.js` | → `GateColumn.js` |
| `_GateRegistry.js` | nothing external (pure module) |
| `Flatten.js` | → `GateColumn.js`, `Circuit.js` |
| `Serializer.js` | → `Circuit.js`, `GateColumn.js` |
| `URLCodec.js` | nothing external |
| `Ascii.js` | → `GateColumn.js`, `Circuit.js` |

**`circuit/` imports `core/`?** Not directly in the current files, but `Gate` flat tuples are numbers (from `core/`'s perspective, they're just `number[]`). The layering rule holds: `circuit/` never imports `gates/`, `sim/`, `canvas/`, or leaves.

**Imported by (who pulls `circuit/` in):**

| Module | What it uses from `circuit/` |
|--------|------------------------------|
| `sim/Evaluator.js` | `getGate` from `GateRegistry`; `ExecutionColumn[]` from `Flatten` |
| `sim/StepTrace.js` | `ExecutionColumn[]` schedule |
| `measurement/` | `Circuit` structure |
| `_main.js` | `GateRegistry` (registers gates), `Serializer`, `URLCodec` |
| `algorithms/` | `Circuit`, `Gate`, `GateColumn` builders |
| `state/History.js` | `Circuit.isEqualTo` for undo/redo |
| `ui/` views | `Circuit` for rendering the grid |

**Dependency direction:** `core/` → `circuit/` → `sim/` → leaves. `circuit/` is the schema layer that `sim/` executes.

### 12.4 The `circuit/` → `sim/` handoff

This is the critical boundary. `circuit/` produces data; `sim/` consumes it.

```
Circuit (immutable columns)
    │ flattenCircuit()
    ▼
Instruction[] (canonical 1D, Layer 1)
    │ scheduleColumns()
    ▼
ExecutionColumn[] (2D, Layer 2)  ──►  Evaluator.evaluate()  ──►  StateVector
                                              │
                                              ▼
                                        StepTrace (tiered)
                                │
                      ┌─────────┴─────────┐
                      ▼                   ▼
                 debugger/           inspector/ + ai/
               (read-only trace)   (read-only currentState)
```

`Evaluator` and `StepTrace` both use `_stepTraceApply.js`'s `applyColumn` to dispatch instructions. `StepTrace` additionally manages snapshot storage based on `_limits.js` mode.

### 12.5 Design decisions & rationale (concise)

1. **Immutable value objects** (adopted from Quirk, `SOURCE_OF_TRUTH.md` §2.1): `Gate`, `GateColumn`, `Circuit` are all frozen. Edits return new instances. Enables cheap undo/redo, structural diffing, and caching.
2. **`Gate` is passive** — no drawer, no click handler, no `renderType`. This prevents the Quirk defect where Quirk's `Gate` imported draw utilities (`SOURCE_OF_TRUTH.md` §2.3 defect #3).
3. **`circuit/` never imports `gates/`** — breaks the Quirk `circuit ↔ gates` cycle (defect #2). Gate implementations are injected by `_main.js` into `GateRegistry`.
4. **Intra-column disjointness** is validated at `GateColumn` construction time. This lets `sim/kernel.js` process all gates in a column without worrying about read/write conflicts on shared qubit rows.
5. **Dual-layer flattening**: Layer 1 (`flattenCircuit`) produces a canonical 1D `Instruction[]` for AI explainer + `SHA-256` cache (fixed key order = deterministic cache keys). Layer 2 (`scheduleColumns`) projects to 2D `ExecutionColumn[]` for execution. This separation means the AI consumes a stable 1D representation while the simulator steps physical columns.
6. **Strict serialization** — rejects unknown fields, enforces `format`/`version`/`bitOrder`. Makes round-trips deterministic and gives the CLI a stable wire format.
7. **Zero-dependency URL codec** — hand-rolled deflate-raw keeps the "zero external dependencies" rule while compressing circuits to <150 chars for shareable URLs.

### 12.6 Line-level guided tour (what to read, in order)

1. **`GateColumn.js:39–81`** — `Gate` constructor + freeze. See how controls are defensively copied and frozen.
2. **`GateColumn.js:140–155`** — intra-column disjointness assertion. The circuit-level expression of CONVENTIONS.md §7 rule 5.
3. **`Circuit.js:34–50`** — constructor + `Object.freeze(this)`. Deep immutability.
4. **`Circuit.js:55–63`** — `isEqualTo`. Structural equality used by History and round-trip tests.
5. **`_GateRegistry.js:39–76`** — `registerFixedGate`/`registerParameterizedGate`/`seal`. The dependency-cycle breaker.
6. **`_GateRegistry.js:106–121`** — `getGate(name, theta)`. How `Evaluator` resolves flat tuples at runtime.
7. **`Flatten.js:44–112`** — `flattenCircuit`. Note `virtualColumn` accumulation and subcircuit inlining.
8. **`Flatten.js:125–160`** — `scheduleColumns`. Map bucket + sort by virtualColumn.
9. **`Serializer.js:97–154`** — `fromJson` → `parseCircuitDocument`. Header validation (`format`/`version`/`bitOrder`).
10. **`Serializer.js:198–205`** — unknown-field rejection. Why round-trips are deterministic.
11. **`Ascii.js:66–115`** — two-pass ASCII parse. Dot collection then gate attachment.

### 12.7 Verification

| Target | Command | What a pass means |
|--------|---------|-------------------|
| All circuit | `npm run test:circuit` | `Circuit`, `GateColumn`, `GateRegistry`, `Flatten`, `Serializer`, `URLCodec`, `Ascii` tests pass |
| Full suite | `npm test` | Everything passes (23 Shor tests skipped) |
| Short output | `npm test shortout` | Error identifiers + tail; full log in `.tmp/test_logs/<id>.log` |

Test files (1:1 mirror):
- `test/circuit/Circuit.test.js`
- `test/circuit/GateColumn.test.js`
- `test/circuit/_GateRegistry.test.js`
- `test/circuit/Flatten.test.js`
- `test/circuit/Serializer.test.js`
- `test/circuit/URLCodec.test.js`
- `test/circuit/Ascii.test.js`

Before claiming `circuit/` is understood: run `npm run test:circuit`, confirm `git status`/`git diff` show only intended changes, and confirm no test asserts a hardcoded non-constant value.

### 12.8 Common pitfalls / gotchas

- **`Gate` has no `flatTuple`** — the flat 8-tuple lives in `GateRegistry`, keyed by `gate.name`. `Evaluator` calls `getGate(name, theta)` to get it. Don't look for a `.flatTuple` on `Gate`.
- **`seal()` must be called by `_main.js` before any `getGate` lookup.** If a gate isn't registered, `getGate` returns `undefined` and `Evaluator` will throw.
- **`flattenCircuit` mutates `virtualColumn` locally** — it's a local counter, not stored on the circuit. The circuit stays immutable.
- **`scheduleColumns` uses a `Map` then sorts** — instructions with the same `virtualColumn` are grouped, but within a bucket their order is insertion order (left-to-right, top-to-bottom from `flattenCircuit`).
- **`URLCodec` uses `TextEncoder`/`TextDecoder`** — available in both browsers and Node ≥11, but be aware if running in very old environments.
- **`Serializer.fromJson` rejects unknown fields** — if you add a new field to the JSON schema, you must update `parseGateDescriptor`'s `allowed` set.

---

## 13. Module Deep Dive #3 — `src/sim/` (L3: Execution Engine, Kernels, StepTrace)

**Position in stack:** Layer 3 (execution). Sits above `core/` (state container) and `circuit/` (data model + flattening). Consumes `ExecutionColumn[]` from `Flatten.js` and gate flat tuples from `GateRegistry`, mutates `StateVector` buffers directly. Produces `StepTrace` consumed by leaves (`debugger/`, `inspector/`, `ai/`). **Imports `core/` + `circuit/` only — never `gates/`, leaves, or UI.**

**Files (7):**
- `_kernel.js` (127 lines) — bare-function hot-path scalar kernels
- `_Evaluator.js` (126 lines) — single-buffer `evaluate(schedule, numQubits) → StateVector`
- `StepTrace.js` (341 lines) — tiered trace: Dense Mode vs Ephemeral Replay Mode
- `_stepTraceApply.js` (61 lines) — per-column dispatch shared by `StepTrace` and `Evaluator`
- `_stepTraceCompare.js` (25 lines) — tolerance + state comparison for `verify()`
- `_limits.js` (60 lines) — qubit-ceiling thresholds (`MAX_DENSE_QUBITS=12`, `HARD_CLI_CAP=24`)
- `analytic.js` (100 lines) — closed-form expectations (Bell, GHZ, QFT, teleportation)

### 13.1 Module mission

`sim/` answers: *How is a flattened circuit executed on the state vector, and how can we step through it column by column?*

It is the **performance-critical heart** of SimQC. The design is driven by two constraints from `CONVENTIONS.md` §7 and `SOURCE_OF_TRUTH.md` §4.4:

1. **Matrix-free pairwise updates** — `O(2^n)` per gate, not `O(4^n)`. A single-qubit gate on target `t` updates `2^(n−1)` disjoint amplitude pairs `(i0, i1)` where `i1 = i0 | (1<<t)`.
2. **Zero heap allocation in hot loops** — bare module functions, flat `number[8]` tuples, no `Complex`/`Matrix`/objects/closures inside loops.

**Key outputs:**
- `evaluate(schedule, numQubits) → StateVector` — fast single-buffer execution to the end.
- `StepTrace` — tiered trace with `reset()`, `next()`, `seek(targetCol)`, `findStepWhere(predicate)`, `verify(analyticExpectation)`.

### 13.2 File-by-file breakdown

#### `src/sim/_kernel.js` — hot-path scalar kernels (127 lines)

All functions are **bare module functions** (never static class methods), consumed via `import * as Kernel from './kernel.js'`. Each operates directly on `Float64Array` buffers `re` and `im`.

**`apply1QubitOp(re, im, n, target, gateFlat, controlMask, antiControlMask)`** (lines 18–46):

The canonical single-qubit gate kernel. Implements the unrolled 2×2 scalar complex update over flat 8-tuple `g = [g00re, g00im, g01re, g01im, g10re, g10im, g11re, g11im]`:

```
Lines 19-20:   halfBlock = 1 << target, fullBlock = 2 << target
Lines 21-29:   gateFlat components unpacked into g00re, g00im, g01re, g01im, g10re, g10im, g11re, g11im
Lines 30-45:   Outer loop: blockStart from 0 to size by fullBlock
               Inner loop: offset from 0 to halfBlock-1
               i0 = blockStart + offset
               i1 = i0 | halfBlock   (partner with target bit flipped)
               Control check: (i0 & controlMask) === controlMask && (i0 & antiControlMask) === 0
               If matched: unrolled 2x2 complex multiply (lines 39-42)
               If not matched: bit-identical pass-through (nothing written)
```

**Stride pattern** (CONVENTIONS.md §7 rule 3): The outer loop steps by `fullBlock = 2<<t`, inner loop covers `[blockStart, blockStart + halfBlock)`. Every disjoint pair `(i0, i1)` is visited exactly once — no double-visiting.

**Control/anti-control** (rule 4): Non-matching amplitudes are never touched — `Object.is(before, after) === true`. This matters for debugging: you can verify that unaffected amplitudes are literally unchanged.

**Disjointness** (rule 5): Control and target rows must not overlap — enforced by callers (`applyCnot` checks `(maskC & maskT) !== 0`), not here.

**Line-level lens:** Lines 39-42 are the canonical unrolled update:
```js
re[i0] = g00re * a0r - g00im * a0i + g01re * a1r - g01im * a1i;
im[i0] = g00re * a0i + g00im * a0r + g01re * a1i + g01im * a1r;
re[i1] = g10re * a0r - g10im * a0i + g11re * a1r - g11im * a1i;
im[i1] = g10re * a0i + g10im * a0r + g11re * a1i + g11im * a1r;
```
This is identical math to `Complex.multiply()` in `core/Complex.js:44-50`, but on raw scalars with zero object allocation.

**`applyCnot(re, im, n, control, target)`** (lines 48–68):

CNOT is a **permutation**, not a matrix multiply. When control bit is set, swap amplitudes `i` and `i ^ maskT`. Only swaps when `i < j` to avoid double-swapping. Zero multiplications — just two temp-variable swaps per affected pair.

**Line-level lens:** Lines 55-65:
```js
if ((i & maskC) === maskC) {
  const j = i ^ maskT;
  if (i < j) {
    // swap re[i] <-> re[j], im[i] <-> im[j]
  }
}
```
The `i < j` guard ensures each pair is swapped once. This implements the bidirectional CNOT permutation: `CNOT(0→1)` swaps `{1,3}` and `{5,7}`; `CNOT(1→0)` swaps `{2,3}` and `{6,7}` on n=3.

**`applyCz(re, im, n, control, target)`** (lines 70–83):

CZ is a **phase flip**: when both control and target bits are set, negate both `re[i]` and `im[i]`. No swaps, just sign flip.

**`applyToffoli(re, im, n, c0, c1, target)`** (lines 85–106):

Toffoli = CCNOT. When both control bits are set, swap amplitudes `i` and `i ^ maskT`. Again only when `i < j` to avoid double-swap.

**`applySwap(re, im, n, q0, q1)`** (lines 108–127):

SWAP exchanges two qubit rows. When bits at q0 and q1 differ, swap amplitudes `i` and `i ^ mask0 ^ mask1`. Only when `i < j`.

**Line-level lens:** Lines 113-114 extract bit values via `(i & mask0) >>> q0` — shifts the bit to position 0 for comparison. `j = i ^ mask0 ^ mask1` flips both bits simultaneously.

**Overall kernel contract** (CONVENTIONS.md §7):
1. Bare module functions ✓
2. Zero heap allocation in loops ✓
3. Unrolled 2×2 scalar update over flat 8-tuples ✓
4. Stride-2^t block iteration, single visit per pair ✓
5. Controlled/anti-controlled bit-identical pass-through ✓
6. Control/target disjointness assertions ✓

#### `src/sim/_Evaluator.js` — single-buffer execution (126 lines)

**`evaluate(schedule, numQubits) → StateVector`** (lines 28–110):

```
Line 40:   const state = new StateVector(numQubits);   // |0...0⟩
Line 41-42: const re = state.getRawRe(); const im = state.getRawIm();
Lines 45-107: for each column c, for each instruction k:
              - Build controlMask / antiControlMask from instr.controls
              - Dispatch on gateId:
                CNOT → Kernel.applyCnot(re, im, n, control.row, target)
                CZ   → Kernel.applyCz(re, im, n, control.row, target)
                SWAP → Kernel.applySwap(re, im, n, target, target2)
                Toffoli → Kernel.applyToffoli(re, im, n, c0.row, c1.row, target)
                else → gateFlat = getGate(gateId, thetaRad); Kernel.apply1QubitOp(...)
Line 109:   return state;
```

**Key characteristics:**
- Single `StateVector` allocated once, mutated in place across all columns.
- Zero intermediate allocations — no new state per column.
- Gate resolution via `GateRegistry.getGate(gateId, thetaRad)` — flat 8-tuples injected by `_main.js`.
- Unknown gate → throws `Error('Unknown gate: ${gateId}')`.
- CNOT/CZ require exactly 1 control; SWAP requires `target2`; Toffoli requires exactly 2 controls.

**`Evaluator` class facade** (lines 116-125): static `evaluate()` wrapper matching base-filename export convention.

**Line-level lens:** Lines 54-63 build the control masks:
```js
let controlMask = 0;
let antiControlMask = 0;
for (let m = 0; m < controls.length; m++) {
  const control = controls[m];
  if (control.on) controlMask |= 1 << control.row;
  else antiControlMask |= 1 << control.row;
}
```
Positive controls (`on: true`) set bits in `controlMask`; anti-controls (`on: false`) set bits in `antiControlMask`. Both are passed to `apply1QubitOp`, which checks `(i0 & controlMask) === controlMask && (i0 & antiControlMask) === 0`.

#### `src/sim/StepTrace.js` — tiered step trace (341 lines)

This is the **debuggable execution interface**. It wraps `StateVector` buffers with `reset()`, `next()`, `seek(targetCol)`, `findStepWhere(predicate)`, `verify()`, and read-only `currentState`.

**Two storage modes** (selected by `limits.evaluate(numQubits)`):

| Mode | Condition | Storage | `seek()` behavior |
|------|-----------|---------|-------------------|
| **Dense** | `n ≤ 12` | `snapshots[]` array of `{re, im}` clones at each column | O(1) — `Float64Array.set()` from cached snapshot |
| **Ephemeral Replay** | `n > 12` | Single mutable buffer pair, `snapshots = null` | Zero-allocation replay from step 0 via `reset()` + `next()` loop |

**Private fields** (lines 23–32): `#schedule`, `#numQubits`, `#size`, `#mode`, `#re`, `#im`, `#step`, `#snapshots`.

**Constructor** (lines 33–61): validates schedule is an array, numQubits is a positive integer. Sets `#mode` from `evaluateLimits(numQubits)`. Allocates `#re`/`#im` Float64Arrays. If dense, allocates `#snapshots = new Array(schedule.length + 1)`. Calls `this.reset()`.

**Getters** (lines 63–68): `mode`, `step`, `numQubits`, `size`, `scheduleLength`.

**`hasSnapshots()`** (lines 73–75): true only in dense mode with snapshots allocated.

**`getSnapshot(step)`** (lines 83–98): Dense mode only. Returns a **copy** (`new Float64Array(snap.re)`) to avoid exposing internal buffers. Returns null if step invalid or no snapshot cached.

**`getChangedSteps()`** (lines 105–132): Dense mode only. Compares adjacent snapshots element-wise, returns step indices where state differs. Useful for the debugger UI to highlight "active" columns.

**`reset()`** (lines 138–154): Zeroes `#re`/`#im` in place, sets `#re[0] = 1.0` (`|00…0⟩`), resets `#step = 0`. Caches initial snapshot in dense mode. **No TypedArray reallocation.**

**`next()`** (lines 160–174): Throws if already at final step. Calls `applyColumn(this.#re, this.#im, this.#numQubits, this.#schedule[this.#step])`, increments `#step`, caches snapshot in dense mode.

**`seek(targetCol)`** (lines 183–209): Clamps to `[0, scheduleLength]`.
- Dense: if snapshot cached, `this.#re.set(snap.re); this.#im.set(snap.im);` — O(1). If not yet cached, replay forward from current step via `next()`.
- Ephemeral: `reset()` then `next()` loop to target — zero heap allocations.

**`findStepWhere(predicate)`** (lines 219–236): Resets, then steps column by column calling `predicate(re, im, step)`. Returns first step where predicate is true, or -1. Zero intermediate allocations — used by breakpoint manager for predicate breakpoints.

**`verify(analyticExpectation)`** (lines 245–289): Compares trace states against curated closed-form expectations from `analytic.js`. In dense mode, exhausts the trace first (caches all snapshots), then checks each step. In ephemeral mode, only checks current step (replays via `seek` if needed). Returns `{ ok, failures[] }`.

**`currentState` getter** (lines 297–328): Returns a read-only facade with `numQubits()`, `size()`, `getRe(i)`, `getIm(i)`, `probability(i)`, `probabilities()`, `normSquared()`. Does **not** expose mutable buffers.

**`static evaluate(schedule, numQubits)`** (lines 334–340): One-shot facade — creates trace, steps to end, returns trace.

**Line-level lens:**
- Lines 183–209: `seek()` — the tiered behavior is the core innovation. Dense = O(1) snapshot restore; ephemeral = zero-allocation replay.
- Lines 138–154: `reset()` — in-place zeroing, no reallocation. This matters because `seek()` in ephemeral mode calls `reset()` repeatedly.
- Lines 219–236: `findStepWhere()` — predicate evaluated on live buffers, no snapshot copies.

#### `src/sim/_stepTraceApply.js` — per-column dispatch (61 lines)

`applyColumn(re, im, n, column)` — identical dispatch logic to `_Evaluator.js` but operating directly on `re`/`im` buffers instead of a `StateVector`. Used by `StepTrace.next()`.

This duplication is intentional: `StepTrace` works on raw buffers for performance (no `StateVector` wrapper overhead per column), while `Evaluator` works on `StateVector` for API convenience. Both delegate to the same `Kernel.*` functions and `GateRegistry.getGate`.

**Line-level lens:** Lines 11–60 — same gate dispatch as Evaluator lines 65–105. This is code that must stay in sync; any new gate added to one must be added to the other.

#### `src/sim/_stepTraceCompare.js` — comparison helpers (25 lines)

**`toleranceFor(n)`** (lines 11–13): `n ≤ 8 → 1e-12`, `n > 8 → 1e-9`. Matches CONVENTIONS.md §12 numerical tolerances.

**`compareStates(reA, imA, reB, imB, tol)`** (lines 15–25): Element-wise absolute difference check. Returns `{ ok: true }` or `{ ok: false, index, msg }` at first failure. Used by `StepTrace.verify()`.

#### `src/sim/_limits.js` — qubit ceilings (60 lines)

**Constants** (lines 17–19): `MAX_DENSE_QUBITS = 12`, `MAX_EPHEMERAL_QUBITS = 20`, `HARD_CLI_CAP = 24`.

**`isAllowed(n)`** (lines 28–30): `n >= 1 && n <= 24`. Never throws — safe for pre-allocation guards.

**`evaluate(n)`** (lines 40–59): Returns `{ mode, advisory, numQubits }`.
- `n ≤ 12` → `{ mode: 'dense' }`
- `n > 12` → `{ mode: 'ephemeral' }`
- `15 ≤ n ≤ 20` → advisory warning to `console.error`
- `n > 24` → throws `Error` (hard cap)

**Line-level lens:** Line 52: `const mode = n <= MAX_DENSE_QUBITS ? 'dense' : 'ephemeral';` — this single line determines StepTrace's storage strategy.

#### `src/sim/analytic.js` — closed-form expectations (100 lines)

Pure functions returning `{ re: Float64Array, im: Float64Array }` indexed by little-endian basis-state index. Used by `StepTrace.verify()` and by tests.

| Function | Lines | State |
|----------|-------|-------|
| `bellState()` | 19–25 | `(|00⟩ + |11⟩)/√2`: re[0] = re[3] = 1/√2 |
| `ghzState(n)` | 33–43 | `(|00…0⟩ + |11…1⟩)/√2`: re[0] = re[2^n−1] = 1/√2 |
| `qftState(n, k)` | 52–73 | QFT of basis `|k⟩`: `1/√(2^n) Σ exp(2πi·k·j/2^n) |j⟩` |
| `teleportationResource()` | 79–81 | Same as `bellState()` |
| `expectation(fn)` | 93–99 | Wraps a predicate function for `StepTrace.verify()` |

**Line-level lens:** `qftState` (lines 67–71) is the most mathematically dense:
```js
const angle = (twoPi * k * j) / denom;
re[j] = norm * Math.cos(angle);
im[j] = norm * Math.sin(angle);
```
This is the textbook QFT amplitude formula. `StepTrace.verify()` can compare a simulated QFT circuit against this at each column boundary.

### 13.3 How `sim/` connects to other modules

**Imports (what `sim/` pulls in):**
| File | Imports | From |
|------|---------|------|
| `_kernel.js` | none | (pure functions, no external imports) |
| `_Evaluator.js` | `StateVector` | `core/StateVector.js` |
| `_Evaluator.js` | `* as Kernel` | `./kernel.js` |
| `_Evaluator.js` | `getGate` | `circuit/GateRegistry.js` |
| `StepTrace.js` | `StateVector` | `core/StateVector.js` |
| `StepTrace.js` | `applyColumn` | `./stepTraceApply.js` |
| `StepTrace.js` | `toleranceFor, compareStates` | `./stepTraceCompare.js` |
| `StepTrace.js` | `evaluate as evaluateLimits` | `./limits.js` |
| `_stepTraceApply.js` | `* as Kernel` | `./kernel.js` |
| `_stepTraceApply.js` | `getGate` | `circuit/GateRegistry.js` |
| `_stepTraceCompare.js` | none | (pure) |
| `_limits.js` | none | (constants only) |
| `analytic.js` | none | (pure math) |

**`sim/` imports `core/` + `circuit/` only.** Never `gates/` — gate flat tuples come through `GateRegistry.getGate()`, which is populated by `_main.js`. Never leaves, never UI.

**Imported by (who pulls `sim/` in):**

| Module | What it uses from `sim/` |
|--------|--------------------------|
| `_main.js` | (indirectly, via Evaluator/StepTrace) |
| `debugger/` | `StepTrace` — `reset()`, `next()`, `seek()`, `findStepWhere()`, `currentState` |
| `inspector/` | `StepTrace.currentState` for purity/Bloch readouts |
| `ai/` | `StepTrace` for sparse state summaries at column boundaries |
| `cli/` | `Evaluator.evaluate` for headless `stdin→stdout` pipe |

### 13.4 The `circuit/` → `sim/` → `core/` data flow

```
Flatten.scheduleColumns()  →  ExecutionColumn[]
                                │
                                ▼
                    Evaluator.evaluate(schedule, n)
                                │
                                ▼
                          StateVector (re[], im[])
                                │
                                ▼
                         StepTrace (tiered snapshots)
                                │
                      ┌─────────┴─────────┐
                      ▼                   ▼
                 debugger/           inspector/ + ai/
               (read-only trace)   (read-only currentState)
```

### 13.5 Design decisions & rationale (concise)

1. **Bare functions + `import * as Kernel`** — Eliminates V8 inline-cache property lookups and implicit `this` receivers. TurboFan inlines inner loops into register-level scalar operations (`SOURCE_OF_TRUTH.md` §1.3 driver #2).
2. **Split `Float64Array` buffers, not `Complex[]`** — 16 bytes/amplitude vs 40–56, zero GC pressure in hot loops. Direct buffer access via `getRawRe()`/`getRawIm()`.
3. **Matrix-free pairwise update** — `O(2^n)` per gate vs `O(4^n)` Kronecker lift. Stride-`2^t` block iteration visits each disjoint pair once.
4. **Controlled/anti-controlled bit-identical pass-through** — Non-matching amplitudes are `Object.is`-identical before/after. Critical for debugger correctness (you can verify unaffected amplitudes are untouched).
5. **Two-tier StepTrace** — Dense mode (`n ≤ 12`) caches snapshots for O(1) scrubbing (~1.3 MB for 20 columns at n=12). Ephemeral mode (`n > 12`) uses single mutable buffer pair with zero-allocation replay, preventing the 5.37 GB trace OOM at n=24.
6. **No `Complex`/`Matrix` in kernels** — They exist only in `core/` for gate-authoring-time unitarity validation and differential tests.
7. **`_stepTraceApply.js` duplicates `Evaluator` dispatch** — Intentional: `StepTrace` works on raw buffers for speed; `Evaluator` works on `StateVector` for API cleanliness. Both delegate to the same `Kernel.*` functions.

### 13.6 Line-level guided tour (what to read, in order)

1. **`_kernel.js:18–46`** — `apply1QubitOp`. The canonical unrolled 2×2 update. Study lines 39-42 and compare to `core/Complex.js:44-50`.
2. **`_kernel.js:48–68`** — `applyCnot`. Permutation-based, zero multiplications. The `i < j` guard prevents double-swap.
3. **`_kernel.js:108–127`** — `applySwap`. Bit extraction via `>>> q0`, partner `i ^ mask0 ^ mask1`.
4. **`_Evaluator.js:28–110`** — `evaluate()`. Single `StateVector`, in-place mutation, gate dispatch via `GateRegistry.getGate`.
5. **`_Evaluator.js:54–63`** — Control mask construction. `controlMask` for positive controls, `antiControlMask` for anti-controls.
6. **`StepTrace.js:33–61`** — Constructor. Mode selection via `limits.evaluate()`, snapshot array allocation in dense mode.
7. **`StepTrace.js:138–154`** — `reset()`. In-place zeroing, no reallocation. The `|00…0⟩` invariant.
8. **`StepTrace.js:160–174`** — `next()`. Calls `applyColumn`, caches snapshot in dense mode.
9. **`StepTrace.js:183–209`** — `seek()`. Dense = O(1) `Float64Array.set()`; ephemeral = `reset()` + `next()` replay.
10. **`StepTrace.js:219–236`** — `findStepWhere()`. Predicate on live buffers, zero intermediate allocations.
11. **`_limits.js:40–59`** — `evaluate(n)`. The single line that picks dense vs ephemeral.
12. **`analytic.js:52–73`** — `qftState()`. The textbook QFT formula used by `verify()`.

### 13.7 Verification

| Target | Command | What a pass means |
|--------|---------|-------------------|
| All sim | `npm run test:sim` | `kernel`, `Evaluator`, `StepTrace`, `limits`, `analytic`, `stepTraceApply`, `stepTraceCompare` tests pass |
| Full suite | `npm test` | Everything passes (23 Shor tests skipped) |
| Short output | `npm test shortout` | Error identifiers + tail; full log in `.tmp/test_logs/<id>.log` |

Test files (1:1 mirror):
- `test/sim/_kernel.test.js`
- `test/sim/_Evaluator.test.js`
- `test/sim/StepTrace.test.js`
- `test/sim/_limits.test.js`
- `test/sim/analytic.test.js`
- `test/sim/_stepTraceApply.test.js`
- `test/sim/_stepTraceCompare.test.js`

Before claiming `sim/` is understood: run `npm run test:sim`, confirm `git status`/`git diff` show only intended changes, and confirm no test asserts a hardcoded non-constant value.

### 13.8 Common pitfalls / gotchas

- **`StepTrace` and `Evaluator` have duplicated gate dispatch** (`_stepTraceApply.js` vs `_Evaluator.js` lines 65–105). If you add a new gate type, you must update both. This is a known coupling point.
- **`apply1QubitOp` uses `i0 | halfBlock` for the partner index**, not `i0 ^ halfBlock`. They're equivalent when bit `t` of `i0` is 0 (which is guaranteed by the inner loop range), but `|` is slightly faster.
- **Non-matching control amplitudes are bit-identical** — `Object.is(before, after) === true`. Tests may check this; don't accidentally rewrite non-matching entries.
- **`seek()` in ephemeral mode calls `reset()` then replays from 0** — this is O(targetCol) but zero-allocation. Don't call `seek()` in a tight loop for large traces in ephemeral mode.
- **`getSnapshot()` returns copies** — modifying the returned `Float64Array` does not affect internal state.
- **`verify()` in dense mode exhausts the trace first** — calls `next()` until the end, then checks all cached snapshots. In ephemeral mode, only the current step is checkable.

---

## 14. Module Deep Dive #4 — `src/measurement/` (Non-Unitary Collapse + Shot Sampling)

**Position in stack:** A sibling of `sim/` in the engine layer (CONVENTIONS.md §3 calls `measurement/` a "fluid seam" with `sim/`). Sits above `core/` (state container). Consumes `StateVector` buffers, performs non-unitary collapse. **Imports `core/` + `circuit/` only — DOM-free, runs in bare Node.js.**

**Files (1):**
- `_measurement.js` (94 lines) — `collapse(state)` + `sampleHistogram(state, shots)`

**No separate class** — both are bare module functions, matching the `camelCase.js` bare-function convention.

### 14.1 Module mission

`measurement/` answers: *How does SimQC handle measurement, which is fundamentally non-unitary?*

Measurement collapses the superposition into a single basis state according to the Born rule. Because it is non-unitary, it **must never be a gate in `gates/`** — it lives as its own module. This is CONVENTIONS.md §8: "Measurement is a non-unitary module in `measurement/`, **never** a gate in `gates/`."

**Two operations:**
1. **Single-shot collapse** — draw one basis index `i` with probability `P(i) = re[i]² + im[i]²`, then mutate the state in place to `|i⟩`.
2. **Repeated-shot histogram** — clone once, draw `S` independent samples from the pre-collapse distribution, return a frequency histogram.

### 14.2 File-by-file breakdown

#### `src/measurement/_measurement.js` (94 lines)

**`collapse(state) → number`** (lines 22–53):

```
Line 23-25:  Type guard — state must be a StateVector instance
Line 26:     const probs = state.probabilities();   // Float64Array of |α_i|²
Line 27-28:  const size = probs.length;           // 2^n
Lines 29-39: Inverse-transform sampling:
             r = Math.random() in [0,1)
             Walk the CDF (running sum of probs), pick first i where r < acc
             Fallback: chosen = size - 1 (handles floating-point roundoff where acc never quite reaches 1.0)
Lines 41-51: In-place collapse:
             re[chosen] = 1.0, im[chosen] = 0.0
             all other re[i] = 0.0, im[i] = 0.0
Line 52:     return chosen;
```

**Key characteristics:**
- Uses `state.probabilities()` (allocates a fresh `Float64Array(size)`) — this is a read outside the hot execution loop, so allocation is acceptable here.
- Inverse-transform sampling: accumulates `probs[i]` until the running total exceeds a random `r`. The fallback `chosen = size - 1` guards against floating-point drift where the final CDF value is slightly below 1.0.
- **In-place mutation** of `re[]`/`im[]` via `getRawRe()`/`getRawIm()`. After collapse, the state is a pure basis state `|chosen⟩`.
- Returns the collapsed basis index `chosen` — the caller knows which outcome occurred.

**Line-level lens:** Lines 43-51 are the collapse itself. Note it writes `0.0` to every non-chosen entry — not just "leave them alone." This is important because after measurement, the state must be exactly `|chosen⟩` with zero amplitude elsewhere.

**`sampleHistogram(state, shots) → Map<number, number>`** (lines 63–93):

```
Line 67-69:  Type guard + shots must be positive integer
Line 70:     const probs = state.probabilities();
Line 71:     const size = probs.length;
Line 72:     const hist = new Map();   // basis index -> count
Lines 75-80: Build CDF once (Float64Array), reuse for all shots
Lines 82-92: For each shot:
             r = Math.random()
             Walk CDF, pick first i where r < cdf[i]
             hist.set(chosen, count + 1)
Line 93:     return hist;
```

**Key characteristics:**
- **Clones implicitly** — reads `state.probabilities()` but does **not** mutate the input state. Each shot samples from the same pre-collapse distribution. This matches CONVENTIONS.md §8: "Call `state.clone()` once prior to measurement and draw S independent samples from the pre-collapse distribution." Here, since we never mutate `state`, the "clone once" is implicit — the original state is preserved.
- Builds the CDF once (`Float64Array(size)`), reuses it for all `shots` iterations — O(size + shots×size) total, but the CDF construction is amortized.
- Returns a `Map<number, number>` — basis index → hit count. The UI can convert these to big-endian ket labels for display.

**Line-level lens:** Lines 85-90 are the per-shot sampling loop. Note `chosen` defaults to `size - 1` (line 84) as the same floating-point fallback as `collapse`.

### 14.3 Mathematical foundations

**Born rule**
For state `|ψ⟩ = Σ α_i |i⟩`, the probability of measuring basis state `|i⟩` is:
```
P(i) = |α_i|² = re[i]² + im[i]²
```
The CDF is `F(k) = Σ_{i=0}^{k} P(i)`. Inverse-transform sampling draws `r ~ Uniform[0,1)` and returns the smallest `k` where `F(k) ≥ r`.

**Collapse (projection postulate)**
After measuring outcome `i`, the state collapses to `|i⟩`:
```
re[j] = 1.0 if j == i else 0.0
im[j] = 0.0 for all j
```
This is non-unitary — it cannot be represented as a gate matrix applied to the state vector. Hence it lives outside `gates/`.

**Repeated shots**
`sampleHistogram` does **not** collapse between shots. It draws `S` independent samples from the same distribution. This matches quantum hardware behavior where you prepare the same state `S` times and measure each copy. The empirical frequencies converge to the Born probabilities as `S → ∞`.

### 14.4 How `measurement/` connects to other modules

**Imports (what `measurement/` pulls in):**
| Import | From | Purpose |
|--------|------|---------|
| `StateVector` | `core/StateVector.js` | `probabilities()`, `getRawRe()`, `getRawIm()`, `instanceof` check |

**`measurement/` imports `core/` only.** It does not import `circuit/` directly (though `StateVector` is the circuit's runtime state). No `sim/`, no `gates/`, no leaves, no UI, no DOM.

**Imported by (who pulls `measurement/` in):**

| Module | What it uses |
|--------|--------------|
| `sim/` | Not directly — `sim/` is unitary only; measurement is separate |
| `inspector/` | `sampleHistogram` for the shot-histogram readout tab |
| `ui/` views | `collapse` / `sampleHistogram` for measurement UI actions |
| `algorithms/` | May use measurement for algorithms that end in measurement (e.g., teleportation) |
| `cli/` | Headless measurement output via the JSON pipe |

**Dependency direction:** `core/` → `measurement/` → leaves/UI. `measurement/` is a leaf consumer of `core/` state.

### 14.5 The `sim/` vs `measurement/` boundary

This is a critical architectural distinction:

| | `sim/` (unitary) | `measurement/` (non-unitary) |
|---|---|---|
| Operations | Gates (`H`, `X`, `CNOT`, etc.) | Collapse, histogram sampling |
| State mutation | Linear, reversible, norm-preserving | Projection, irreversible, norm-resetting to basis |
| Representation | Kernel functions on `re[]`/`im[]` | Born-rule sampling + in-place basis collapse |
| Can be a `Gate`? | Yes | **No** — explicitly forbidden |

`sim/kernel.js` applies gates via `apply1QubitOp`, `applyCnot`, etc. — all unitary, all preserve `normSquared() = 1.0`. `measurement/collapse` breaks unitarity by zeroing out all but one amplitude. This is why measurement is **never** dispatched through `Evaluator`'s gateId switch or `_stepTraceApply.js`.

### 14.6 Design decisions & rationale (concise)

1. **Measurement is a module, not a gate** — Non-unitary operations cannot be composed into the unitary gate schedule. Keeping it separate prevents the simulation core from mixing unitary and non-unitary semantics.
2. **In-place collapse** — `re[chosen] = 1.0`, all others `0.0`. After collapse, `normSquared() = 1.0` trivially (it's a basis state).
3. **CDF built once for histogram** — `sampleHistogram` constructs the cumulative distribution once, then reuses it for all shots. This is more efficient than calling `state.probabilities()` per shot.
4. **Fallback `chosen = size - 1`** — Floating-point roundoff can make the final CDF value slightly less than 1.0, so `r` might never satisfy `r < acc`. The fallback guarantees a valid index is always returned.
5. **No state mutation in `sampleHistogram`** — The input `StateVector` is preserved. Each shot samples independently from the same distribution. This matches the "prepare and measure S times" experimental model.
6. **Uses `Math.random()`** — Deterministic testing requires seeding or mocking; tests likely override `Math.random` or use fixed seeds. (Check `test/measurement/_measurement.test.js` for how this is handled.)

### 14.7 Line-level guided tour (what to read, in order)

1. **`_measurement.js:22–53`** — `collapse()`. Study the inverse-transform sampling (lines 30-39) and the in-place zeroing (lines 43-51).
2. **`_measurement.js:26`** — `state.probabilities()`. The Born rule: `re[i]² + im[i]²`.
3. **`_measurement.js:63–93`** — `sampleHistogram()`. CDF built once (lines 75-80), per-shot sampling loop (lines 82-92).
4. **`_measurement.js:84`** — `chosen = size - 1` fallback. Floating-point safety net.
5. **Compare `collapse()` line 44-46** (`re[i] = 1.0; im[i] = 0.0`) with `StateVector` constructor line 12 (`this.#re[0] = 1.0`) — both set the `|0...0⟩`-style basis state, but `collapse` can set any basis index.

### 14.8 Verification

| Target | Command | What a pass means |
|--------|---------|-------------------|
| Measurement | `npm run test:measurement` | `collapse` and `sampleHistogram` tests pass |
| Full suite | `npm test` | Everything passes (23 Shor tests skipped) |
| Short output | `npm test shortout` | Error identifiers + tail; full log in `.tmp/test_logs/<id>.log` |

Test file:
- `test/measurement/_measurement.test.js`

Before claiming `measurement/` is understood: run `npm run test:measurement`, confirm `git status`/`git diff` show only intended changes, and confirm no test asserts a hardcoded non-constant value (e.g., a specific random outcome — measurement is probabilistic, so tests must use statistical tolerances or seeded randomness).

### 14.9 Common pitfalls / gotchas

- **`collapse()` mutates the input `StateVector` in place** — after calling `collapse`, the original superposition is gone. If you need the pre-measurement state for further simulation, clone first (`state.clone()`).
- **`sampleHistogram()` does NOT mutate** — it reads probabilities and samples, leaving `state` intact. Don't clone before calling it (the clone is implicit).
- **Measurement is probabilistic** — tests can't assert exact outcomes. They should check statistical properties (e.g., histogram sums to `shots`, distribution approximates Born probabilities within tolerance) or mock `Math.random`.
- **The CDF fallback matters** — if `Math.random()` returns exactly `1.0` (extremely unlikely but possible in some engines), or if floating-point drift makes the final CDF `< 1.0`, the `size - 1` fallback prevents returning `undefined`.
- **`collapse()` writes `0.0` to all non-chosen entries** — don't optimize by "leaving unchanged"; the post-measurement state must be exactly a basis state.

---

## 15. Module Deep Dive #5 — `src/algorithms/` (Canonical Algorithm Builders)

**Position in stack:** A consumer layer above `circuit/` and `sim/`. Builds concrete quantum circuits (Deutsch–Jozsa, Grover, QFT, Shor) using `Gate`, `GateColumn`, `Circuit`. Does **not** execute — it returns `Circuit` objects that `sim/Evaluator` or `sim/StepTrace` run. **Imports `core/` + `circuit/` only — DOM-free.**

**Files (4):**
- `_dj.js` (53 lines) — Deutsch–Jozsa circuit builder
- `grover.js` (97 lines) — Grover's search circuit builder
- `qft.js` (69 lines) — Quantum Fourier Transform circuit builder
- `shor.js` (245 lines) — Shor's order-finding circuit builder + classical number theory helpers

**All four are bare-function modules** (`camelCase.js` convention — `export function deutschJozsa(...)`, etc.). No classes.

### 15.1 Module mission

`algorithms/` answers: *How are canonical quantum algorithms constructed as SimQC circuits?*

It is the **algorithm layer**: it takes the primitive building blocks from `circuit/` (`Gate`, `GateColumn`, `Circuit`) and assembles them into known quantum algorithms. The output is a `Circuit` — passive, immutable data — that gets flattened by `circuit/Flatten.js` and executed by `sim/Evaluator.js` or `sim/StepTrace.js`.

**Tier placement** (from `SOURCE_OF_TRUTH.md` §5.2):
- Tier 3 / "Might-Do / Algorithm Helper Tier" — these are planned standard extensions built as needed to streamline implementing the canonical algorithms.

Each algorithm builder validates inputs, constructs columns of gates, and returns `new Circuit({ numQubits, columns })`.

### 15.2 File-by-file breakdown

#### `src/algorithms/_dj.js` — Deutsch–Jozsa (53 lines)

**`deutschJozsa(n, oracleGates) → Circuit`** (lines 20–52):

Builds the standard DJ circuit on `n+1` qubits (`n` input + 1 ancilla):

```
Column 1:   H on all n input qubits (rows 0..n-1)
Column 2:   X on ancilla (row n)
Column 3:   H on ancilla (row n)     → ancilla is now |-> 
Column 4:   oracleGates (caller-supplied, acts on all n+1 qubits)
Column 5:   H on all n input qubits
```

```
Lines 41-43:  initGates = [H(0), H(1), ..., H(n-1)] → one column
Line 44:      X(n) → one column
Line 45:      H(n) → one column
Line 47:      oracleGates → one column (caller provides the oracle implementation)
Lines 49-51:  finalGates = [H(0), ..., H(n-1)] → one column
Line 52:      return new Circuit({ numQubits: n + 1, columns })
```

**Algorithm logic:** After H^⊗n on inputs and X·H on ancilla, the state is `|+⟩^⊗n ⊗ |-⟩`. The oracle applies a phase kickback. Final H^⊗n on inputs interferes: measuring all-zeros means the oracle is constant; any other result means balanced.

**Validation:** `n` must be positive integer; `oracleGates` must be array of `Gate` instances.

#### `src/algorithms/grover.js` — Grover's Search (97 lines)

**`grover(n, oracleGates, diffusionGates, iterations) → Circuit`** (lines 53–96):

Builds Grover's algorithm: `H^⊗n`, then `iterations` rounds of `(oracle, diffusion)`.

**Helper functions:**

| Function | Lines | Purpose |
|----------|-------|---------|
| `gateRows(gate)` | 12–21 | Collects all qubit rows touched by a gate (target, target2, control rows) |
| `packColumns(gates)` | 23–51 | Packs a flat gate list into columns, enforcing intra-column row-disjointness (same invariant as `GateColumn`) |

**`packColumns` algorithm (lines 23–51):**
- Walks gates left to right
- If a gate shares any row with the current column, starts a new column
- Each column's gates have mutually disjoint rows
- This is the same disjointness invariant that `GateColumn` constructor enforces — `packColumns` ensures it *before* gates reach `GateColumn`

**Circuit structure (lines 77–94):**
```
Column 1:   H on all n qubits (rows 0..n-1)
Then `iterations` rounds of:
  - oracleColumns (packed from oracleGates)
  - diffusionColumns (packed from diffusionGates)
```

**Algorithm logic:** Each Grover iteration amplifies the amplitude of the marked state via oracle (phase flip) + diffusion (inversion about the mean). After `~π/4·√(2^n)` iterations, measuring gives the marked item with high probability.

**Validation:** `n` positive integer; `oracleGates` and `diffusionGates` arrays of `Gate`; `iterations` non-negative integer.

#### `src/algorithms/qft.js` — Quantum Fourier Transform (69 lines)

**`qft(n) → Circuit`** (lines 33–68):

Builds QFT on `n` qubits (little-endian: row 0 = LSB):

```
for q = n-1 down to 0:
  H(q)
  for m = 0 to q-1:
    Cu1(2π / 2^(q-m+1)) with control m, target q

SWAP(j, n-1-j) for j = 0..floor((n-1)/2)   // reverse qubit order
```

```
Line 25:   TAU = 2 * Math.PI
Line 43:   const angle = TAU / (1 << (q - m + 1));   // Cu1 rotation angle
Line 60-66: SWAPs to reverse qubit order
```

**Algorithm logic:** QFT maps `|k⟩ → 1/√(2^n) Σ_j exp(2πi·k·j/2^n) |j⟩`. This matches `src/sim/analytic.js` `qftState(n, k)` (line 52-73), which `StepTrace.verify()` can compare against.

The Cu1 rotations are controlled phase gates: `diag(1, 1, 1, exp(i·angle))`. The SWAPs at the end reverse the bit order (QFT naturally produces reversed output in little-endian convention).

**Validation:** `n` positive integer.

#### `src/algorithms/shor.js` — Shor's Order-Finding (245 lines)

The most complex algorithm builder. Shor's algorithm factors `N` by finding the order `r` of `a` mod `N` (smallest `r > 0` where `a^r ≡ 1 mod N`).

**Structure:**
1. Classical number theory helpers (lines 17–43)
2. Gate factories (lines 47–51)
3. Column packing (lines 55–70)
4. Multi-controlled X decomposition (lines 74–86)
5. Value detection (lines 91–102)
6. Controlled permutation via cycle decomposition (lines 110–144)
7. Modular multiplication permutation (lines 148–160)
8. Inverse QFT (lines 164–181)
9. Main builder `shor(N, a, options)` (lines 186–245)

**Classical helpers** (lines 17–43):

| Function | Lines | Purpose |
|----------|-------|---------|
| `gcd(a, b)` | 17–23 | Euclidean algorithm |
| `modExp(base, exp, N)` | 25–33 | Modular exponentiation (square-and-multiply) |
| `findOrder(a, N)` | 35–43 | Classical order finding (for verification) |

**Gate factories** (lines 47–51):

| Function | Lines | Purpose |
|----------|-------|---------|
| `xGate(t)` | 47 | X gate on row `t` |
| `hGate(t)` | 48 | H gate on row `t` |
| `toffoliGate(c0, c1, t)` | 49–51 | Toffoli with controls `c0`, `c1`, target `t` |

**`packColumns(items)`** (lines 55–70):

Same pattern as grover's `packColumns` but operates on `{ gate, rows }` items. Enforces intra-column row-disjointness.

**`mcxGates(controls, target, anc)`** (lines 74–86):

Decomposes a multi-controlled X into Toffoli gates using clean ancillae. For `k` controls:
- `k=0`: X(target)
- `k=1`: CNOT(control, target)
- `k=2`: Toffoli(c0, c1, target)
- `k>2`: Recursive Toffoli decomposition using ancillae (standard construction)

**`detectValueGates(reg, v, flag, mcxAnc, control)`** (lines 91–102):

Detects if `reg == v` AND optional control, writing to `flag`. Uses anti-controls (X gates before/after) for bits of `v` that are 0. Builds controls from all reg rows (plus optional control), then applies `mcxGates` to set `flag`.

**`cPermuteGates(control, reg, perm, flag1, flag2, mcxAnc)`** (lines 110–144):

Implements a **controlled permutation** on `reg` according to permutation `perm`. Decomposes `perm` into cycles, then each cycle into transpositions (swap pairs). For each transposition `(i, j)`:
1. Detect `reg == i` → `flag1`, `reg == j` → `flag2` (both controlled by `control`)
2. Apply CNOTs on differing bits, controlled by `flag1` and `flag2` (effectively swaps when either flag is set)
3. Uncompute: re-detect to reset flags to 0

The comment on line 106 explains: "Transpositions applied in REVERSE order so the composed permutation matches `perm`."

**`buildModMultPerm(m, N, n)`** (lines 148–160):

Builds the permutation for modular multiplication `y → (m·y) mod N` on `n` bits:
- For `y < N`: `perm[y] = (m·y) % N` (bijective since `gcd(m,N)=1`)
- For `y >= N`: fill with unused values to make a full permutation on `2^n` states

**`iqftGates(reg)`** (lines 164–181):

Inverse QFT on register `reg`:
1. SWAPs first (inverse of forward QFT's trailing swaps)
2. Inverse rotations (negative angles) then H, ascending `i`

**Main builder `shor(N, a, options)`** (lines 186–245):

```
Lines 187-195: Validate N (odd composite >= 3), a (1 < a < N), gcd(a,N)=1
Line 196:      t = 2 * ceil(log2(N))   // count qubits (precision)
Line 200:      n = ceil(log2(N))       // work register qubits (2^n >= N)
Lines 202-212: Allocate qubit rows:
               count = [0..t-1]         (phase estimation register)
               work = [t..t+n-1]        (work register, starts |1>)
               flag1, flag2             (detection flags)
               mcxAnc                   (ancillae for multi-controlled X)
Line 217:      X(work[0])              // initialize work to |1⟩
Lines 220-221: H on all count qubits
Lines 223-233: For j = 0..t-1:
               multiplier = a^(2^j) mod N
               perm = buildModMultPerm(multiplier, N, n)
               permGates = cPermuteGates(count[j], work, perm, ...)
               Add all permGates to items
Lines 236-241: iqftGates(count)       // inverse QFT on count register
Line 243:      columns = packColumns(items)
Line 244:      return new Circuit({ numQubits, columns })
```

**Qubit allocation** (lines 202-212): The total register layout:
- `count` register: rows `0` to `t-1` (phase estimation)
- `work` register: rows `t` to `t+n-1` (starts |1⟩)
- `flag1`: row `t+n`
- `flag2`: row `t+n+1`
- `mcxAnc`: rows `t+n+2` onward (count = max(0, n-1))
- Total: `numQubits = t + n + 2 + max(0, n-1)`

### 15.3 How `algorithms/` connects to other modules

**Imports (what `algorithms/` pulls in):**
| File | Imports | From |
|------|---------|------|
| `_dj.js` | `Gate`, `GateColumn`, `Circuit` | `circuit/` |
| `grover.js` | `Gate`, `GateColumn`, `Circuit` | `circuit/` |
| `qft.js` | `Gate`, `GateColumn`, `Circuit` | `circuit/` |
| `shor.js` | `Gate`, `GateColumn`, `Circuit` | `circuit/` |

**All algorithms import `circuit/` only.** No `core/`, no `sim/`, no `gates/`, no leaves, no UI, no DOM. They produce `Circuit` data — nothing more.

**Imported by (who pulls `algorithms/` in):**

| Module | What it uses |
|--------|--------------|
| `_main.js` | (planned — algorithm builders exposed for UI) |
| `sim/` | `Evaluator.evaluate(circuit.flattened)` — runs the algorithm |
| `ui/` views | Renders algorithm circuits in the editor |
| `test/algorithms/` | Verifies against theoretical distributions |

**Dependency direction:** `circuit/` → `algorithms/` → `sim/` (execution). `algorithms/` is a pure producer of `Circuit` data.

### 15.4 The `algorithms/` → `circuit/` → `sim/` pipeline

```
_dj.js / grover.js / qft.js / shor.js
                                │
                                ▼
                          Circuit (immutable columns)
                                │
                                ▼
                    Flatten.flattenCircuit() → Instruction[]
                                │
                                ▼
                    Flatten.scheduleColumns() → ExecutionColumn[]
                                │
                                ▼
                    Evaluator.evaluate(schedule, n) → StateVector
                                │
                                ▼
                         StepTrace (tiered, debuggable)
```

Each algorithm's `Circuit` output flows through the same pipeline as any user-built circuit. The algorithm builders are just convenience functions that construct known gate sequences.

### 15.5 Design decisions & rationale (concise)

1. **Algorithms return `Circuit`, not `StateVector`** — Separation of construction from execution. The same `Circuit` can be simulated, visualized, serialized, or stepped through `StepTrace`.
2. **`packColumns` enforces row-disjointness** — Both `grover.js` and `shor.js` implement their own `packColumns` to ensure gates in a column don't share qubit rows, matching `GateColumn`'s constructor invariant. This prevents runtime errors in `GateColumn` construction.
3. **`shor.js` is self-contained** — Includes classical number theory (`gcd`, `modExp`, `findOrder`) because SimQC has zero external dependencies. These are classical pre/post-processing, not quantum gates.
4. **`qft.js` matches `analytic.js`** — The QFT circuit built by `qft.js` produces states matching `analytic.qftState(n, k)`, enabling `StepTrace.verify()` to validate the simulation end-to-end.
5. **No `Measurement` gates** — Algorithm builders construct unitary circuits only. Measurement (if needed for an algorithm like teleportation) is handled by `measurement/` separately.
6. **`shor.js` uses controlled permutations, not modular multiplication gates** — Modular multiplication `y → (m·y) mod N` is implemented as a permutation of basis states (cycle decomposition → transpositions → CNOTs), not as a single large matrix. This keeps it compatible with `sim/kernel.js`'s pairwise update model.

### 15.6 Line-level guided tour (what to read, in order)

1. **`_dj.js:39–52`** — DJ circuit construction. 5 columns: H^⊗n, X(ancilla), H(ancilla), oracle, H^⊗n.
2. **`grover.js:23–51`** — `packColumns()`. The row-disjointness packing algorithm shared with `shor.js`.
3. **`grover.js:77–94`** — Grover circuit: init H^⊗n, then `iterations` rounds of oracle + diffusion.
4. **`qft.js:40–57`** — QFT construction loop. H(q) then controlled Cu1 rotations for m < q.
5. **`qft.js:60–66`** — SWAPs to reverse qubit order.
6. **`shor.js:17–43`** — Classical helpers: `gcd`, `modExp`, `findOrder`.
7. **`shor.js:74–86`** — `mcxGates()`. Multi-controlled X decomposition into Toffolis.
8. **`shor.js:110–144`** — `cPermuteGates()`. Controlled permutation via cycle decomposition into transpositions.
9. **`shor.js:148–160`** — `buildModMultPerm()`. Permutation for modular multiplication.
10. **`shor.js:186–244`** — `shor()`. Main builder: qubit allocation, init |1⟩, H^⊗t, controlled-U^(2^j) for each j, inverse QFT, pack columns.
11. **`shor.js:164–181`** — `iqftGates()`. Inverse QFT (swaps first, then inverse rotations + H).

### 15.7 Verification

| Target | Command | What a pass means |
|--------|---------|-------------------|
| All algorithms | `npm run test:algorithms` | `dj`, `grover`, `qft` tests pass; `shor` tests skipped by default |
| Shor (explicit) | `WITH_SHOR=1 npm test` | Runs shor tests (~4–5 min; only if `src/algorithms` changed or explicitly requested) |
| Full suite | `npm test` | Everything passes (23 Shor tests skipped by default) |
| Short output | `npm test shortout` | Error identifiers + tail; full log in `.tmp/test_logs/<id>.log` |

Test files (1:1 mirror):
- `test/algorithms/_dj.test.js`
- `test/algorithms/grover.test.js`
- `test/algorithms/qft.test.js`
- `test/algorithms/shor.test.js` (skipped by default)

**Important:** Per `CONVENTIONS.md` §12 and `AGENTS.md` Info: Shor's tests are skipped by default. Run `WITH_SHOR=1 npm test` only if `src/algorithms/shor.js` changed or explicitly requested (~4–5 minutes).

Before claiming `algorithms/` is understood: run `npm run test:algorithms` (and `WITH_SHOR=1 npm test` if Shor changed), confirm `git status`/`git diff` show only intended changes.

### 15.8 Common pitfalls / gotchas

- **`grover.js` and `shor.js` each have their own `packColumns`** — Not shared. If you fix a bug in one, check the other. `_dj.js` and `qft.js` don't need `packColumns` because each column already has disjoint rows by construction.
- **`shor.js` qubit allocation is tight** — `count`, `work`, `flag1`, `flag2`, `mcxAnc` are allocated sequentially. The total `numQubits` can be large (t + n + 2 + n-1 ≈ 2t + 2n). Tests use small `N` to keep simulation feasible.
- **`shor.js` tests are skipped by default** — Don't be surprised if `npm test` passes without running shor tests. Use `WITH_SHOR=1 npm test` to include them.
- **Algorithm builders don't validate gate compatibility** — `deutschJozsa(n, oracleGates)` trusts that `oracleGates` acts correctly on `n+1` qubits. Invalid oracles produce invalid circuits, not errors.
- **`qft.js` uses `Cu1`** — This gate must be registered in `GateRegistry` by `_main.js` for execution. `Cu1` is registered in `src/_main.js:65` as `registerParameterizedGate('Cu1', Cu1)`.
- **The QFT SWAPs are necessary** — Without them, the output is bit-reversed. `qftState(n, k)` in `analytic.js` accounts for this convention.

---

*End of guide. Keep this file with the repo; it is intended to be handed to another agent as the single starting document for understanding SimQC.*
