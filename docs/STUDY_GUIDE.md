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
cat src/main.js           # application bootstrap & sole importer of gates/ + leaves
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
main.js  (sole importer of gates/ and discardable leaves)
   |
   +--> gates/              (imported ONLY by main.js; injected into circuit/)
   +--> debugger/           (leaf; imported ONLY by main.js)
   +--> inspector/          (leaf; imported ONLY by main.js)
   +--> ai/                 (leaf; imported ONLY by main.js; built last)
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
| M0 | CLI contract | bare Node | `stdin` canonical v1 JSON → `stdout` state vector; `stderr` only for diagnostics | — | `main.js` (browser entry) |
| M1 | `src/core/` | Node + browser | Pure math primitives + split-buffer state vector | internal `core/` only | `circuit/`, `sim/`, `measurement/` |
| M2 | `src/circuit/` | Node + browser | Passive immutable data model + serialization + flattening | `core/` + internal `circuit/` | `sim/`, `measurement/`, `main.js` |
| M3 | `src/sim/` | Node + browser | Hot-path kernels, column evaluator, tiered StepTrace, limits | `core/`, `circuit/` | `main.js`, leaves |
| M4 | `src/measurement/` | Node + browser | Non-unitary collapse + shot sampling | `core/`, `circuit/` | `sim/`, leaves |
| M5 | `src/gates/` | Node + browser | Gate catalog (flat tuples + rotation builders) | `core/`, `circuit/` | `main.js` ONLY |
| M6 | `src/algorithms/` | Node + browser | Canonical algorithm builders (DJ, Grover, QFT, Shor) | `core/`, `circuit/` | `main.js` |
| M7 | `src/state/` | Node + browser | Undo/redo history over immutable `Circuit` refs | internal | `main.js`, UI |
| M8 | `src/canvas/`, `src/editor/`, `src/ui/` | browser | VS Code-style IDE shell, grid, drag-and-drop, theme | — (DOM) | `main.js` |
| M9 | `src/debugger/` | browser | Stepwise playback, breakpoints, timeline (leaf) | `core/`, `circuit/`, `sim/` | `main.js` ONLY |
| M10 | `src/inspector/` | browser | Amplitudes, histogram, purity row-glow, Bloch spheres (leaf) | `core/`, `circuit/`, `sim/` | `main.js` ONLY |
| M11 | `src/ai/` | browser | Explainer, I/O analyzer, builder, SHA-256 cache (leaf, built last) | `core/`, `circuit/`, `sim/` | `main.js` ONLY |

**Load-bearing invariant:** `StepTrace` is produced by `sim/` and owned by no feature. Zero import edges exist between `debugger/`, `inspector/`, and `ai/`. `rm -rf` on any leaf folder leaves the core and all other leaves operational (at most a 2-line diff in `main.js`).

---

## 3. Module-by-module reading guide

### M0 — CLI pipe contract (`cli/cli.js`, `src/main.js`)

**What it is:** The headless runner that proves the engine is DOM-free. Reads canonical v1 JSON from `stdin`, writes deterministic JSON state-vector output to `stdout`; all diagnostics go to `stderr`.

**Read this first:** the `stdin` → `stdout` wiring and the JSON schema it expects (`format`, `version`, `bitOrder`, `numQubits`, `columns`).

**Line-level lens:** confirm stdout never carries warnings; confirm the runner instantiates `StateVector`, runs `Evaluator.evaluate` (or `StepTrace`), and serializes `re[]`/`im[]` to JSON.

**Verify:** `npm test` (full suite) — the CLI is exercised through `test/cross-validation/` and `test/differential.test.js`.

---

### M1 — `src/core/` — pure math & state memory (L1)

Files: `Complex.js`, `Matrix.js`, `SparseSummary.js`, `StateVector.js`.

**What it is:** The mathematical foundation. Knows nothing about circuits, gates, columns, or UI. This is where you learn the *data representation* of quantum state.

**Read this first:**
1. `src/core/StateVector.js` — the split-buffer layout (`#re`, `#im` private `Float64Array`s), `re[0] = 1.0` init invariant, `getRe`/`getIm`/`probability`/`probabilities`/`normSquared`/`clone`/`getRawRe`/`getRawIm`.
2. `src/core/Complex.js` — complex add/mul/conjugate/modulus; used only at gate-definition time and in the `O(4^n)` differential reference, never in hot loops.
3. `src/core/Matrix.js` — general `N×N` ops + Kronecker `tensorProduct`; used only at definition time and in differential tests (`n ≤ 6`), never in execution.
4. `src/core/SparseSummary.js` — top-k sparse state summarizer for AI prompts (never full `2^n` vectors).

