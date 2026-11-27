# SimQC Remaining QA Implementation — Fresh Chat Prompt

You are working in `/home/cat/Stuff/Projects/Quantum/CSE299.3-Group-1` — SimQC, a zero-dependency, browser-resident quantum circuit simulator with a bare Node.js CLI runner.

## Current State

`npm test` passes: **1143 total, 0 failed, 23 skipped**. All P0 correctness contracts are landed at code level. `docs/Plans/UI.md` TODO section (lines ~117–197) lists all remaining work.

**Already completed (do NOT redo):** B-01…B-11, P0-02, P0-05, P0-07, P0-08, P0-11, P0-13, P0-14, E-03, E-06, E-07, V-04, V-08, C-04, C-06, C-07, P-01, P-03, P-04, Q-02, Q-04, Q-06, DJ test parameterization, step-trace file renames to camelCase, dead `src/core/SparseSummary.js` deletion, CLI cap/isAllowed wiring, shots upper bound, shots test, GateRegistry immutability, URLCodec canonical export, AppController immutability facade, density matrix readout, prev-step/play-pause/run-to-prev-BP buttons, add/remove row/col buttons, Clear/New Circuit buttons, resize handle wiring, responsive breakpoints, layout save/load, privacy disclosure text, AI Builder retry/error/confirmation, export-code refresh after AI Builder replacement, cache hit/miss exposure, filename/export aliasing on 13 UI modules.

**Still open (unresolved):**
- E-04: Control polarity/count UI, SWAP/Toffoli row-chooser, gate parameter angles
- E-05: Validated radian/degree parameter editor with live preview + apply/cancel
- V-10: Breakpoint predicate creation/selection/enable/disable/clear-all UI
- C-12: Subcircuits palette category (saved-block/algorithm-template insertion)
- C-13: Nested-circuit expansion/collapse + breadcrumb inspection
- P-02: Drag-to-dock and z-order controls altering DOM geometry; persist to localStorage
- Q-05: README browser-UI claims after browser acceptance (density-matrix, reusable blocks, entanglement highlighting, drag-and-drop, JSON/URL persistence, "Scaffold-only"/"Planned"/"In progress" labels)
- P0-08: Isolated runtime deletion acceptance scenarios for src/ai/, src/debugger/, src/inspector/ (code fix landed; scenarios not proven)
- G-01: Provision Chromium-compatible browser; extend CDP suite beyond DOM presence to real workflows; record actual runtime used
- Q-06 tracker maintenance: keep exactly one `## DONE`, one `## QA`, one `## TODO` in order

## Mandatory Rules (read in full first)

`SOURCE_OF_TRUTH.md`, `CONVENTIONS.md`, `FOLDER_STRUCTURE.md` win over anything here:

1. **Zero external dependencies.** No `npm install`, no `node_modules`, no bundlers, no quantum libraries. Pure JS with explicit `.js` ESM imports only.
2. **Named exports only.** Default exports forbidden. Primary symbol matches base filename (`PascalCase.js` for classes, `camelCase.js` for bare-function kernels). No barrel/`index.js` files.
3. **Core is DOM-free.** `src/core/`, `src/circuit/`, `src/sim/` must never reference `window`, `document`, or DOM globals.
4. **Layering is strict.** `core/` → internal `core/` only. `circuit/` → `core/` + `circuit/`. `sim/` + `measurement/` → `core/` + `circuit/`. `gates/` and discardable leaves (`debugger/`, `inspector/`, `ai/`) imported **exclusively** by `main.js`. Zero imports between any two leaf folders.
5. **Max 400 lines per file** (source and test).
6. **Tests:** Every source module has 1:1 mirrored `*.test.js` in `test/`, executed via `npm test`. Tests mirror source structure (`test/{base,math,circuit,gates}/`).
7. **CLI pipe contract:** Headless runner reads canonical v1 JSON from `stdin`, writes deterministic JSON to `stdout`. Diagnostics to `stderr` only.
8. **File hygiene.** `const` by default; `let` only for loop counters/accumulators; `var` forbidden. Zero module-level mutable state. No spaces in file tree. No license headers. No Closure JSDoc.
9. **Terminology.** Qubit `row` (never "wire"), `rowSpan`/`withRows`. Columns are discrete column-wise schedules.
10. **Do not commit** unless explicitly asked.

## Required Strategy