**How it connects:** Imported by `circuit/` (via `Gate`/`GateColumn` flat tuples), `sim/` (kernels read `re`/`im` directly), `measurement/` (collapse reads `re`/`im`), and leaves (read-only state access).

**Line-level lens:** In `StateVector.js`, note `set(i, re, im)` rejects non-numbers; `clone()` uses `getRawRe().set(...)` (zero-allocation TypedArray copy); there is **no** `get()` returning a `Complex` object — that is forbidden in hot paths.

**Verify:** `npm run test:core`

---

### M2 — `src/circuit/` — passive data model (L2)

Files: `Gate.js` (if present), `GateColumn.js`, `Circuit.js`, `SubCircuit.js`, `GateRegistry.js`, `Flatten.js`, `Serializer.js`, `URLCodec.js`, `Ascii.js`.

**What it is:** Pure data and structural transforms. Never executes a gate. Never imports `gates/`. The boundary is enforced by `GateRegistry` injection from `main.js`.

**Read this first:**
1. `src/circuit/Circuit.js` — immutable grid of columns (`column 0` applied first; composite `U = U_k … U_1 U_0`), `numQubits`, `withRows`, `withColumnAt`, `tidy`, `isEqualTo`.
2. `src/circuit/GateColumn.js` — a column of `Gate` objects; disjointness rules within a column.
3. `src/circuit/Gate.js` — passive frozen record `{ id, flatTuple, rowSpan }`; no drawer, no click handler, no `renderType`.
4. `src/circuit/GateRegistry.js` — `registerFixedGate(name, flatTuple)`, `registerParameterizedGate(name, fn)`, `seal()`; frozen after seal; looked up by `getGate`/`getFixedGate`/`getParameterizedGate`.
5. `src/circuit/Serializer.js` — `toJson(circuit)` / `fromJson(text)` for canonical v1 JSON (`format`, `version`, `bitOrder: "little-endian"`, `numQubits`, `columns`).
6. `src/circuit/Flatten.js` — `flattenCircuit(circuit) → Instruction[]` (canonical 1D, deterministic key order) and `scheduleColumns(instructions) → ExecutionColumn[]` (2D projection for execution).

**How it connects:** `sim/` and `measurement/` consume `Circuit`/`Instruction[]`/`ExecutionColumn[]`. `main.js` registers gate tuples into `GateRegistry`, breaking the `circuit/` → `gates/` cycle.

**Line-level lens:** In `Serializer.js`, note strict validation throws on any deviation from the schema; gates are registered string IDs, never inline matrices; angles use `"thetaRad"` in radians. In `Flatten.js`, note the exact `Instruction` key order (`gateId`, `target`, `controls`, `thetaRad`, `column`, `virtualColumn`, `subcircuit`) — this order matters for AI prompt grounding and `SHA-256` cache keys.

**Verify:** `npm run test:circuit`

---

### M3 — `src/sim/` — execution engine (L3)

Files: `kernel.js`, `Evaluator.js`, `StepTrace.js`, `step-trace-apply.js`, `step-trace-compare.js`, `limits.js`, `analytic.js`.

**What it is:** The hot-path simulation. Matrix-free pairwise updates over split `Float64Array` buffers (`re[]`, `im[]`). This is the performance-critical heart.

**Read this first:**
1. `src/sim/kernel.js` — bare module functions (never static methods). `apply1QubitOp` (unrolled 2×2 scalar complex update over flat 8-tuple `g = [g00re,g00im,g01re,g01im,g10re,g10im,g11re,g11im]`), stride-`2^t` block iteration (`halfBlock = 1 << target`, `fullBlock = 2 << target`), `applyCnot`/`applyCz` index swaps, bit-identical pass-through for non-matching controls (`Object.is(before, after) === true`), disjointness assertions.
2. `src/sim/Evaluator.js` — `evaluate(schedule, numQubits) → StateVector`; single-buffer execution, zero intermediate allocations, resolves gate IDs via `GateRegistry.getGate`.
3. `src/sim/StepTrace.js` — tiered trace: Dense Mode (`n ≤ 12`, snapshots at column boundaries, O(1) scrubbing) vs Ephemeral Replay Mode (`n > 12`, single mutable buffer pair, fast-forward on `seek`). API: `reset()`, `next()`, `seek(targetCol)`, `findStepWhere(predicate)`, `verify(analyticExpectation)`, read-only `currentState`.
4. `src/sim/limits.js` — `MAX_DENSE_QUBITS = 12`, `MAX_EPHEMERAL_QUBITS = 20`, `HARD_CLI_CAP = 24`; `evaluate(n)` returns `{ mode, advisory, numQubits }` and throws above the hard cap.
5. `src/sim/analytic.js` — curated closed-form expectations for `StepTrace.verify`.

**How it connects:** Imported by `main.js`, `debugger/`, `inspector/`, `ai/` (all read-only via `StepTrace`). Imports `core/` and `circuit/` only.

**Line-level lens:** In `kernel.js`, study the unrolled update (lines ~39-42) — this is the canonical pattern repeated across all single-qubit gates; note `i1 = i0 | halfBlock` pairs every disjoint index exactly once. In `StepTrace.js`, note `seek()` clamps to schedule bounds and Dense Mode uses `Float64Array.set()` for O(1) restore.

**Verify:** `npm run test:sim`

---

### M4 — `src/measurement/` — non-unitary collapse

File: `src/measurement/measurement.js`.

**What it is:** Measurement is a module, **never** a gate. Lives outside `gates/` because it is non-unitary.

**Read this first:** single-shot collapse (sample index `i` with Born probability `P(i) = re[i]^2 + im[i]^2`, then mutate in place `re[i]=1, im[i]=0`, zero others) and repeated-shot histogram sampling (call `state.clone()` once, draw `S` independent samples from the pre-collapse distribution).

**Line-level lens:** Confirm collapse mutates in place and does not create new `Complex` objects.

**Verify:** `npm run test:measurement`

---

### M5 — `src/gates/` — gate catalog (leaf, imported by `main.js` only)

Files: `src/gates/basis.js`, `src/gates/param.js`.

**What it is:** Defines standard gates as flat 8-tuples and parameterized rotation builders `thetaRad → flatTuple` (radians). Unitarity `||G†G − I||_F < 1e-12` validated at definition time.

**Read this first:** `basis.js` exports `I, X, Y, Z, H, S, T` as flat tuples; `param.js` exports `Rx, Ry, Rz, Cu1` as pure functions of `thetaRad`.

**How it connects:** `main.js` imports these and calls `registerFixedGate` / `registerParameterizedGate` into `circuit/GateRegistry.js`. Multi-qubit gates (CNOT, CZ, SWAP, Toffoli) are catalogued in the palette but dispatched by `gateId` in `Evaluator.js`/`StepTrace.js` via dedicated kernels — they are **not** registered as flat tuples.

**Line-level lens:** Confirm every flat tuple has exactly 8 numbers; confirm `R_x(π) ≡ -iX` up to global phase is tested as an identity, never hardcoded as a shortcut.

**Verify:** `npm run test:gates`

---

### M6 — `src/algorithms/` — canonical algorithm builders

Files: `dj.js`, `grover.js`, `qft.js`, `shor.js`.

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

### M8 — `src/canvas/`, `src/editor/`, `src/ui/` — IDE shell (browser, DOM)

Files: `canvas/geom.js`, `canvas/Renderer.js`, `editor/Layout.js`, `editor/Interaction.js`, `editor/gatePalette.js`, `ui/*` (22 view/controller files), `ui/theme.js`, `ui/panels.js`.

**What it is:** The VS Code-style dark-mode dockable layout (Left gate palette, Main qubit-row grid, Right code/AI panel, Bottom inspector). Pure where possible (`Layout.js` is Node-testable without DOM).

**Read this first:** `editor/Layout.js` (pure coordinate math), `editor/Interaction.js` (drag-and-drop state machine, `PHASE_IDLE/PICKED/DRAGGING`, `snapCell`), `ui/theme.js` (dark palette), `ui/panels.js` (panel model/regions).

**Line-level lens:** Terminology: `row`/`rowSpan`/`withRows` (never "wire"); big-endian ket labels `|q_{n-1}…q_0⟩` only in UI; no bit math or normalization in UI.

**Verify:** `npm run test:canvas`, `npm run test:editor`, `npm run test:ui` (browser-dependent; may be skipped in headless CI)

---

### M9 — `src/debugger/` — stepwise playback (discardable leaf)