### 1. Prioritize task grouping before execution
Analyze the complete QA scope. Identify dependencies. Divide work into logically coherent groups based primarily on **task similarity**.

### 2. Schedule based on concurrency conflicts
Determine which groups can run in parallel and which must be sequenced. Always aim for **3–4 concurrent sub-agents**, never exceeding 4.

### 3. For sequential tasks: analyze why
If a task must be sequential because multiple groups need to modify the same file, **proactively split or restructure that file before execution**.

**Key choke points to split BEFORE parallel execution:**
- `src/ui/browserApp.js` — touched by P0-08 scenarios, E-04/E-05 wiring, V-10 wiring, C-12/C-13 palette wiring, P-02 dock wiring, Q-05 (none)
- `src/ui/AppController.js` — touched by E-04/E-05 (controller methods), Q-04 (duplicate codec)
- `src/editor/gatePalette.js` — touched by C-12 (Subcircuits population)
- `src/ui/debuggerView.js` / `src/debugger/BreakpointManager.js` — touched by V-10
- `src/ui/browser-ui-ai.js` / `src/editor/Interaction.js` — touched by E-04/E-05
- `index.html` — touched by E-04/E-05/V-10/C-12/P-02 (add buttons/inputs)

### 4. Maintain parallelism
Adjust task grouping and execution waves to maximize safe concurrency. Do not serialize merely to distribute tasks.

### 5. Apply the file-splitting approach
If any single file becomes a choke point (2+ parallel tasks need to edit it):
1. Identify the choke point
2. Split into separate modules following existing patterns
3. Update orchestration files (`browserApp.js`, `main.js`, `AppController.js` extension modules) to wire split modules via `init*()` functions
4. Add test mirrors: 1:1 `*.test.js` for each new module
5. Update `FOLDER_STRUCTURE.md` if new folders are created

### 6. Re-evaluate continuously
Before each wave, reassess dependencies and file conflicts. Reorganize remaining tasks if new bottlenecks emerge.

## Recommended Execution Plan

**Wave 1 (parallel, independent):**
- E-04 (control polarity/count, SWAP/Toffoli row-chooser, parameter angles)
- E-05 (radian/degree parameter editor with live preview + apply/cancel)
- V-10 (breakpoint predicate UI)
- C-12 (Subcircuits palette population)

**Wave 2 (depends on Wave 1 file-splitting):**
- Split `browserApp.js`, `AppController.js`, `gatePalette.js` if >1 group needs them simultaneously

**Wave 3 (parallel, after choke points resolved):**
- C-13 (nested-circuit expansion/collapse + breadcrumbs)
- P-02 (drag-to-dock and z-order controls + localStorage persistence)
- Q-05 (README updates)
- P0-08 (leaf deletability acceptance scenarios)

**Wave 4:**
- G-01 (browser acceptance gate — provision Chromium, extend CDP suite)

**Final:** Run `npm test` confirming 0 failures, check `git status`/`git diff`, update `docs/Plans/UI.md` DONE/QA/TODO sections, write agent logs to `docs/AGENT_LOGS/` with timestamped filenames `YYYY-MM-DD_HH-mm-ss_<short-description>.md`.

## Orchestrator Responsibilities

- Read `SOURCE_OF_TRUTH.md`, `CONVENTIONS.md`, `FOLDER_STRUCTURE.md`, and `docs/Plans/UI.md` before delegating
- Produce a task-grouping and execution plan (delegate investigation to sub-agents when necessary)
- Assign clearly scoped responsibilities and file ownership to sub-agents
- Ensure parallel agents do not make conflicting changes (check `git diff` before/after each wave)
- Coordinate integration, resolve incompatibilities, manage dependencies
- Run `npm test` after each integration wave; confirm 0 failures
- Verify the final result against original requirements in `docs/Plans/UI.md`
- Write agent logs to `docs/AGENT_LOGS/`
- Update `docs/Plans/UI.md` DONE/QA/TODO sections as each wave lands

## Deliverable

When complete and `npm test` passes with 0 failures, report:
- List of completed items
- Files created/modified/deleted
- Test results
- `docs/Plans/UI.md` updated state

**Do not commit** unless explicitly asked.

**Before claiming anything is done:**
1. Run `npm test` from the repo root and confirm all tests pass (0 failures)
2. Check `git status` and `git diff` to confirm only intended files changed
3. Never retain tests that assert hardcoded values for functions/code blocks whose outputs are not constant