Files: `Debugger.js`, `DebuggerUI.js`, `BreakpointManager.js`, `debugger-playback.js`, `debugger-breakpoints.js`, `Timeline.js`.

**What it is:** Timeline scrubber, step buttons, breakpoint triggers reading `StepTrace`. Column breakpoints + predicate breakpoints via `findStepWhere`.

**Read this first:** `BreakpointManager.js` (`addColumnBreakpoint`, `addPredicateBreakpoint`, `checkBreakpoints`, `findNextBreakpoint`).

**How it connects:** Imported by `main.js` via dynamic `import()` with try/catch so a deleted folder degrades gracefully. Reads `StepTrace` only — never mutates it.

**Verify:** `npm run test:debugger`

---

### M10 — `src/inspector/` — readouts (discardable leaf)

Files: `Inspector.js`, `InspectorUI.js`, `Bloch.js`, `Histogram.js`, `Purity.js`.

**What it is:** Amplitude/probability bars, shot histogram, single-qubit purity `γ_q = Tr(ρ_q²)` row-glow calculator, per-qubit Bloch sphere subtabs. Reads `StepTrace` only.

**Read this first:** `Purity.js` (accumulates `ρ_00`, `ρ_11`, `ρ_01` over stride-`2^q` pairs; `γ_q ∈ [0.5, 1.0]`, `S_L = 1 − γ_q`, Bloch vector `r_q = (2·Re[ρ_01], −2·Im[ρ_01], ρ_00 − ρ_11)`).

**Line-level lens:** Never uses the forbidden 2-qubit concurrence formula; computed in `inspector/`/`visualization/` using pre-allocated `Float64Array` buffers, never inside `Evaluator`/`StepTrace`.

**Verify:** `npm run test:inspector`

---

### M11 — `src/ai/` — explainers & builder (discardable leaf, built last)

Files: `AIExplainer.js`, `AIBuilder.js`, `IOAnalyzer.js`, `Cache.js`, `SparseSummary.js`, `registry.js`, plus `*UI.js` views.

**What it is:** Circuit explainer, causal I/O analyzer, natural-language→JSON builder, SHA-256 content-addressed cache. Built strictly after `Serializer.js` and `Flatten.js` are frozen.

**Read this first:** `SparseSummary.js` (top-k = 16 terms with `P(i) > 1e-4`, big-endian ket format, plus per-qubit `ρ_00` and `S_L`); `registry.js` (lazy registry used by `main.js`); `AIExplainer.js` (converts 1D `Instruction[]` + sparse summaries into step-by-step explanations).

**Line-level lens:** Never passes full `2^n` state vectors to LLM prompts; cache key = `SHA-256(canonicalJson + "|" + schemaVersion + "|" + promptVersion)`; never imports `debugger/` or `inspector/`.

**Verify:** `npm run test:ai`

---

## 4. `src/main.js` — the single wiring point (read this once, early)

`src/main.js` is the only file permitted to import `gates/` and the discardable leaves. It:

1. Imports `registerFixedGate`, `registerParameterizedGate`, `seal` from `circuit/GateRegistry.js`.
2. Imports gate tuples from `gates/basis.js` and `gates/param.js` and registers them (`I, X, Y, Z, H, S, T`, `Rx, Ry, Rz, Cu1`), then `seal()`s.
3. Assembles the UI shell (`PanelModel`, `PanelRegion`, `Interaction`, `gateCatalog`, `History`).
4. Dynamically loads each leaf (`debugger/Debugger.js`, `inspector/Inspector.js`, `ai/registry.js`) via `await import(path)` in `try/catch`, so deleting a leaf folder requires at most a 2-line diff.
5. Exports the shell and leaf handles for the browser controller.

**Reading tip:** Treat `main.js` as the dependency map. Every import line here is a module boundary. If you want to know "who owns X," find it in `main.js`.

---

## 5. How the modules relate (dependency graph)

```
core/          Complex, Matrix, StateVector, SparseSummary
   ▲
   │  imported by
   │
circuit/       Gate, GateColumn, Circuit, SubCircuit, GateRegistry, Flatten, Serializer, URLCodec, Ascii
   ▲
   │  imported by (gate tuples injected by main.js via GateRegistry)
   │
gates/         basis.js, param.js   ← imported ONLY by main.js
   │
   └─ main.js wires gates into circuit/GateRegistry
   │
sim/           kernel.js, Evaluator, StepTrace, limits, analytic
   ▲
   │  imports core/ + circuit/
measurement/   measurement.js       ▲  imports core/ + circuit/
   │                                 │
   │                                 ▼
algorithms/    dj, grover, qft, shor  (circuit + sim)
   │
state/         History.js           (immutable Circuit refs)
   │
canvas/ editor/ ui/                  (DOM, browser only)
   │
debugger/   inspector/   ai/         (leaves; main.js only; zero edges between them)
   ▲                                     ▲
   │                                     │
   └────────── reads StepTrace only ─────┘

test/          1:1 mirrored *.test.js for every source module
cli/ scripts/  headless stdin→stdout runner, test runner, retrive utility
```

Rules enforced mechanically (ESLint + CI):
- `core/` imports only `core/`.
- `circuit/` imports `core/` + `circuit/` only (never `gates/`).
- `sim/` + `measurement/` import `core/` + `circuit/` only.
- `gates/` and leaves imported **exclusively** by `main.js`.
- Zero imports between any two leaves (`debugger/`, `inspector/`, `ai/`).
- No barrel/`index.js` files; explicit `.js` extensions.

---

## 6. Study path (recommended order)

| Step | Module | Goal | Read | Verify |
|------|--------|------|------|--------|
| 1 | Repo surface | Understand rules, runtime contract, terminology | `package.json`, `CONVENTIONS.md`, `SOURCE_OF_TRUTH.md`, `FOLDER_STRUCTURE.md`, `src/main.js` | `npm test` (shortout) |
| 2 | M1 `core/` | Learn the state-vector data representation | `StateVector.js`, `Complex.js`, `Matrix.js`, `SparseSummary.js` | `npm run test:core` |
| 3 | M2 `circuit/` | Learn the passive data model + serialization | `Circuit.js`, `Gate.js`, `GateColumn.js`, `GateRegistry.js`, `Serializer.js`, `Flatten.js` | `npm run test:circuit` |
| 4 | M5 `gates/` | Learn flat-tuple gate representation | `basis.js`, `param.js` | `npm run test:gates` |
| 5 | M3 `sim/` | Learn hot-path kernels + execution + StepTrace | `kernel.js`, `Evaluator.js`, `StepTrace.js`, `limits.js`, `analytic.js` | `npm run test:sim` |
| 6 | M4 `measurement/` | Learn non-unitary collapse | `measurement.js` | `npm run test:measurement` |
| 7 | M6 `algorithms/` | See canonical algorithms end-to-end | `dj.js`, `grover.js`, `qft.js` (+ `shor.js` only if needed) | `npm run test:algorithms` |
| 8 | M7 `state/` | Learn immutable undo/redo | `History.js` | `npm run test:state` |
| 9 | M8 `canvas/editor/ui/` | Learn the IDE shell (browser) | `Layout.js`, `Interaction.js`, `theme.js`, `panels.js` | `npm run test:canvas/editor/ui` |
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
5. **Hot-path rules** (in `kernel.js` only) — bare functions, zero heap allocation in loops, unrolled 2×2 update, stride-`2^t` blocks, bit-identical pass-through, disjointness assertions.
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

- Trace one column of a 2-qubit Bell circuit (`H(0)`, then `CNOT(0→1)`) through `Flatten.js` → `Evaluator.js` → `kernel.js`, writing down the `re[]`/`im[]` values after each gate.
- Confirm `StepTrace.seek(3)` returns the snapshot at column 3 in O(1) (Dense Mode) and fast-forwards from 0 in Ephemeral Mode.
- Add a temporary `console.error` to `kernel.js` `apply1QubitOp`, run `npm run test:sim`, observe zero warnings in stdout (diagnostics go to stderr).
- Delete `src/inspector/` and confirm `main.js` still loads (dynamic `import` with try/catch) — this proves the discardable-leaf invariant.
- Read `Serializer.toJson` then `Serializer.fromJson` and confirm `circuit.isEqualTo(roundtripped)` is true.

---

## 10. Where to go when stuck

Re-read, in this order: `SOURCE_OF_TRUTH.md` (architecture), `CONVENTIONS.md` (actionable rules), `FOLDER_STRUCTURE.md` (domain grouping). If still unclear, stop and ask — do not guess an import path or a math convention.

---

*End of guide. Keep this file with the repo; it is intended to be handed to another agent as the single starting document for understanding SimQC.*
