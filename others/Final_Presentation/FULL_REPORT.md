# SimQC — Full Project Report

Scope: all 252 entries in `docs/AGENT_LOGS/` (2026-10-27 → 2026-12-05, chronological), plus `others/U1–U5/Report.tex`.
Format: condensed digests. Part I = build journey. Part II = team report digests.

## Part I — Build Journey (Agent Logs)


### 2026-10-27_01-21-12_logging-start
- Start of agent logging; prior work not logged; all future non-trivial changes logged.

### 2026-10-27_01-26-22_fix-codebase-compliance
- Restructure to comply with SOURCE_OF_TRUTH/CONVENTIONS/FOLDER_STRUCTURE/AGENTS.md; 132 tests pass via `node --test`.
- Moves: core/{basis,param}→gates/; core/kernel→sim/kernel.js; core/registry→circuit/GateRegistry.js (unsealed during construction, then sealed; breaks circuit→gates cycle); cli.js→cli/cli.js.
- New: src/main.js (sole importer of gates/ + leaves, injects gates into registry); measurement/measurement.js (collapse, sampleHistogram); algorithms/{dj,grover}.js stubs; UI stubs (ui/theme, canvas/geom, editor/Layout, state/History); leaf stubs debugger/DebuggerUI, inspector/InspectorUI, ai/AIExplainer.
- Evaluator.js: SWAP/Toffoli dispatch added; primary class exports Serializer/Flatten/Ascii/Evaluator; JSDoc .default→named export.
- Tests mirrored 1:1 (test/core, gates, circuit, sim, measurement); removed duplicate kernel/serializer tests; differential.test.js uses 6 amplitude profiles n=1..6.

### 2026-10-27_13-42-27_m1-1-analytic-m1-2-steptrace
- Sprint 3 M1.1/M1.2. New sim/limits.js: MAX_DENSE_QUBITS=12, MAX_EPHEMERAL_QUBITS=20, HARD_CLI_CAP=24, evaluate(n)→{mode,advisory,numQubits}; console.warn advisory for 15..20, throw >24.
- New sim/analytic.js: bellState, ghzState(n), qftState(n,k), teleportationResource, expectation(); returns {re,im} Float64Array little-endian.
- New sim/StepTrace.js: Dense (n<=12, snapshots per column, O(1) seek) vs Ephemeral (n>12, single buffer, replay seek). API reset/next/seek/findStepWhere/verify/currentState; static evaluate facade.
- Tests: limits, analytic, StepTrace; `node --test` 182/182; CLI Bell pipe OK.

### 2026-10-27_15-38-03_m1-3-m1-4-implementation
- M1.3 limits.js already done (tests pass). M1.4 algorithms/qft.js: H(q) then C_U1(2π/2^(q-m+1)) for m<q, q=n-1..0, then SWAP(j,n-1-j).
- Verified vs analytic.qftState within 1e-12, n<=5; StepTrace.verify at final step.
- Supporting: gates/param.js Cu1(theta) flat tuple (diag(1,1,1,e^iθ)) with control mask; main.js registers Cu1; GateColumn Gate gains target2, thetaRad; Flatten carries target2/thetaRad; GateColumn disjointness covers target2.
- StepTrace.verify fix: exhaust Dense trace before compare (previously crashed on unvisited steps).
- node --test 191/191.

### 2026-10-27_22-17-26_shor-algorithm-builder
- M1.5 algorithms/shor.js (245 LOC) + test/algorithms/shor.test.js (199 LOC). Exports gcd, modExp, findOrder, shor(N,a,options).
- Circuit: H on count reg; controlled-U^(2^j) as controlled value permutation y→(a^(2^j)·y) mod N on work reg W (|1>); inverse QFT on count reg.
- Impl: y>=N fixed (bijective perm); MCX via Toffoli+CNOT with clean ancillae; detection flag = (reg==v) AND control, uncomputed by re-detect; transpositions in reverse cycle order; IQFT swaps-first.
- Results: Shor(15,7) peaks {0,64,128,192} p=0.25 (r=4); Shor(15,11) {0,128} p=0.5 (r=2); Shor(15,13) matches r=4.
- node --test 207/207 (+16).

### 2026-10-28_01-45-17_h-12-l-16-rule-fixes
- H-12: removed `export default` from debugger/{Timeline,Debugger,BreakpointManager}.js (already named-exported).
- L-16: sim/limits.js:44 console.warn→console.error (stderr-only diagnostics, CLI contract).
- node --test 291/291 pass. test/core/Complex.test.js had pre-existing uncommitted change not from this session.

### 2026-10-28_01-50-17_test-coverage-complex-matrix-statevector
- Test-only changes (no src/). Complex: divide ((1+2i)/(3+4i)=0.44+0.08i), div-by-zero RangeError, NaN/Inf, scale/from TypeError, subtract alias.
- Matrix: tensorProduct I2⊗I2 and X⊗Z exact entries, conjugateTranspose, identity mult, zeros/add/sub/scalar, frobeniusNormSquared, dimension-mismatch throws; removed unused approx helper (L-05).
- StateVector: TOL 1e-9→1e-12 (n<=8 rule); let-flag→assert.throws; Object.is bit-identity on untouched amps; StateVector(0), negative numQubits, get bounds, renormalize throws.
- node --test 312/312.

### 2026-10-28_01-53-38_test-coverage-sim
- Test-only (test/sim/*). Covers H-08, H-09, H-10, M-20..M-23, L-13, L-14, L-18.
- Evaluator: end-to-end CNOT(1→0), unknown gate assert.throws, numQubits 0/-1/2.5 TypeError, Rx/Ry/Rz/Cu1 pipeline, anti-control Object.is.
- kernel: NORM_TOL 1e-9→1e-12; control==target does-not-throw test documents L-19 kernel gap.
- StepTrace: next() past end throws, verify() input/mismatch checks, seek scrub bit-identity. analytic: ghzState/qftState invalid-arg tests.
- node --test 328 (312+16), 0 fail.

### 2026-10-28_02-02-29_circuit-test-coverage-m14-m19-l08-l12
- Test-only, 6 files in test/circuit/. Covers M-14..M-19, L-08..L-12.
- Circuit: withColumnAt/withRows immutability; renamed misleading "columns length differs" test.
- GateColumn: row-disjoint validation, target2 tests, defensive copy, frozen gates getter. Serializer: strict canonical validation, toJson determinism, static facade.
- GateRegistry: registration validation; seal() test moved last (seal ordering constraint, no unseal()). Ascii: '.' positive control, '|' skipped, case-insensitive labels. Flatten: subcircuit inlining, virtualColumn gaps.
- 112 pass in edited files; full suite 380 pass / 4 fail: pre-existing test/gates/param.test.js floating-point fails for Rx/Ry/Rz(pi), Cu1(pi) (src not modified per constraint).

### 2026-10-28_02-10-55_gate-algorithm-test-coverage
- Test-only plus one src change. Covers H-13, H-14, L-26..L-28, M-07..M-11, M-13, M-28, M-29.
- basis.test: state evolution via flatten/schedule/evaluate (X|0>, H|0>, I^2, H^2), CNOT Object.is pass-through; seeds registry via src/main.js.
- param.test: Rx/Ry/Rz(pi) rewritten as evaluate-based -iX/-iY/-iZ up to global phase (no hardcoded tuples); Cu1 tuple + phase-flip test; TypeError on non-number theta.
- qft.test: approxEqual, n=3 sweep k=4,6; qft(2) behavioral check. shor.test: N=9 expects /gcd/ msg; N=21 (t=10, r=6), N=35 (t=8, r=12) peak tests; bit-determinism.
- src/gates/param.js deviation: Rx/Ry/Rz throw TypeError on non-number theta (required by tests).
- node --test 387/387.

### 2026-10-28_02-18-18_measurement-test-coverage-h11-m24-m27
- Test-only, test/measurement/measurement.test.js (+6 tests). H-11: Born sampling H|0>=|+> 10000 shots, counts in [4800,5200]; prob=1 collapse deterministic (100 iter).
- M-24: sampleHistogram does not mutate source buffers. M-27: collapse/sampleHistogram TypeError on non-StateVector; shots validation (non-int, negative, non-number, 0).
- Helpers: circuitFromOps, plusState, buffersEqual. measurement 10/10; full 393/393.

### 2026-11-01_16-56-06_project-progress-report
- Narrative progress report (Nov 1 2026), 393/393 tests. Status: Sprints 1-2 complete; build steps 6 (canvas), 8 (state/History), 9 (inspector), 11 (ai) pending/stub at time; 7 (findStepWhere breakpoints), 10 (debugger core), 5 algorithms done.
- Architecture: core→circuit→sim→gates (via main.js only); leaves debugger/inspector/ai import only from main.js; StepTrace owned by sim, read-only to leaves.
- Key design: split Float64Array (16 B/amp vs 40-56 B Complex); matrix-free O(2^n) kernels with stride blocks; Ephemeral StepTrace avoids 5.37 GB dense-snapshot OOM at n=24; little-endian row 0=LSB; gates flattened to 8-tuples; purity γq and linear entropy S_L planned for inspector.
- Test table counts per layer (Core/Circuit/Sim/Gates/Algorithms/Measurement/Debugger/Differential).

### 2026-11-01_18-41-54_debugger-timeline-breakpoint-report
- Report on debugger leaves: Timeline.js (252 LOC), Debugger.js (472 LOC), BreakpointManager.js (280 LOC); tests in test/debugger/ (312/383/286 LOC).
- Timeline: scrub(clamped, dedupe via #lastScrubTarget), scrubBy/ToStart/ToEnd; peekState Dense-only (null in Ephemeral, no getRawRe exposure); getChangedSteps [] in Ephemeral.
- BreakpointManager: column bps (Set, RangeError if > scheduleLength) + predicate bps (Map id→fn); checkBreakpoints column-first, predicates get copied Float64Array re/im; findNext/PrevBreakpoint column-only; globally enable/disable.
- Debugger: facade over StepTrace/Timeline/BM; reset/next/seek/runToBreakpoint/runToPreviousBreakpoint; callbacks onStep/onBreakpointHit/onReset/onSeek/onNext; static fromCircuit(circuit).
- Open: Debugger.js 472 LOC over 400 cap (split suggested); not yet wired to main.js UI; Ephemeral UX for null peek/[] changed-steps TBD.

### 2026-11-12_13-04-21_ai-agent-implementation
- Build Step 11: ai/ leaf. AIExplainer.js (Ollama localhost:11434, qwen2.5:3b, num_ctx 4096; deterministic template fallback; optional Cache), SparseSummary.js (top k=16 with P>1e-4, big-endian labels, per-qubit rho00 + S_L), Cache.js (content-addressed SHA-256 key over canonicalJson|schemaVersion|promptVersion, pure JS), IOAnalyzer.js (causal I/O via StepTrace), AIBuilder.js (NL→canonical v1 JSON→Serializer.fromJson, stretch).
- Tests under test/ai/ (mocked fetch, mocked StepTrace, known SHA-256 vectors).
- main.js imports ai/AIExplainer.js only; AI_INTERFACE.md added; .tmp/ai-e2e-smoke.js; README and SOURCE_OF_TRUTH §9.3 Step 11 marked done.
- node --test NOT run (Node not on PATH); verified by inspection only.

### 2026-11-13_03-56-55_fix-critical-bugs-verify-tests
- Fixed 6 bug classes blocking node --test: (1) `import { assert } from 'node:assert'`→default import in 5 AI tests; (2) missing `#store;` in ai/Cache.js; (3) big-endian mask `1<<(n-1-q)`→`1<<q` in inspector/Bloch.js and Purity.js; (4) broken SHA-256 in Cache.js rewritten with rotr(), exported sha256Hex; (5) test bugs (numQubits getter called as fn, undefined fetchMock, cache key mismatch, float strictEqual→approx, threshold 0.05→0.005, IOAnalyzer string case); (6) README status table update.
- node --test 431/431, 6 suites.

### 2026-11-13_05-09-52_fix-test-runner
- package.json test script `node --test test/` → `node --test` (bare dir path failed as module load; no-arg recursively discovers *.test.js).
- shor.test.js not broken: 19 pass; slow N=21/N=35 sims just run last and stream late.
- node --test 431/431, exit 0; only package.json modified.

### 2026-11-13_14-32-18_implement-m1-8-m1-9-cross-validation
- New test/cross-validation/: harness_helpers.js runCli() spawns cli/cli.js with canonical v1 stdin, asserts exit 0, empty stderr, JSON {qubits, probabilities[], amplitudes[]}.
- differential-harness.test.js: 4 tests (Bell shape, amp^2 = prob, invalid JSON non-zero exit, empty stdin rejected).
- M1.9 fixtures in test/cross-validation/fixtures/: bell, ghz3, qft3, qft4, dj_constant, dj_balanced, grover2 (v1 docs); random_circuits.json (n=1..6); analytic_states.json (Bell, GHZ3, QFT|0>).
- node --test 436/436; no existing files modified.

### 2026-11-15_20-43-43_implement-grover-algorithm
- algorithms/grover.js: grover(n, oracleGates, diffusionGates, iterations). H^⊗n then iterations×(oracle, diffusion).
- Fix: prior stub put all oracle/diffusion gates in one column → GateColumn threw on shared rows (e.g. X(0),X(1),CZ(0→1)); now greedy row-disjoint column packing.
- Validates n positive int, gate arrays, iterations non-negative int. Imports core/circuit only.
- test/algorithms/grover.test.js 11/11: n=2 |11> p=1 after 1 iter; n=3 |111> dominates after 2; 0 iter uniform; determinism.
- Full suite 447 pass / 1 fail: pre-existing test/cross-validation/qiskit-vs-simqc.test.js (new URL with relative filename → ERR_INVALID_URL at load).

### 2026-11-15_22-39-58_m1-1-m1-2-cross-validation
- Sprint 4 M1.1/M1.2 (per docs/Plans/S4.md). M1.1: sha256-vs-crypto.test.js compares Cache.sha256Hex vs node crypto (empty, ASCII, seeded mulberry32 random lens 0-2048, Unicode/surrogate, Serializer JSON, cache-key format); 6/6.
- Fix: ai/Cache.js sha256Hex padding bug (extra block for bit-length in [384,447] and multi-block) → paddedLenBits = Math.ceil((bitLength+1+64)/512)*512.
- M1.2: complex-vs-analytical.test.js vs analytic values + cmath_ref.py child process (skip if no python3), 120 random cases, tol 1e-12; 22/22.
- Full node --test 475 pass / 1 fail (pre-existing qiskit-vs-simqc ERR_INVALID_URL) / 1 todo; qiskit/numpy not installed.


### 2026-11-15_23-16-24_m1-3-m1-4-cross-validation
- M1.3 matrix vs NumPy: new `numpy_ref.py`, `matrix-vs-numpy.test.js` (analytic + randomized, skip w/o NumPy).
- M1.4 StateVector vs Qiskit: new `statevector-vs-qiskit.test.js` (|0..0>, probs, normSquared; Qiskit diff empty/Bell/GHZ/random n=1..6).
- Fix URL bug in `qiskit-vs-simqc.test.js`: `new URL(file, FIXTURE_DIR)` -> `./fixtures/` + import.meta.url.
- node --test: 486 pass, 0 fail, 4 todo (numpy/qiskit absent).

### 2026-11-15_23-52-07_implement-m1-5-m1-6-cross-validation
- M1.5 `measurement-vs-qiskit.test.js`: sampleHistogram sums to shots, no src mutation, collapse saturates, |+> and non-uniform Born match at 6-sigma (N=20000); Qiskit diffs Bell/GHZ/n=3 as todo.
- M1.6 `purity-vs-qiskit.test.js` + `partial_trace_ref.py`: analytic gamma/S_L within 1e-9; Qiskit partial_trace diffs.
- Both seed GateRegistry via `import '../../src/main.js'`.
- node --test: 497 pass, 0 fail, 6 todo; only 3 new files.

### 2026-11-16_00-27-57_implement-m1-7-m1-10
- M1.7 `bloch-vs-qiskit.test.js` + `bloch_ref.py`: x=2Re rho01, y=-2Im rho01, z=rho00-rho11 vs Qiskit partial trace; analytic |0>,|1>,|+>,|->,|i>,|-i>.
- M1.10: `node --test` recursively discovers cross-validation; no separate runner.
- Fix pathname bug in `serializer-roundtrip.test.js` (`./fixtures/`).
- Result: 532 total, 520 pass, 3 fail (pre-existing M2.7 serializer: overlapping control/target rows in one GateColumn), 9 todo.

### 2026-11-20_20-26-35_fix-serializer-roundtrip-test-bugs
- Test-construction bugs only, src unchanged: GateColumn row-disjointness violated (CNOT ctrl vs X anti-ctrl row 0; Rx/Rz row 0; Ry/Cu1 ctrl row 1) -> split into disjoint columns, thetaRad asserts collect across columns.
- `assert.throws` used but only `throws` imported -> fixed import.
- node --test: 523/523 pass, 9 todo.

### 2026-11-20_21-43-21_geom-canvas-helpers
- `src/canvas/geom.js`: hitTest(point, rect) inclusive bounds, clamp, snapToGrid (grid<=0 passthrough). Pure, DOM-free.
- `test/canvas/geom.test.js` 8/8. No lint/typecheck scripts in package.json.

### 2026-11-20_21-45-41_panels-ui-model
- `src/ui/panels.js`: PanelRegion + PanelModel, PANEL_LEFT/MAIN/RIGHT/BOTTOM; visibility, z-order, layout rects; main rect excludes docked space.
- `test/ui/panels.test.js` 10 pass.

### 2026-11-20_21-50-43_layout-panel-helpers
- `src/editor/Layout.js` adds columnPitch, rowPitch, dockLeft/Right/Bottom/MainRect, panelBounds(region) (throws on unknown region). Rects are {x,y,w,h}.
- `test/editor/Layout.test.js` 15 cases.
- node --test: 563 pass, 0 fail, 9 todo.

### 2026-11-20_21-57-36_renderer-canvas
- `src/canvas/Renderer.js` renderCircuit(circuit, theme, {colWidth,colGap,rowHeight,rowGap}): pure DrawCommand emitter (gate, line, label, glow) via Layout.columnX/rowY; no gates/ import.
- `test/canvas/Renderer.test.js`. Suite: 572 tests, 563 pass, 9 todo.

### 2026-11-20_22-53-50_s5-m2-editor-interactivity
- `src/editor/Interaction.js`: pick/drag/snap/drop/cancel state machine; enforces row disjointness via GateColumn; drop returns immutable Circuit.
- `src/editor/gatePalette.js`: Core I/X/Y/Z/H/S/T, Ext Rx/Ry/Rz/Cu1. `src/state/History.js` adds canUndo/canRedo/size/clear.
- `main.js` wires UI leaves, each on its own import line (<=2-line deletion). Engine dirs untouched.
- node --test: 613 tests, 604 pass, 0 fail, 9 todo.

### 2026-11-21_01-38-04_unified-venv-python-helper
- `test/cross-validation/python_env.js` resolvePythonEnv({venv,python,packages}): args > SIMQC_VENV/SIMQC_PYTHON > `.simqc-venv-preferences` > defaults; prefers venv python if packages import; returns {python,venv}|null; all 10 CV files use it, skip via test.todo.
- Added `scripts/ensure_venv.sh` (POSIX + Git Bash, numpy/qiskit --only-binary), .gitignore, README docs.
- Fixes exposed by running Qiskit 2.6.2: json.dumps(output, None, 2) invalid; cu1->cp; SWAP handling; amplitude format; numpy_ref nested [re,im]; `Matrix.conjugateTranspose` non-square OOB (src/core/Matrix.js); `dj.js` X+H on same ancilla in one column; duplicate pythonEnv decl.
- node --test: 700 tests, 691 pass, 9 fail: Qiskit 2.x diff bugs DJ x6, Grover, Shor N=15/N=21 (previously always skipped, never validated).

### 2026-11-21_02-01-53_simplify-venv-resolution-env-only
- Dropped `.simqc-venv-preferences` layer; SIMQC_VENV/SIMQC_PYTHON env vars are the only global override (plus explicit args). Removed from .gitignore; README venu->venv typo.
- node --test: 700 / 691 pass / 9 fail (same pre-existing Qiskit 2.x diffs).

### 2026-11-21_02-49-00_expand-package-json-test-variants
- Grouped scripts in package.json (node --test multi-glob): test:engine (core+circuit+sim, 238/238), test:catalog (gates+algorithms), test:interface (canvas+editor+ui), test:features (debugger+state+ai), test:validation (measurement+cross-validation+differential).
- Per-group test:* variants retained. Only package.json changed.

### 2026-11-21_04-17-53_grover-cross-validation-fix
- Root cause: CV Grover built oracle/diffusion via plain-object helper; `grover.js` requires `instanceof Gate` -> TypeError.
- Test-side fix: oracle = `new Gate({name:'CZ', target:1, controls:[{row:0,on:true}]})` marking |11>; diffusion via real Gate instances (mirrors grover.test.js).
- Grover CV 1/1; grover.test.js 11/11. Full: 694 pass / 6 fail (DJ CV).

### 2026-11-21_04-20-08_shor-maxbuffer-fix
- `runQiskit`/`runQiskitMarginals` spawnSync maxBuffer 1MB -> 64MB. N=15 output ~7.27MB exceeded buffer; child SIGTERM, status null.
- Test-side only. Shor N=21 test also needed it (~29MB).
- Full: 697 pass / 3 fail (DJ balanced).

### 2026-11-21_04-39-40_dj-constant-input-zero-fix
- Root cause: dj.js uses numQubits = n+1 (ancilla at row n); all-zero input subspace = basis {0, 2^n}; test summed {0,1}, giving P=0.5 for n=1.
- Fix test-side: pInputZero = probability(0) + probability(1<<n). DJ constant n=1..3 pass.
- Full: 697 pass / 3 fail (DJ balanced, out of scope).

### 2026-11-21_04-54-14_shor-n21-maxbuffer-verify
- Re-applied the same 64MB maxBuffer fix in `qiskit-vs-simqc.test.js` (N=21 output ~29MB).
- Verify: Shor N=21 1/1; Shor N=15/21/35 3/3. Full: 697 pass / 3 fail (DJ balanced). Test-side only.

### 2026-11-21_05-13-16_dj-balanced-not-all-zero-fix
- Root cause: scan loop from i=1 with prob>0.5 threshold, never set allZero=false; ancilla bit ignored.
- Fix: pInputZero = p(0)+p(1<<n); assert pInputZero < 1-1e-9 for balanced oracle.
- DJ 6/6 (constant + balanced, n=1..3). Full: 700 pass / 0 fail.

### 2026-11-21_09-02-58_fix-setup-node-cache-and-node24-actions
- `.github/workflows/test.yml`: removed `cache: 'none'` on setup-node (error: caching for 'none' unsupported).
- Bumped checkout v4->v5, setup-node v4->v5, setup-python v5->v6 (Node 24 runtime). Kept cache: 'pip'.

### 2026-11-21_09-22-46_fix-browser-main-export
- index.html: removed invalid `import { main } from './src/main.js'`; main.js exports no `main` -> browser module graph aborted. Reload required.

### 2026-11-21_12-33-52_unify-dark-ui-palette
- `src/ui/theme.js`: immutable dark theme (surfaces, borders, text, controls, focus, entanglement, phase, entropy, status); CSS vars exported via main.js; index.html literals replaced.
- `test/ui/theme.test.js`: palette completeness, WCAG AA contrast, CSS var sync, literal colors only in theme.js.
- node --test: 703/703.

### 2026-11-21_23-14-31-browser-controller-and-renderer
- `src/ui/AppController.js`: owns currentCircuit, StepTrace, History, shots; palette placement, undo/redo, simulate, inspector readouts, shot sampling, JSON ser/de; notify() broadcast. UI Audit steps 1 and 3.
- `src/canvas/Renderer.js`: label gutter, row separators, control lines to gate centres, control dots/⊕, SWAP 2nd-target line, row purity band from S_L, thetaRad labels; index.html dpr-scaled backing store.
- `gatePalette.js` adds CNOT/CZ/SWAP/Toffoli with arity/control/target2 metadata; main.js exports discardable leaves.
- node --test: 704 pass, 0 fail.

### 2026-11-21_23-50-20_update-ui-audit-status
- Doc-only: `.tmp/UI Audit.md` restructured into DONE/QA/TODO after reviewing commit 77a186e; pre-change audit preserved verbatim as TODO baseline.
- Verification: focused UI tests, full suite, inline module syntax check, targeted repros (startup, history, multi-qubit placement, Inspector tabs, shot sampling).

### 2026-11-22_00-24-09_startup-blockers-fix
- index.html: removed duplicate `theme` import (parse error "Identifier 'theme' already declared"); `themeObj` -> `theme`.
- AppController: implemented stub `_bindCanvas()` (pointer tracking) and `_bindResize()` (resize -> draw).
- New `test/ui/AppControllerStartup.test.js` 5/5. Wave 2 not started.

### 2026-11-22_00-26-02_ai-browser-fallback-fix
- `src/ai/AIExplainer.js` catch block: `process.stderr.write` -> console.error guarded by typeof check. In browser `process` undefined -> TypeError masked deterministic template fallback.
- AI tests 16/16 pass; grep confirms no process.stderr left.

### 2026-11-22_00-26-11_readme-status-claims
- README status table split into Engine vs Browser UI columns, with legend.
- Browser UI marked scaffold-only for state displays, breakpoints, explainer/builder AI; measurement "Not implemented"; DnD editor "Planned".

### 2026-11-22_00-27-45_appcontroller-correctness-fixes
- Undo/redo: `_setCircuit(c, {record})`; undo/redo restore with record:false so redo branch not truncated.
- `_tryPlace` validates control count via gatePalette gateControlCount/gateNeedsTarget2; CNOT/CZ need exactly 1 positive ctrl, Toffoli 2; conflict instead of invalid gate.
- `sampleShots` clones StepTrace currentState into StateVector before sampleHistogram (TypeError fix).
- ui 23/23, editor+history 56/56.

### 2026-11-22_00-32-20_inspector-readouts-wave3-taskc
- index.html only: tab listener moved to #tab-strip; renderInspector shows real readouts (amplitudes table w/ ketLabels, probability table + bar, Bloch r magnitude and S_L per row); app.draw() after render.
- canvas+editor tests 57/57.

### 2026-11-22_00-35-52_ai-exclusive-import-restore
- Removed direct `./src/ai/AIExplainer.js` import from index.html (violates ai/ exclusive-import rule); uses main.js export.
- Added Cache to main.js ai/ leaf exports. 38/38 AI tests pass.

### 2026-11-22_00-40-37_interaction-drop-multiqubit
- `Interaction.drop()` allocates control rows from free rows (CNOT, CZ, Toffoli); 'insufficient free rows' conflict; SWAP target2; defaultTheta -> thetaRad for Rx/Ry/Rz/Cu1.
- 6 new tests; 25/25 pass.

### 2026-11-22_00-48-22_ai-builder-io-analyzer-ui
- `src/ai/AIBuilderUI.js` (status idle/building/ok/error, SHA-256 cache key, callbacks) and `src/ai/IOAnalyzerUI.js` (row selectors, causal chain, sparse top-k via SparseSummary, cache). DOM-free, callback-wired.
- Mock-fetch tests; node --test test/ai: 61 pass.

### 2026-11-22_01-14-16_debugger-ui-wave4-task-ha
- `src/debugger/DebuggerUI.js`: DOM-free state model wrapping Debugger (reset, next, seek, runToBreakpoint, runToPreviousBreakpoint); UI snapshot; own callbacks.
- Debugger.js adds togglePredicateBreakpoint, getPredicateBreakpointIds, clearAllBreakpoints.
- `test/debugger/DebuggerUI.test.js` 27 tests. Full: 775 pass / 0 fail.

### 2026-11-22_01-17-13_url-codec-module
- `src/circuit/URLCodec.js` encode/decode: canonical v1 JSON -> zero-dep RFC1951 deflate-raw (fixed Huffman, LZ77 32KiB) -> base64url no padding. 234 lines, DOM-free.
- `test/circuit/URLCodec.test.js` 9 tests incl zlib deflate-raw interop, ratio, charset/padding.

### 2026-11-22_01-27-08_wave4-integration
- index.html: Share via app.encodeURL; `#circuit=` hash load on startup; DnD via pointer pick/drag/snap -> placeGateAt; debugger buttons; AI Builder and IO Analyzer panels; PanelModel collapse toggles.
- AppController: encodeURL, decodeURL, placeGateAt, get/setPointer, aiBuilder/ioAnalyzer getters. main.js exports URLCodec, AIBuilderUI, IOAnalyzerUI.
- 167 targeted tests pass.

### 2026-11-22_02-39-03_update-ui-audit-wave4-review
- Doc-only: `docs/Plans/UI Audit.md` updated after commits 1f2c139 and d53e4e0; DONE/QA/TODO sections; prior audit preserved verbatim.
- Verification: targeted repros (placement, pointer geometry, undo/redo, IO Analyzer, URL codec, Inspector labels).

### 2026-11-22_11-12-13_ui-audit-wave1-taskA
- `_tryPlace`: `const n` ReferenceError fix; reserve target row before allocating controls; capacity check uses extraNeeded (controls + target2) not totalNeeded (double-counted target).
- index.html snap 20/20/48/10 -> colPitch 80, rowPitch 48, colOffset 48, rowOffset 20 (matches renderer: colWidth 64+gap 16, rowHeight 40+gap 8, labelGutter 48).
- Single placement path `_tryPlace` via placeGateAt. `test/ui/AppController.test.js` 5 tests. Full: 780/0.

### 2026-11-22_12-03-12_inspector-test-mirrors
- `test/inspector/` 5 mirrored files: Purity, Bloch (|0>,|1>,|+>,|->,|i>,|-i>, Bell), Histogram, Inspector (ketLabels little-endian), InspectorUI.
- 27 pass. Full suite: 807 pass / 0 fail.

### 2026-11-22_12-06-23_ui-audit-wave2-taskB
- Removed no-op `app.onInspector(() => {})` (index.html line 245) that overwrote renderInspector callback (line 177).
- 785 tests pass / 0 fail across groups. Git diff also contained pre-existing colPitch change.

### 2026-11-22_12-35-05_debugger-ui-integration
- main.js exports Debugger; AppController ctor accepts Debugger/DebuggerUI; `_setCircuit` instantiates debugger; accessors getDebuggerStep/Total, isDebuggerAtStart/End, breakpoint CRUD; stepDebugger, runToBreakpoint, seekDebugger; step -> Debugger.next(); reset -> debugger.reset().
- index.html: Toggle BP, Run to BP, bp column input, timeline scrubber. 807/0.

### 2026-11-22_13-13-34_split-inline-script-into-ui-modules
- index.html inline module (lines 126-383) -> `src/ui/browser-app.js` entry.
- 9 view modules: canvas-renderer, inspector-view, debugger-view, code-view, ai-explainer-view, ai-builder-view, io-analyzer-view, placement-view, panel-view.
- node --test: 807/0.

### 2026-11-22_13-23-49_ui-audit-wave3-taskH-leaf-import-grouping
- main.js leaf imports grouped by folder into contiguous blocks (debugger 2, inspector 2, ai block); Debugger added to exports.
- Open: pre-existing IOAnalyzer failures from `src/ai/IOAnalyzer.js:95`.

### 2026-11-22_13-30-28_wave3-taskG-ai-builder-explainer
- AppController: applyCircuit, cache ctor param/getter, builderNumQubits/setBuilderNumQubits.
- ai-builder-view applies built circuit to editor; `#builder-qubits` input. ai-explainer-view uses SparseSummary + shared Cache via main.js.
- 53 tests pass across AppController/AIBuilder/AIExplainer/Cache/SparseSummary.

### 2026-11-22_13-31-26_bloch-sphere-shot-histogram
- Rewrote `src/ui/inspector-view.js`: Bloch canvas with per-qubit subtabs + register overview, arrow colored by S_L; shot text list -> bar chart.
- Histogram.js and Bloch.js unchanged. inspector 27/27, ui 23/23.

### 2026-11-22_13-33-23_io-analyzer-browser-integration-fixes
- IOAnalyzer.js:95 `changedSet.has(virtualColumn+1)` (changedSteps are 1-based).
- io-analyzer-view passes state for sparse summaries; causalChain rendered via join (entries are strings, not `.column`).
- Tests updated changedSteps [0,1]->[1,2]. node --test: 807/0.

### 2026-11-22_13-42-06_readme-browser-ui-status-claims
- README status lines 55-75: browser UI Done for measurement, DnD editor, state displays, breakpoints, explainer/builder, IO Analyzer, Bloch; engine-vs-browser note added. Only README changed. 807/0.

### 2026-11-22_14-12-26_split-ui-audit-and-consolidate-todo
- `docs/Plans/UI Audit.md` moved verbatim to `UI Audit Historical.md`; new `docs/Plans/UI.md` = single live tracker (DONE through 4dd3ef8, QA, consolidated TODO).
- Byte-for-byte integrity check on historical file. 807 passing.

### 2026-11-22_15-31-52_fix-pointer-snapping-gate-centers
- `placement-view.js` snap colOffset 48 -> 80 (labelGutter 48 + colWidth/2 32) so snap maps to gate centres.
- New `test/ui/placement-view.test.js` 8 boundary tests. Full: 815 pass.

### 2026-11-22_15-40-44_wave1-2-placement-coordinate-validation
- `placeGateAt` rejects col<0, col>length, row<0, row>=numQubits with conflict + status feedback.
- 5 new tests. Full: 820 pass. AppController.js 399 lines.
- placement-view and colOffset edits were pre-existing uncommitted changes.

### 2026-11-22_15-49-48_wave1-3-empty-column-gap-semantics
- `_tryPlace` at column k > length creates empty `GateColumn({gates:[]})` gap entries (while loop) then places at k.
- 3 new tests (col 0, col 2, col 5). Full: 823 pass.

### 2026-11-22_16-11-20_unify-browser-placement-drop
- `Interaction.drop()` accepts column/row overrides; column>length now creates gap columns; negative column and row range rejections kept.
- `AppController.placeGateFromCell`: snap 80/48/80/20 then drop; conflict -> status; `_tryPlace` and placeGateFromCell produce identical circuits.
- Full: 835 pass (+6).

### 2026-11-22_16-24-59_app-controller-placement-test
- New `test/ui/AppControllerPlacement.test.js` (4 tests): view-level E2E with DOM shim; palette H at pointer (80,20) -> col0 row0; undo; gap at col2; invalid coords conflict; CNOT ctrl on non-target row.
- Full: 839 pass.

### 2026-11-22_16-37-07_wave2-1-debugger-steptrace-sync
- `AppController.simulate()` routes via Debugger (reset then next loop); falls back to direct StepTrace without Debugger. DebuggerUI state stays in sync.
- 4 new tests. Full: 843 pass.

### 2026-11-22_16-45-24_wave2-2-timeline-breakpoint-validation
- debugger-view `refreshTimeline()`: max = getTimelineMax(), value = getDebuggerStep(); input clamped to [0,max].
- AppController: `_validBreakpointCol`; add/remove/toggleBreakpoint reject negative or >schedule length with status, return false.
- 4 new tests. Full: 847 pass.

### 2026-11-22_17-03-08_breakpoint-persistence-visualization-wave2-3
- debugger-view `refreshBreakpoints()` renders from getBreakpointsWithStatus with breakpoint-active highlight; `#breakpoint-list` added to index.html.
- Breakpoints survive `_setCircuit` if within new schedule length, dropped otherwise; clearAllBreakpoints added.
- 4 new tests. Full: 851 pass. AppController 399 lines.

### 2026-11-22_17-13-03_io-analyzer-cache-boundary-wave2-4
- Empty file (0 bytes).

### 2026-11-22_17-15-10_io-analyzer-cache-boundary-wave2-4
- `IOAnalyzerUI.analyze()` cache key = sha256(JSON{instructions,inputRows,outputRows,numQubits} | step=<step> | io-v1); step=none if no stepTrace.
- Cache hit validates stored stateIdentity; mismatch (pre- vs post-simulation) recomputes.
- 4 new tests. Full: 855 pass.

### 2026-11-22_17-22-09_ai-explainer-per-column-sparse-summaries
- `AIExplainer.buildPrompt` indexes `summaries[instr.virtualColumn]` (was instruction-order counter); explain() cache key adds `stateIdentity`.
- ai-explainer-view: steps trace per virtual column, one SparseSummary per column, restores via seek(priorStep); stateIdentity = JSON(virtualColumns).
- 2 AIExplainer tests + 2 new `test/ui/ai-explainer-view.test.js` tests. Full: 859.

### 2026-11-22_17-30-06_wave2-6-canvas-css-var-resolution
- `inspector-view.js`: 8 canvas ctx styles `var(--simqc-*)` -> theme hex values (borderStrong, textMuted, foreground, accent). DOM style vars left (resolve via CSS).
- New `test/ui/inspector-view.test.js` 3 tests. Full: 862.

### 2026-11-22_17-55-53_bloch-sphere-3d-projection
- drawSphere arrow tip `tx = cx + v.x*R + v.y*R*0.35` (depthScale 0.35) so |i>/|-i> do not collapse to centre; arrowhead from projected length.
- Extracted exported pure `projectBloch(v,cx,cy,R)`. 4 new tests. Full: 866.

### 2026-11-22_18-18-57_browser-integration-test
- New `test/ui/browser-integration.test.js` (370 lines): DOM-shim E2E across 10 areas (startup, palette placement, tabs, debugger, breakpoints, serialize/URL round-trip, AI explainer/builder mocks, IO analyze mock, panel collapse).
- 11 tests. Full: 891 pass.

### 2026-11-22_18-21-47_inspector-view-split
- Split 343-line `inspector-view.js` into `inspector-tabs-view.js`, `inspector-state-view.js` (entropyColor, fmt), `inspector-bloch-view.js` (renderBloch, drawSphere, projectBloch), `inspector-histogram-view.js` (renderShots). Deleted inspector-view.js + its test.
- index.html tabs -> state/bloch; btn-sample -> renderShots. 1:1 mirrored tests. Full: 891/0.

### 2026-11-22_18-38-15_wave3-2-phase-display-state-vector-chart
- inspector-state-view: Phase column (atan2 .toFixed(3) + rad); `renderStateVectorChart` hi-DPI canvas prob bars with ket labels, zero-state message; renderState composites amplitudes + probs + chart.
- Theme colors for canvas. 8/8 pass.
- Open: pre-existing `ai-explainer-view.test.js` failure noted.

### 2026-11-22_18-43-40_histogram-completeness-high-dpi
- `renderShots()`: bar for every basis state incl zero counts, sorted by index; MAX_BARS=256 top-by-count cap when 2^n exceeds; dpr canvas sizing via setTransform; theme.accent/textMuted only.
- 5/5 pass. Full: 895 pass / 1 fail (ai-explainer-view.test, pre-existing, independent of change).

### 2026-11-22_18-44-51_inspector-hierarchy-wave3-1
- Verified tab strip 3 -> 2 (State, Bloch Spheres) across index.html, inspector-tabs-view (default 'state'), inspector-state-view (renderState composite), browser-app wiring, tabs-view test.
- Full suite excl. slow Shor: 874 pass, 1 fail: `ai-explainer-view.test` "builds one SparseSummary per virtual column" (pre-existing, from untracked prior-wave file).


### 2026-11-22_18-51-42_wave-3-4-ai-registry-deletability
- src/ai/registry.js: re-export of 7 ai symbols (AIExplainer, IOAnalyzer, AIBuilder, SparseSummary, AIBuilderUI, IOAnalyzerUI, Cache); main.js ai section = 2 lines (deletability).
- ai-explainer-view.js: dropped `import {SparseSummary, Cache} from '../main.js'`; sparseSummary + cache passed as params.
- browser-app.js passes SparseSummary; tests updated for 4th/5th args.
- Verified: node --check on 6 files; node --test 896/896; main.js 126 lines.

### 2026-11-22_19-27-27_wave3-5-ui-view-test-mirrors
- 1:1 test mirrors for 10 new src/ui/*-view modules (DOM shim, mock AppController); test/main.test.js (exports, sealed gate registry, Cache get/set/has).
- Added public onChange(cb) on src/ai/AIBuilderUI.js and src/ai/IOAnalyzerUI.js so browser-app loads with real leaves.
- Result: node --test 914/914.

### 2026-11-22_20-47-35_ui-3-audit
- Audit of b2f340a (UI Plan U) and 4b867a4 (UI 3) vs baseline 4dd3ef8; rewrote docs/Plans/UI.md to cumulative state (one DONE/QA/TODO).
- QA verdict PARTIAL/FAIL: real-browser acceptance, timeline refresh after import, histogram sampling, non-finite coord validation, optional-leaf deletability, a11y, layout, persistence open.
- Suite 914 pass. docs/Plans/UI Audit Historical.md untouched.

### 2026-11-22_23-34-31_p0-correctness-fixes
- AppController.placeGateAt(): Number.isFinite + isInteger on col/row; removed col > length bound (gap columns allowed).
- setShots(): rejects non-finite/<1 with status, else Math.max(1, Math.floor).
- Added refreshDebuggerTimeline() called at end of _setCircuit (replaces notify()); removed dead _placeGate (file 393 lines).
- debugger-view refreshBreakpoints labels "Step ${column}"; browser-app wires updateDebugStep into onInspector.
- Tests: AppController.test.js, AppControllerPlacement.test.js. node --test 927 pass.

### 2026-11-23_19-00-16_io-analyzer-boundary-test-fix
- Item 5 (I/O Analyzer state boundary) code already in tree: stateBoundary, stateIdentity, setSelectedStep(step, scheduleLength), getBoundaryInfo, reset.
- Only fix: test 'cache key changes when stepTrace.step changes' used step=3 > scheduleLength=2; changed postStep to 2.
- npm test 941 pass, 0 fail, 8 suites.

### 2026-11-23_19-10-19_registry-test-mirror
- Created test/ai/registry.test.js (named exports defined/classes; Cache.sha256Hex known digests; computeKey determinism/version/64-hex; instance get/set/has; no default export). 8/8; npm test 949 pass.

### 2026-11-23_19-12-42_optional-leaf-deletability
- Restore 2-line-diff rule for ai/, inspector/, debugger/: main.js guards `typeof Cache !== 'undefined'`; AppController `if (this._Inspector)`; browser-app null guards on all leaf imports/DOM elements.
- Leaf imports: debugger 2, inspector 2, ai 1 (registry.js). 949 pass.

### 2026-11-23_19-21-46_item-10-browser-integration-test-suite
- Created test/ui/browser-integration-comprehensive.test.js (400 lines, 15 tests) DOM-shim: startup, palette placement/conflicts, canvas repaint, inspector tabs, debugger transport/timeline/breakpoints, code import/export/URL round-trip, AI workflows, I/O analysis, URL routing, panels, shots, public API.
- Only new untracked file. 15/15; npm test 964 pass.

### 2026-11-23_20-11-53_wave4-p0-items-11-14
- Wave 4 P0 items 11–14, AppController.
- Item 11: `getQubitLimitStatus(numQubits)` → `{allowed, advisory, maxQubits}` via `MAX_EPHEMERAL_QUBITS`=20 (`sim/limits.js`). Hard refuse >20 in `resetCircuit()`; advisory 15–20; defensive check in `placeGateAt()`.
- Item 12: `_syncAuxQubitCounts(circuit)` calls `setNumQubits()` on `_aiBuilder`/`_ioAnalyzer`; called from `deserialize()`, `applyCircuit()`, `resetCircuit()`.
- Item 13: pass `cache: this._cache` to `AIBuilderUI`/`IOAnalyzerUI` in `resetCircuit()`.
- Item 14: `getStepTrace()` getter; `ai-explainer-view.js` uses it instead of `app._stepTrace`.
- Test mocks (`MockIOAnalyzerUI`, `MockAIBuilderUI`) gained `setNumQubits()` in both browser-integration tests.
- Result: 964 tests pass; `node --check` clean on modified files.

### 2026-11-24_13-16-59_ui-4-audit
- Audit of f069691 and 1a8e93d vs 4b867a4; excluded b01fdc9. Verified 14 P0 claims via probes; overall browser acceptance FAIL.
- Rebuilt docs/Plans/UI.md (one DONE, one QA, one TODO). No source fixes, no commit.
- Counts: test:ui 156, test:features 207, test:interface 221, npm test 964 pass.

### 2026-11-24_15-09-01_step-trace-split
- Split src/sim/StepTrace.js (432 lines) into step-trace-apply.js (applyColumn, Kernel + GateRegistry imports) and step-trace-compare.js (toleranceFor, compareStates, NORM_TOL_DENSE/SPARSE). StepTrace.js now 341 lines.
- New mirrors: test/sim/step-trace-apply.test.js (Bell state), test/sim/step-trace-compare.test.js.
- test:sim 88/88. Full npm test 884/891; 7 UI failures traced to pre-existing working-tree edits in AppController/Debugger/main.js.

### 2026-11-24_15-19-16_debugger-split
- Split src/debugger/Debugger.js (484) to Debugger.js (236) + debugger-playback.js (reset, next, seek, runToBreakpoint, scrub*) + debugger-breakpoints.js (breakpoint add/remove/toggle/predicate/findStepWhere).
- Pattern: Object.assign(Debugger.prototype, ...). #private fields converted to instance fields (external prototype methods cannot access #private). main.js side-effect imports extension modules; Debugger.js does not import them (avoid circular TDZ).
- Tests: debugger-playback.test.js, debugger-breakpoints.test.js. 135 debugger tests pass. Full npm test 11 UI failures from pre-existing TDZ in src/ui/app-controller-circuit.js:9 (baseline 21).

### 2026-11-24_15-25-33_appcontroller-split
- Split src/ui/AppController.js (428) to 168 lines + app-controller-circuit.js (154), app-controller-debugger.js (75), app-controller-inspector.js (17), app-controller-shots.js (22); method bundles applied via Object.assign after class.
- Self-registering extension pattern rejected: caused TDZ circular-import error and node --test TLA exit 13.
- test:ui 189/189. Full npm test 1008 pass / 20 fail, all in test/debugger/* (pre-existing from Debugger/main/StepTrace edits).

### 2026-11-24_15-31-24_p0-2-shots-input-string-to-number
- browser-app.js:118 Number(ev.target.value); reject non-finite/<=0 with status, keep previous; floor fractions.
- app-controller-shots.js setShots coerces with Number(), same rejection and Math.max(1, floor) clamp.
- Regression test in app-controller-shots.test.js: "1024", "abc", "", "1024.7", "-5". test:ui 190 pass.

### 2026-11-24_15-46-46_p0-5-io-analyzer-boundary-cache
- ioAnalyzerView.js: app._stepTrace -> app.getStepTrace(); boundary select (Final/Virtual step) + step input; forwards stateBoundary/selectedStep to analyze(); status via new app.setStatus().
- IOAnalyzerUI: clearCache uses #cache.clear() (keeps identity); get cache(); final stateIdentity = final@step=<traceStep>.
- IOAnalyzer.enrichWithLLM passes real instructions to explain(); Cache.clear() added.
- test:ai 88, test:ui 191, test:features 233 pass.

### 2026-11-24_16-10-47_p0-4-breakpoint-semantics
- Breakpoint contract: step 0 = |0...0>; step k = state after column k-1; breakpoint at step k halts before column k.
- debugger-view.js adds bp-contract element; index.html explanatory line. Element IDs unchanged.
- debugger-breakpoints.js adds step-aliased methods (addStepBreakpoint etc.); app-controller-debugger status "step" terminology.
- 3 new tests in debugger-breakpoints.test.js. test:debugger 138 pass. npm test 1035/1040 (2 pre-existing: ketLabels, pointerup conflict; pass in isolation).

### 2026-11-24_16-24-40_p0-14-public-controller-api
- Replaced browser-view access to app._stepTrace/_status with public API: getStepTrace() returns read-only facade {step, scheduleLength, numQubits, currentState}; setStatus(msg); getStateBoundary(); getStateAtStep(step) (copied buffers, restores trace position).
- placement-view, io-analyzer-view, ai-explainer-view, browser-app switched to public methods.
- npm test 1041/1041 pass.

### 2026-11-24_16-41-20_p0-7-ai-explainer-grounding-boundary
- aiExplainerView: removed direct Cache import; uses injected cache || app.cache (no new Cache()); summarizeAtBoundary returns dense per-virtual-column summaries via getStateAtStep; boundary selector; context block shows summaries.
- AIExplainer.buildPrompt: one section per unique virtual column (seen-set).
- Tests: test:features 237 pass; 3 renderShots failures pre-existing from P0-6.

### 2026-11-24_16-47-29_p0-6-canonical-shot-histogram
- inspector-histogram-view.js rewritten: initInspectorHistogramView returns {renderShots, setBoundary}; bar width max(12, floor(cssW/len)); horizontal scroll; 256-bar cap with top-256 caption; setBoundary binds to getStateAtStep.
- Histogram moved under State tab (inspector-tabs-view renderHistogram callback); #shot-hist removed from index.html.
- test:ui 201, npm test 1047 pass.

### 2026-11-24_16-59-35_p0-8-optional-leaf-deletability
- main.js: static leaf imports -> dynamic import() in try/catch loadLeaf(path) with top-level await; destructured fallbacks to undefined.
- Debugger/inspector side-effect imports also dynamic. Static re-export replaced by local named export of possibly-undefined bindings.
- browser-app AI guard: AIExplainer && SparseSummary && aiOutput.
- Deletion sims: renamed ai/, debugger/, inspector/ to *.bak; node --check main.js passes for all three. npm test 1047 pass.

### 2026-11-24_17-19-12_p0-13-cache-identity
- AIBuilderUI.clearCache() calls #cache.clear() (preserves injected Cache identity); added get cache().
- IOAnalyzerUI and Cache.clear() already correct.
- Tests: AIBuilderUI.test.js, Cache.test.js. test:features 240 pass; full npm test showed 130 pre-existing failures in untouched modules.

### 2026-11-24_17-20-03_p0-10-real-browser-integration
- Env probe: Node v22.22.1 with WebSocket/fetch, no chromium/chrome/firefox/webkit binary.
- Created test/browser/: browser-probe.js (probeBrowser, launchBrowser with --headless=new), cdp-client.js (minimal CDP over WebSocket), real-browser-integration.test.js (identity probe always runs; integration test t.skip when no browser).
- Test run: 2 tests, 1 pass, 1 skipped. Zero npm deps.

### 2026-11-24_17-21-23_p0-9-registry-dj-sparseSummary
- src/ai/registry.js: barrel replaced by registry facade with lazy get(name)/list()/has() via dynamic import; main.js resolves via registry.get.
- dj.js: TypeError validation on n/oracleGates; new test/algorithms/dj.test.js (9 pass); new test/core/SparseSummary.test.js (8 new; marginals on |00>, |+>, Bell, GHZ).
- npm test 1089 pass, 1 fail (pre-existing app-controller-circuit.test.js:858), 1 skipped.

### 2026-11-24_17-24-49_p0-11-qubit-limits
- sim/limits.js: isAllowed(n) non-throwing guard (MAX_DENSE_QUBITS=12, MAX_EPHEMERAL_QUBITS=20, HARD_CLI_CAP=24).
- deserialize/applyCircuit reject over-limit without mutation; advisory for 15-20.
- cli/cli.js: HARD_CLI_CAP guard before StateVector alloc; 25-qubit input -> exit 1, empty stdout, stderr diagnostic.
- npm test 1091: 1090 pass, 0 fail, 1 skip.

### 2026-11-24_17-36-30_final-p0-verification
- Final npm test 1091: 1090 pass, 0 fail, 1 skip (real-browser), exit 0, ~286.6s.
- git: 34 modified + new untracked splits/tests/logs. Largest src file StepTrace.js 341 lines. No export default, no index.js, no JS var.
- All P0 items (P0-2,4,5,6,7,8,9,10,11,13,14) recorded DONE in docs/Plans/UI.md.

### 2026-11-24_20-03-16-ui-kebab-to-camelcase-rename
- Renamed 13 kebab-case UI modules and their tests to camelCase (e.g. ai-builder-view.js -> aiBuilderView.js, browser-app.js -> browserApp.js); updated imports in browserApp.js, inspectorBlochView.js, index.html, 18 test files.
- test:ui 209/209; test:interface 274/274.

### 2026-11-24_20-04-46_split-app-controller-circuit
- app-controller-circuit.js (174) split into app-controller-placement.js (placeGateAt, placeGateFromCell, _tryPlace), app-controller-gates.js (applyCircuit, _syncAuxQubitCounts, serialize, deserialize), app-controller-structure.js (resetCircuit, _setCircuit); original deleted.
- AppController.js: removed duplicate URLCodec wrapper; imports encode/decode from circuit/URLCodec.js.
- Pre-existing module-level let: GateRegistry.js:25 sealed, main.js:128 cache, browserApp.js:39-41 (not introduced here).

### 2026-11-24_20-33-57_inspector-debugger-visualization
- Renderer.js: CZ phase marker, Toffoli double-control target, SWAP x via swapCross, anti-control hollow dot (controlDot.on), current virtual-column marker, breakpoint markers, row glow from linear entropy SL(q).
- app-controller-inspector: purityGamma(q), gammas(), densityMatrix(q), stateVectorText(); draw() passes purity/entropy/gamma.
- app-controller-debugger: stepPrevious, playPause, runToPreviousBreakpoint, getCurrentVirtualColumn. BreakpointManager per-predicate enabled state; DebuggerUI delegation.
- 1068 pass, 23 Shor skipped.

### 2026-11-24_20-36-37_implement-workflows
- AIBuilder: callOllamaWithRetry, retries only on fetch TypeError; result includes model. AIBuilderUI: model in cache key, setModel(), DEFAULT_MODEL.
- IOAnalyzerUI: validateRowsWithinBounds for setInputRows/setOutputRows.
- main.js: let cache -> const cache = Cache ? new Cache() : null.
- browserApp.js: hashchange listener, visible share URL + copy, import textarea/file picker, edit-time JSON validation, 6-subview code/AI tab strip, localStorage save/load/reset, const viewRefs.
- Tests: test:ai 92, test:ui 209, test:circuit 121.

### 2026-11-24_20-58-19_editor-interaction-workflows
- Interaction.js: _placeGate helper; pure selectCell, getSelectedGate, deleteGate, moveGate, replaceGate (return new Circuit or conflict).
- app-controller-placement: selectGate, moveGate, deleteGate, replaceGate, clearSelection; conflict reasons: unknown gate, coordinate out of range, row occupied in column, insufficient free rows for gate arity.
- AppController: _selectedColumn/_selectedRow, setSelectedEntry, clearSelection, getSelectedCell.
- placementView: cell select, arrow/Delete/Backspace keys (document listener guarded for tests). test:editor 54, test:ui 209.

### 2026-11-24_21-23-33-panels-layout-a11y-ui
- panels.js: applyLayoutRects(viewport) grid tracks (collapsed = 0px), resizeRegion, dockRegion with z-order, saveLayout/loadLayout plain objects.
- Renderer.js: selectedCell/hoverCell/conflictCells, scale/panX/panY transform; conflict tint theme.danger.
- Interaction.js: capturePointer/releasePointerCapture, ghostOffset, dropTarget, setDropTargetConflict.
- index.html: ARIA tablist/tab, aria-live status, labels, canvas role=img, 900px/600px breakpoints.
- browserApp.js: grid tracks, matchMedia, tab keyboard nav, selected palette state, zoom (wheel) and pan (+/-/0), drag-ghost and drop-target overlays.
- npm test 1068 pass, 23 skipped.

### 2026-11-24_21-47-27_simqc-p1-qa-implementation
- Four-wave P1+ QA: W1 camelCase rename, controller split, mutable-state audit; W2 editor selection/keyboard, gate parameter/control toggles, structure ops (addQubitRow, removeQubitRow, addColumn, removeColumn, clearCircuit, newCircuit), gatePalette metadata, renderer symbols, inspector/debugger APIs, AI retry/model, multi-row IO, localStorage/hashchange/tab strip; W3 panels/layout/a11y; W4 README status table and docs/Plans/UI.md rewrite.
- Result: npm test 1068 pass, 0 fail, 23 skipped. test:ui 209, test:interface 274.
- Deleted/renamed listed UI and test files; index.html, GateRegistry.js, main.js, browserApp.js modified.

### 2026-11-25_01-24-32_ui-5-5-2-independent-audit
- Audit of 10bf62a and 457dd08 vs baseline 805bf96, without relying on agent logs. Rebuilt docs/Plans/UI.md (one DONE/QA/TODO). No source fixes, no commit. Historical audit not modified.

### 2026-11-25_02-57-02_real-browser-integration-investigation
- No browser binary found (checked chromium, chromium-browser, google-chrome(-stable), firefox(-esr) on PATH and /usr/bin, /opt/google/chrome/chrome). probeBrowser returns found:false.
- Documented real-browser limitation in docs/Plans/UI.md QA; DOM-shim tests = supplemental only. Real-browser test file not modified.
- npm test 1091: 1068 pass, 0 fail, 23 skipped (22 Shor + 1 browser probe).

### 2026-11-25_03-13-35_split-browser-integration-test
- Split browser-integration-comprehensive.test.js (401) into test/ui/browser-integration.test.js (337; core) and test/ui/browser-ai-io.test.js (187; AI + IO). Original deleted.
- npm test 1137 pass, 0 fail, 23 Shor skipped.

### 2026-11-25_03-13-46_split-app-controller-tests
- Split test/ui/AppController.test.js (618) into app-controller-placement.test.js (396), app-controller-gates.test.js (275), app-controller-structure.test.js (131, renamed from stale app-controller-circuit.test.js which mirrored a non-existent module, deleted); AppController.test.js now 187.
- npm test 1137: 1114 pass, 0 fail, 23 skipped.

### 2026-11-25_03-20-19_split-serializer-roundtrip-test
- test/cross-validation/serializer-roundtrip.test.js (410 -> 389): round-trip tests, collectFixtures, assertKeyOrder.
- New serializer-validation.test.js (264): fromJson rejection cases (format, version, bitOrder, numQubits, columns, unexpected fields, malformed gate/control).
- npm test 1114 pass, 0 fail, 23 skipped.

### 2026-11-25_03-40-17_p1-qa-completion
- Group A: no browser runtime; limitation documented in docs/Plans/UI.md; DOM-shim tests kept as supplemental.
- Group B: split 3 oversized test files (see prior logs). Deleted stale app-controller-circuit.test.js and browser-integration-comprehensive.test.js.
- docs/Plans/UI.md: P0-9 DONE, file-size test items DONE. npm test 1098 pass, 0 fail, 23 skipped.

### 2026-11-25_18-35-01_io-analyzer-view-consolidation
- ioAnalyzerView.js rewritten (134 lines) as sole I/O browser wiring: comma-separated row inputs, boundary select + step, validates rows, analyze({stateBoundary, selectedStep, state}), renders result, causal chain, sparse top-k; uses flattenCircuit.
- browser-ui-io.js reduced to thin wrapper (12 lines) delegating to initIOAnalyzerView.
- npm test 1097 pass, 1 fail (pre-existing 'browser-app imports and wires DOM without throwing'), 23 skipped.

### 2026-11-25_18-51-40_p0-7-ai-explainer-grounding
- aiExplainerView.js: virtual column vc grounded at state step vc+1 (state after column vc); final boundary uses targetStep so final state included.
- AIExplainer.explain() cache key includes model (DEFAULT_MODEL 'qwen2.5:3b').
- Tests: AIExplainer.test.js cache keys with '|qwen2.5:3b' suffix. 17/17 pass.

### 2026-11-25_18-52-39_p0-4-breakpoint-terminology-step
- Added step-alias methods across BreakpointManager (incl. clearStepBreakpoints), debugger-breakpoints.js, app-controller-debugger; legacy column methods kept.
- index.html and debuggerView.js: bp-column -> bp-step; label "Breakpoint step:".
- test/debugger + app-controller-debugger: 151 pass.

### 2026-11-25_18-55-23_fix-p0-8-main-js-deletion-safe-ai
- main.js: const registry = aiMod?.registry; ternary guard on each registry.get() so missing ai/ yields undefined instead of TypeError.
- cache line already safe. test/main.test.js 3 pass.

### 2026-11-25_18-57-51_p0-14-debugger-readonly-facades
- AppController debugger and debuggerUI getters return read-only facades exposing only query methods.
- Class-level comment: _-prefixed props are private; aiBuilder/ioAnalyzer/cache are controlled feature instances.

### 2026-11-25_19-04-21_p0-13-cache-invalidation
- Cache.clearByPrefix(prefix) added (preserves instance identity).
- IOAnalyzerUI: #cachePrefix = 'io:'; keys namespaced io:<sha256>; clearCache uses clearByPrefix.
- test/ai/IOAnalyzerUI.test.js key assertions updated to io:<64hex>. npm test 1098 pass, 0 fail, 23 skipped.

### 2026-11-25_19-08-46_wave-3-renderer-state-markers
- AppController.notify() builds full render payload (circuit, purity, selectedCell, currentVirtualColumn, breakpoints, pointer) to render/inspector/code callbacks.
- app-controller-inspector draw() carries same fields. canvasRenderer.js onRender destructures payload; adds breakpointMarker, currentColumnMarker, czPhase Z, swapCross/swapLine, controlDot (filled vs anti), targetCircle CNOT vs Toffoli.
- node --check and 26/26 tests pass.

### 2026-11-25_19-13-03_primary-export-aliases
- Primary-export aliases: dj.js (deutschJozsa as dj), SparseSummary.js (marginals as SparseSummary), browser-ui-tabs (initTabStrips as browserUiTabs), browser-ui-canvas (initCanvasInteraction as browserUiCanvas), browser-ui-io (initIOAnalyzer as browserUiIo), browser-ui-ai (initAIViews as browserUiAi), browser-ui-storage (initStorageAndHash as browserUiStorage).
- test:algorithms dj + SparseSummary: 17/17 pass.

### 2026-11-25_19-15-20_primary-export-aliases
- Split controller bundles renamed to appController* (appControllerPlacement, appControllerGates, appControllerStructure, appControllerDebugger, appControllerInspector, appControllerShots) with legacy alias exports (placementMethods etc.).
- Removed duplicate clearSelection from placement bundle (kept in AppController class); kept gates replaceGate (more complete).
- 7 files node --check; 105 tests in 7 suites pass.


### 2026-11-25_19-24-13_p0-qa-completion
- Finished docs/Plans/UI.md TODO in 4 waves. Wave0: split browserApp.js (756) into browser-ui-{tabs,canvas,io,ai,storage}.js; browserApp.js slim orchestrator 261 lines.
- Wave1 P0-4/5/7: notify() payload {circuit,purity,selectedCell,currentVirtualColumn,breakpoints,pointer} (fixes destructure crash); IOAnalyzerUI honors selectedStep; AI Explainer grounds vc at state vc+1; cache key includes model; step-oriented breakpoint aliases, #bp-column -> #bp-step.
- Wave2 P0-8/13/14: main.js null-guards ai/ leaf; Cache.clearByPrefix; io: cache prefix; debugger/debuggerUI read-only facades.
- Wave3: renderer draws breakpoint/currentColumn markers, czPhase, swap cross/line, control dots, CNOT vs Toffoli targets. Wave4: appController* primary exports, dup-method/unused-import cleanup, README status fixes.
- Result: npm test 1133 total, 1110 pass, 0 fail, 23 skipped (Shor).

### 2026-11-25_19-29-07_ui-plan-p0-qa-done
- docs/Plans/UI.md updated (203->206 lines): P0-4/5/6/7/8/13/14 marked DONE; QA verdict FAIL -> "limited" (code-level PASS, no browser runtime).
- TODO trimmed of completed P0 items; P0-9 [x], P0-10/11 remain. No source or test changes.

### 2026-11-27_18-05-18_simqc-remaining-qa-implementation
- Groups A-I of UI.md TODO. Wave1 audit blockers B-01..B-11: DJ oracle parameterized by n; step-trace-apply/compare renamed camelCase; SWAP-with-controls check; GateRegistry tuples frozen; CLI cap via isAllowed(n); new test/cli/cli.test.js (25q refused, 24q allowed); SparseSummary k/probThreshold validation; dead src/core/SparseSummary.js deleted; registry.js rethrows non-missing errors.
- Wave3 P0-02 MAX_SHOTS=100000; P0-05 ioAnalyzerView currentState getter; P0-07 top-16 terms; P0-11 20q Builder cap via getQubitLimitStatus; P0-13 cache hit/miss in I/O UI; Q-02 15 filename->export aliases; Q-04 single URLCodec.
- Wave4+ editor/panels: E-03 canvas keyboard traversal; E-06/07 row/col buttons, Clear vs New; V-04 density matrix per row; V-08 transport buttons; C-04/06/07; P-01 resize wired; P-03 responsive 320x568..1280x720; P-04 layout save/load.
- Result: 1143 tests, 0 fail, 23 skipped. 42 files changed. Not committed.

### 2026-11-27_19-05-01_simqc-qa-impl-e04-e05-v10-c12
- E-04: new src/ui/browser-ui-gate-controls.js (control count, control/anti rows, target2 chooser, rad/deg param editor with live preview, Apply/Cancel via setGateParameter). #gate-properties panel added.
- E-05: rad/deg toggle + apply/cancel; controller setGateParameter already at app-controller-gates.js:78-109.
- V-10: new src/ui/browser-ui-debugger-predicates.js; predicate add/enable/disable/remove/clear-all in app-controller-debugger.js; #bp-predicates section.
- C-12: Subcircuits palette populated (Bell, QFT2, Grover2) in src/editor/gatePalette.js; placeSubcircuitAt in app-controller-placement.js; browser-ui-subcircuits.js.
- Result: 1162 tests, 1139 pass, 0 fail, 23 skipped. Open: P-02, Q-05, P0-08, G-01, C-13.

### 2026-11-27_22-20-40_fix-real-browser-test-harness
- test/browser real-browser-integration test fixed to pass under npm test: cdpClient resolver call (resolver.resolve(msg)); evaluate returns res.result.value; wait for http://127.0.0.1 href (about:blank readyState issue); SELECTORS #bp-column -> #bp-step; failure path uses http://127.0.0.1:1.
- browserProbe: startStaticServer() serves over HTTP (Chromium blocks file:// nav); forceful kill() so process exits.
- Result: real-browser 2 pass; npm test 1140 pass, 0 fail, 22 skipped. Only test/browser changed.

### 2026-11-27_22-50-45-fix-ui-drag-drop-panel-issues
- Ghost offset sign fixed (p.x - go.x) in browser-ui-canvas.js updateDragFeedback; snap shadow hidden on invalid row/col.
- placementView pointerdown picks existing gate; pointerup calls app.moveGate for canvas origin, placeGateFromCell for palette origin (fixes duplicate-on-drag).
- Collapsed panels kept in grid at COLLAPSED_SIZE 28px with .collapsed class; resize bugs: pointerCapture -> hasPointerCapture(), leftRegion.width -> rect.w; tab overflow "..." in browser-ui-tabs.js.
- 1139 pass; 1 pre-existing Chrome-dependent failure.

### 2026-11-29_15-48-54-fix-remaining-ui-issues
- Ghost centered under cursor (p.x - w/2, p.y - h/2). Move-vs-duplicate: pointerdown uses app.selectGate() to pick existing gate, else palette entry, else clear.
- Main panel collapse removed (COLLAPSIBLE set excludes PANEL_MAIN). Right/bottom resize handles added (resize-main-right, resize-main-bottom); hasPointerCapture early-return removed.
- Tab overflow switched to dropdown listing hidden tabs.
- 1139 pass; 1 pre-existing Chrome failure.

### 2026-11-29_15-58-18-fix-resize-tab-palette-issues
- placementView uses interaction.getSelectedGate() (app.selectGate cleared _selectedEntry, blocking palette drop).
- positionResizeHandles() in browserApp.js sets handles dynamically (left/right full height, bottom spans main width); z-index 50 so q0/q1 labels render.
- Tab dropdown clamps horizontally to strip bounds. 1139 pass.

### 2026-11-29_16-20-16_fix-real-browser-test-stale-chromium
- Stale Chromium on hardcoded port 9222 made waitForDebuggingPort attach to old instance showing chrome-error page.
- Fix: browserProbe freePort() via pkill, 500ms grace; fixed ReferenceError (resolve out of scope).
- Real-browser 2 pass; npm test 1140 pass, 0 fail, 22 skipped. Only browserProbe changed.

### 2026-11-29_16-30-07_fix-real-browser-test-cross-platform-port
- Replaced pkill freePort with net-based isPortAvailable(port) and findAvailablePort(preferred) (OS-assigned fallback).
- launchBrowser() returns actual bound port; real-browser test uses harness.port instead of DEBUG_PORT.
- Verified with stale Chromium on 9222. npm test 1140 pass, 0 fail, 22 skipped.

### 2026-11-29_17-43-56_browser-operate-prompt-to-scripts
- Copied /tmp/kilo/browser-operate-prompt.md to scripts/browser-operate-prompt.md with usage-manual header for CDP harness operation by agents.

### 2026-11-29_17-48-18_unmovable-panel-title
- index.html: #panel-main .panel-title sticky (top 0, z-index 20, theme background) so title stays pinned while main panel (overflow auto) scrolls/zooms.

### 2026-11-29_18-22-25_debugger-inspector-subtabs
- Added Debugger tab to Inspector strip (#tab-debugger). New src/ui/inspectorDebuggerView.js (transport, step readout, timeline, BP list, predicates; renderDebugger()).
- Wired into inspectorTabsView.js and browserApp.js; standalone debuggerView.js and its toolbar deleted. Tests: inspectorDebuggerView.test.js replaces debuggerView.test.js.
- 1161 pass, 0 fail. browserApp.js 482 -> 454 lines (lint over-400 is pre-existing).

### 2026-11-29_22-24-36_drag-ghost-cursor-alignment
- Ghost shown on pointerdown after Interaction.pick, not on first pointermove.
- Ghost/drop-target were canvas-offset (offsetX/Y in viewport-absolute); now position:fixed from clientX/Y. Drop cells mapped with canvasToClient (zoom-aware); sizes scale with zoom.

### 2026-11-29_22-59-19_snap-shadow-centering
- #drop-target top-left was at cell centre (half gate off). Now subtracts half scaled drop size; matches canvas/Renderer.js (label gutter 48, column 64x40, pitch 80/48).
- Primed on pointerdown via interaction.snap(...) with shared SNAP geometry.
- Verified headless Chromium: shadow centre = cell centre (249,184); ghost centre = cursor.

### 2026-11-29_23-08-04_move-gate-no-palette-selection
- Bug: placementView moveGate only ran when palette entry set; loaded JSON circuit with no selection silently dropped drags.
- Fix: pointerup branches on pickOrigin first; placeGateFromCell only for palette placement. Regression test in test/ui/placementView.test.js.
- Verified: H row 0 -> 1 rewrites JSON to "target": 1.

### 2026-11-29_23-16-16_arm-ghost-on-palette-click
- browser-ui-canvas.js armGhost(entry, clientX, clientY): arms ghost on palette click; document pointermove keeps it under cursor; disarm on canvas pointerup and Escape.
- browserApp.js palette click calls canvasUi.armGhost(app.getSelectedEntry(), ...).

### 2026-11-29_23-32-38_clear-palette-selection
- Palette selection + armed ghost cleared on: successful place (placementView clears app selection then onPlace), outside-canvas pointerdown, Escape.
- browserApp.js clearPaletteSelection(); clearSelection guarded for DOM-free mocks.

### 2026-11-29_23-47-07_resize-handles
- positionResizeHandles(): left/right handles top 0 to bottomH (no overlap with bottom panel); bottom handle left 0 right 0.
- Drag direction fixed: right uses resizeStartRWidth - dx; bottom uses resizeStartBHeight - dy.
- Verified 1400x900: right 260 -> 322px; bottom 140 -> 182px.

### 2026-11-29_23-56-42_inspector-tab-content-routing
- Bug: inspector views always rendered into #inspector-content inside #tab-state; Bloch/Debugger panes empty.
- Fix: inspectorTabsView resolves #tab-<active>; renderBloch(targetEl) and renderDebugger(targetEl) take optional target, keep single-arg API for tests.
- Verified Bloch (4 children, canvas) and Debugger populate correct panes; no console errors.

### 2026-11-30_00-03-17_inspector-header-single-row
- index.html wraps .panel-title and #tab-strip in .panel-head flex row; border/margin removed in header scope. Panel stays 150px.
- Verified title and strip share row centre y~439.5; Bloch still populates.

### 2026-11-30_00-07-23_inspector-tab-overflow
- Bug: strip shrink-to-fit (flex 0 1 auto) measured ~187px, hiding Bloch/Debugger behind "..." falsely.
- Fix: .panel-head .tab-strip flex 1 1 auto; min-width 0. Verified clientWidth 653px, no .tab-more. 1140 pass, 0 fail.

### 2026-11-30_00-14-05_shots-state-tab-status-cleanup
- Shots input/Sample moved inside #tab-state after #inspector-content (was visible on all sub-tabs).
- .status:empty hidden; reset/new circuit clears status instead of "Ready..." text (app-controller-structure.js; test updated).
- Verified Shots only in State tab. 1140 pass, 0 fail.

### 2026-11-30_00-21-13_bloch-subtab-inline
- inspectorBlochView.js: "Bloch Sphere" title and Register/Qubit sub-tab strip in one flex .panel-head row. Verified shared row centre y~460. 1140/0.

### 2026-11-30_02-52-53_symbol-gates-and-shadows
- CNOT, CZ, SWAP, Toffoli render symbol only (⊕, Z, ×, ⊗) plus control lines/dots; palette keeps text buttons.
- New src/canvas/gateSymbols.js (gateSymbol, hasSpecialSymbol) with 1:1 test. Renderer skips gate box for symbol gates.
- Drag ghost/shadow render translucent glyph for symbol gates; placementView picks actual gate name when moving.

### 2026-11-30_09-01-35_cnot-glyph-centering
- Glyph ⊕ drawn down-left: canvasRenderer had default textAlign/baseline and hardcoded -4/+5 offsets.
- Fix: bold 13px, textAlign center, textBaseline middle at exact cell centre. Renderer adds gateId to targetCircle so Toffoli renders ⊗ not ⊕. Symbol colour from g.color (selection/hover/conflict).

### 2026-11-30_09-11-35_single-circle-glyphs
- targetCircle stroked radius-7 arc plus glyph (two concentric circles). Now glyph only (bold 16px centred). Control dots stay small filled dots.

### 2026-12-03_08-36-22_panel-toggles-in-editor-bar
- Collapsed side panels were 28px and their toggle clipped; panels could not reopen.
- Replaced per-panel buttons with VS Code-style left/bottom/right trio in Circuit Editor top bar (index.html). Collapsed panels hide children; toggles show selected state (browserApp.js applyLayout).

### 2026-12-03_08-46-55_saved-circuits-as-subcircuits
- New src/ui/browser-ui-circuit-library.js tracks open doc (name + last-saved Circuit). New/open-other prompts Save/Discard/Cancel <dialog> when unsaved.
- Saved circuits in localStorage 'simqc-subcircuits-v1', published via AppController setUserEntries/allEntries/findEntry; subcircuit:true entries placed as subcircuits.
- Palette: dblclick edit, right-click delete. Save button, Ctrl+S, dirty dot "•". Export/Import Subcircuits JSON.
- Pure helpers in src/editor/subcircuitLibrary.js; tests subcircuitLibrary.test.js, browser-ui-circuit-library.test.js. Panel-toggle highlight switched to querySelectorAll (fixed browserApp.test mocks).

### 2026-12-03_13-05-18_collapsible-palette-categories
- Core/Extensions/Subcircuits palette groups collapsible. AppController._renderPalette wraps groups in .palette-group with .palette-group-header; _toggleCategory(); state in _collapsedCategories Set (survives re-render).
- Header click stopPropagation (no ghost re-arm). CSS added to index.html. 1162 pass, 0 fail, 22 Shor skipped.

### 2026-12-03_13-23-15_consolidate-imports
- src/main.js: single GateRegistry import + one combined re-export; merged Interaction.js re-exports. placementView import path fixed to ../editor/Interaction.js.
- Layering verified (no circ->gates edge, no inter-leaf imports). 1162 pass.
- Pre-existing lint over-cap: browserApp.js 477, IOAnalyzerUI.test.js 402.

### 2026-12-03_13-46-47_fix-lint-errors-split-files
- Lint errors: browserApp.js 476 > 400; IOAnalyzerUI.test.js 401 > 400.
- browserApp layout/resize engine moved to new src/ui/layout.js (initLayout) -> 392 lines. IOAnalyzerUI boundary tests moved to test/ai/IOAnalyzerUIBoundary.test.js -> 276 lines. Added test/ui/layout.test.js.
- Lint 0 problems across 198 files; 1164 pass.

### 2026-12-03_14-25-55_fix-file-naming-conventions
- Renamed 17 kebab src files to PascalCase/camelCase (debugger-breakpoints -> DebuggerBreakpoints, app-controller-* -> AppController*, browser-ui-* -> BrowserUI*); old files kept as export * re-export wrappers.
- 4 kebab test/support files renamed (harnessHelpers, pythonEnv, browserProbe, cdpClient). 11 new mirrored tests.
- Added missing primary exports: basis, param, measurement, gateSymbols, analytic, limits, stepTraceApply, stepTraceCompare.
- Lint 235 files 0 problems; 1296 pass, 22 Shor skipped.

### 2026-12-03_15-17-20_subcircuit-boxes
- Implements docs/SUBCIRCUIT_PLAN.md phases 0-5 (part of 6). Gate gains rowSpan, subcircuit, rows getter; GateColumn disjointness over spanned rows.
- Circuit: frozen subcircuits table, withColumns, withSubcircuits, withRows(n, columns?); validates missing refs, rowSpan mismatch, overflow, cycles.
- Flatten.js rewritten: recursive inlining with row shift, Outer/Inner breadcrumb, shared virtualColumn per top-level column (B4). Serializer: optional subcircuits table, {subcircuit,target,rowSpan} boxes; version stays 1; cycles/undefined refs rejected.
- UI: Interaction.placeBox returns conflicts instead of throwing (B1); hit-test/move/delete cover all rows; Gate Properties "Edit subcircuit". Library: saved circuits kept as-is; built-ins Bell/QFT2/Grover2 read-only from algorithms/ (B2); removed duplicate BrowserUISubcircuits.placeSubcircuit (B5).
- Not done: debugger step-over box, collapse/expand, "import as X (2)" conflict offer.

### 2026-12-03_15-50-59_ui-phase1-blocker-fixes
- Gate property edits inserted duplicate column (withColumnAt inserts); now replace in place (AppControllerGates._withColumnReplaced).
- New src/ui/isEditableTarget.js: global key handlers no longer swallow input typing/Ctrl combos.
- Interaction.moveGate: same-cell drop no-op; controls/target2 translated by row delta; right-click no drag; History.push skips duplicate circuits.
- Gate Properties: theta double degree conversion fixed; setGateTarget2; setControlCount keeps anti-controls.
- Debugger: added isPredicateBreakpointEnabled/setPredicateBreakpointEnabled/clearPredicateBreakpoints; toggle flips enabled; runToBreakpoint advances before check; checkBreakpoints skips copy when none enabled.
- AI Builder applies on status ok; I/O output via textContent (HTML injection); Serializer rejects non-identifier gate names.
- Ctrl+S overwrite guard via AppController.documentEpoch, History.reaches. bindResize deduped in layout.js (releasePointerCapture threw on click). ai/registry + main.js loadLeaf no longer reject on missing leaf.
- Verified: lint 238 files; 1342 pass, 22 skipped; share-link loads no console errors.

### 2026-12-03_16-47-56-io-analyzer-line-breaks
- index.html: .io-row flex-wrap wrap; .io-output overflow-wrap anywhere (replaces break-all). Newlines kept via inline white-space pre-wrap in ioAnalyzerView.js:23 (kept out of CSS because theme.test forbids "white" word).
- theme, ioAnalyzerView, BrowserUIO tests 14/14. Pre-existing aiExplainerView and qiskit-vs-simqc failures unrelated.

### 2026-12-03_16-50-41_ai-markdown-preview
- New src/ui/markdownPreview.js renderMarkdown(md): zero-dep headings, bold, italic, code, fenced blocks, lists, blockquotes, links, hr, HTML escape.
- aiExplainerView.js: aiPreview div, showText()/showMarkdown(); aiOutput textContent still populated. CSS .ai-preview in index.html.
- test/ui/markdownPreview.test.js 17 tests pass. Cross-validation failures environmental.

### 2026-12-03_16-58-42_merge-worktrees-to-main
- Merged 3 worktrees with --no-ff: fix-io-analyzer-ui-overflow, move-local-storage-to-subtab, add-markdown-preview-to-ai-explainer (lyrical-voyage had uncommitted changes, committed first).
- index.html merge conflict in .io-row/.io-output and .ai-preview; resolved keeping both. main 6 commits ahead of origin.
- Pre-existing failures: Qiskit path bug (C:\\C:\\), aiExplainerView gate-keys test (also fails at 11c45de).

### 2026-12-03_17-03-11_ai-gap-report
- Created docs/ai.md: gap/priority report for src/ai/. 12 gaps in P0-P3.
- P0: SparseSummary buffer copy, IOAnalyzer.enrichWithLLM discards analysis, fragile extractJson, cache key inconsistency.
- P1: Ollama health check, model fallback, in-memory cache, unconditional marginals, hardcoded num_ctx. P2: streaming, qubit limits, template versioning, per-step boundary. P3: batch warm, differential tests, sparse identity in key.
- Constraints: zero inter-feature edges, zero DOM, deletable leaf.

### 2026-12-03_17-08-06_fix-p0-c-d-ai-leaf
- P0 C: AIBuilder.extractJson rewritten: scan from first {, brace match with string/escape tracking, first complete object; SyntaxError on none/unbalanced; code fences kept.
- P0 D: AIBuilderUI.build uses Cache.computeKey(prompt|numQubits|model|BUILD_CACHE_VERSION) instead of sha256Hex (CONVENTIONS §11).
- Tests: AIBuilder.test.js (prose-wrapped, first-of-many, unbalanced, none), AIBuilderUI.test.js key match.
- npm run test:ai 99/99; lint 0 problems 240 files. Full npm test: 7 environmental failures (cmath_ref path doubling, cli.js module-not-found path doubling, Qiskit, aiExplainerView keys).

### 2026-12-03_17-16-50_p0-ab-ai-fixes
- P0 A: SparseSummary.sparseSummary removed O(2^n) Float64Array copy; reads via state getRe(i)/getIm(i) (zero-alloc, CONVENTIONS §7). computeMarginals accepts facade or raw buffers (static marginals(re,im,n) kept).
- P0 B: IOAnalyzer.enrichWithLLM now passes composed prompt to new AIExplainer.explainPrompt(prompt, options) (Ollama call, content cache, deterministic fallback). Test mocks explainPrompt and asserts forwarding.
- test:ai 94 pass; lint 240 files 0 problems. Only failures: qiskit-vs-simqc and aiExplainerView.test.js:153 (pre-existing).

### 2026-12-03_17-18-39_merge-worktrees-into-main
- Committed uncommitted changes in glistening-dresser (b7deca8 "fix(ai): robust JSON extraction and Cache.computeKey in AI builder") and superficial-rondeletia (1057869 "feat(ai): explainPrompt caching and zero-allocation sparse summary"); both based on a4a9aaa; disjoint files, merged cleanly; main at 23ab80c, 3 ahead origin.
- test:ai 99/0. Qiskit failures environmental; aiExplainerView keys failure pre-existing. Local only, not pushed. Worktrees removed.

### 2026-12-03_17-20-54_ui-phase2-selection-model
- Armed palette entry separated from selected canvas gate: selectGate no longer arms; getSelectedGateEntry feeds Gate Properties; clearArmedEntry clears armed only. Clicks in #gate-properties keep selection.
- AppController.onChange multi-listener; _setCircuit drops vanished selection, stops playback, carries predicate BPs (with enabled) to rebuilt debugger.
- Keyboard: arrow cursor over empty cells; Enter places (placeGateFromCell picks when idle); Escape cancels drag; Ctrl+Z/Shift+Z/Y; undo/redo buttons disable.
- Drag robustness: pointer capture, cancel on pointercancel/lostpointercapture. Startup restore becomes undo baseline (resetHistory). Ctrl+S ignored with save dialog open. UI suite 375 pass.

### 2026-12-03_17-25-52_ui-phase3-canvas-rendering
- New src/editor/gridGeometry.js: single source for column/row pitch, label gutter, snap offsets, cellCenter, boxHeight; renderer, placement, snap, drop overlay use it.
- Zoom = render scale (app.setViewScale / canvasToWorld) not CSS transform; wheel zoom only with Ctrl; canvas grows; touch-action none.
- Renderer: SWAP connector, Toffoli glyph, hollow anti-control ring, control lines use gate colour and stop at box edges, label clamp with theta second line, markers after gates; breakpoints mapped to editor columns; removed canvas->ui import.
- Verified headless Chromium DPR 2: no label collision, no console errors.

### 2026-12-03_19-29-50_ui-phase4-inspector-pipeline
- Trace seeks to final step for <=14 qubits; larger stay at step 0 with "Compute now" (heavyReadoutsEnabled / enableHeavyReadouts) for purity/density matrices.
- simulate()/runToBreakpoint() notify once (_batched); purity cached per (trace, step); Play stops on BP.
- State tab top-16 by probability ("N more"), Inspector.topAmplitudes bounded selection; densityMatrix math moved from UI controller to Inspector.
- Debugger DOM built once; Prev/Step/Run disabled at ends; invalid BP input rejected.
- Bloch: stale subtab reset, oblique y projection, register grid, DPR-aware. Histogram: per-(circuit,step,shots) cache, binary-search sampleHistogram.
- Tabs: hidden tabs unhidden before overflow measure; ResizeObserver; "..." menu clicks real tab.
- AI/IO builder and analyzer created once, resized on circuit change; builder button disabled while running (stale guard); fetch timeouts. JSON editor keeps unapplied edits; #status moved out of collapsible panel.

### 2026-12-03_19-33-10_merge-worktrees-into-main
- Committed uncommitted changes in accidental-pheasant and repeated-silverfish (both detached f2bc334, 2 ahead of main); merged into main.
- Conflicts in src/ai/AIBuilder.js and AIExplainer.js resolved: keep health-check + model-fallback (accidental-pheasant) and num_ctx plumbing (repeated-silverfish). Worktrees removed.
- Lint 213 files 0 problems. npm test: env failures only (Qiskit C:\\C:\\ path; aiExplainerView pre-existing on c5b3c2b).

### 2026-12-03_19-47-39_ui-phase5-layout-a11y
- layout.js: viewport via getBoundingClientRect (was never called); resize handles hidden in stacked narrow layout and when region collapsed; 100dvh.
- Toolbar moved out of role="tab" titles; panel titles plain headings; tab buttons ids + aria-labelledby; aria-labels on undo/redo; canvas role application; labelled property inputs; unit toggle real button; title ellipsis; dead CSS removed.
- Debugger "Reset" renamed "Rewind"; Local Storage "Reset Circuit" -> "Clear Saved Data" (only clears persisted data).
- Load Layout applies immediately (shadowed var fixed). Copy/share: clipboard API with execCommand fallback, real status; URL fragment cleared after load.

### 2026-12-03_20-04-40_ui-phase6-hygiene
- Deleted 17 kebab-case export* shims in src/ui and src/debugger plus kebab test twins; distinct placement cases folded into AppControllerPlacement.test.js.
- Deleted dead aiBuilderView.js, codeView.js, BrowserUISubcircuits.js (+ wiring, tests).
- Filename-matching named exports added (BrowserUICanvas, AppControllerGates, Renderer, layout, panelView); toolbox modules (geom, kernel, GateRegistry, Layout, gatePalette) keep function exports.
- main.js no module-level mutable state: createShell() builds panelModel/history/interaction/catalog/cache, called from browserApp. Fixed stale Debugger.js comments.
- Lint 200 files 0; npm test 1208 pass, 22 skipped.

### 2026-12-03_20-31-38_ui-review-followup-step1-regressions
- Predicates panel dead: initDebuggerPredicates ran before attach; lookups scoped to container (document fallback for stubs).
- Sample button resample: AppController.resample() bumps sample epoch in histogram cache key.
- Entanglement row glow capped 0.22 opacity; status messages fade after 6 s; toolbar sticky under editor title.
- "Clear Saved Data" -> "Clear Saved Circuit" (clears circuit key only); no false success on failure. Selection change redraws canvas.
- Lint clean; npm test 1211 pass, 0 fail, 22 skipped. Remaining: steps 2 and 3.

### 2026-12-03_20-43-45_ui-review-followup-step2-partials
- _setCircuit syncs AI builder / I/O qubit counts (+ Row; undo/redo no stale). moveGate fallback keeps controlOn anti flags.
- Keyboard: Enter places at cursor; cursor drawn as hover on empty cells.
- Regimes: per-qubit readouts auto only <=12 qubits (spec), on-demand above; draw() no unused gammas, purity once; 15-20 advisory after edits; histogram checks sample cache first.
- Renderer uses gridGeometry defaults; label gutter 64; swapLine colour; current-column marker centred.
- Bloch orthographic projection matches equator ellipse; tests rewritten. onRender/onInspector/onCode multi-listeners. JSON editor keeps edits until circuit changes. AI Explain disabled while running; negative I/O step rejected. Delete key removes focused user subcircuit.
- New InteractionMove.test.js. lint 201 files; 1213 pass.

### 2026-12-03_20-47-51_ui-review-followup-step3-tests-hygiene
- Restored lost placement cases as test/ui/AppControllerPlacementCells.test.js (gridGeometry snap, occupied row, insufficient rows, out-of-range, append).
- Play-until-BP test polls instead of 1 s sleep. main.test.js checks createShell() instances differ.
- Removed dead tab-* keydown loop in browserApp.js; debugger status "Rewound"; runToBreakpoint no double hit; kebab refs fixed in docs/STUDY_GUIDE.md.
- Left: limits.evaluate stderr advisory; text-wrap nowrap (theme test forbids "white"); alias exports in docs/NamingIssues.md pending user decision.
- lint 202 files; 1218 pass, 22 skipped.

### 2026-12-03_21-05-13_fix-naming-violations
- Resolved docs/NamingIssues.md section 1 + duplicate exports: renamed primaries to match filename, removed aliases.
- Renames: Renderer.js (renderCircuit -> Renderer); six AppController*.js mixins (appControllerX -> AppControllerX); eight BrowserUI*.js (init* -> BrowserUIX/layout/panelView); canvasRenderer.js (initCanvasRenderer -> canvasRenderer); ioAnalyzerView.js (initIOAnalyzerView -> ioAnalyzerView).
- Lint 0 problems; npm test 1218 pass, 22 skipped.

### 2026-12-03_22-45-04_local-storage-subtab
- New "Local Storage" subtab in #code-ai-tab-strip; .localstorage-section moved into #tab-local-storage. Button ids unchanged (btn-localstorage-save/load/reset, btn-layout-save/load, btn-subcircuits-export/import).
- Only index.html changed. Pre-existing failures: missing cli/cli.js (cross-validation), Rx gate-description assertion.

### 2026-12-04_00-39-02_test-suite-hardening-p0-p2
- Suite 1262 -> 1498 tests, 0 fail. Infra: scripts/lint.js rewritten with exported rules (catches export-from, dynamic import(), DOM globals in engine, trailing newline); test/scripts/lint.test.js fixtures.
- test/discardability.test.js deletes each leaf in temp copy and runs Bell via CLI. run-tests.js passes explicit *.test.js, fails on empty glob. CI: lint + test on Node 22. Helpers test/helpers/{mulberry32,randomCircuit,naiveReference}.js. Cheap Shor math un-skipped.
- Bugs (failing-first tests): Evaluator/stepTraceApply ignored anti-controls (Evaluator delegates to applyColumn); rows >= numQubits, dup controls, control==target, NaN/Inf theta accepted (CLI NaN state exit 0); kernels range/disjoint guards; compareStates NaN/length; Matrix.isUnitary used squared Frobenius; dj.js multi-gate oracle column threw; Inspector.topAmplitudes(0) crash; timeline scrub cache skipped callbacks; IOAnalyzer dropped columns on ephemeral traces; AIBuilder retries default 1 (should 3) and no gate/row validation; URLCodec inflateRaw accepted corrupt input; subcircuit tables null-prototype; measurement injectable rng, throws on zero norm.
- New coverage: kernel vs Kronecker differential (n=1..6), Serializer/URL round-trips, StepTrace dense==ephemeral, chi-square measurement, CLI stdout/stderr contract, unitarity table, Grover/QFT/DJ exact, teleportation, purity/Bloch invariants, History seeded model.
- Known gaps: URL < 150 chars spec for 15x5 not met (~344 mixed, 158 for 15xH); UI P3 not done.

### 2026-12-04_00-59-53_ui-subfolders
- Moved flat src/ui files (+ mirrored tests) into shell/, canvas/, details/, panel/, style/, controller/, sidebar/ via git mv. Imports rewritten (src, test, main.js, index.html, probe scripts); test:ui and test:interface globs updated; FOLDER_STRUCTURE.md Group 4. No behaviour change.

### 2026-12-04_01-05-31_design-tokens-themes
- CSS moved from index.html to src/ui/style/{tokens,shell,controls}.css. tokens.css --simqc-* for [data-theme=dark] (default) and light; type scale, 4px spacing, radii, gate-family colours. Head script sets data-theme from localStorage pre-paint.
- theme.js exports darkTheme, lightTheme, themes, getTheme, getActiveTheme, themeToCssVariables; theme stays dark palette. Canvas/inspector use getActiveTheme().
- New shell/themeToggle.js (#btn-theme, persisted) with tests; tokens.test.js checks tokens.css matches theme.js. Controls restyled VS Code-like.

### 2026-12-04_01-07-47_ai-p1-3-4-5
- P1 #3 Cache persistence: optional storage adapter (write-through) in src/ai/Cache.js; FileSystemStorage (node:fs, one .json per key). Default memory-only unchanged.
- P1 #4: includeMarginals flag (default true) in SparseSummary.summarize()/sparseSummary(); false returns marginals: null (skips O(2^n x n) pass).
- P1 #5: num_ctx option in AIExplainer.explain() and AIBuilder.build() (default 4096; was DEFAULT_NUM_CTX hardcode).
- 133 AI tests pass; lint 213 files. Pre-existing cross-validation/aiExplainerView failures.

### 2026-12-04_01-14-51_command-backbone
- New src/ui/commands/ (CommandRegistry, keybindings, CommandPalette, registerAppCommands, commandButtons), mirrored tests in test/ui/commands/.
- All toolbar/keyboard actions are registered commands; one document keydown dispatcher replaces handlers in placementView, BrowserUICanvas, browserApp (undo/redo, Escape), BrowserUICircuitLibrary (Ctrl+S).
- Toolbar tooltips show shortcut from registry. New: Ctrl+Shift+P and F1 palette, Ctrl+Enter simulate, F10 step, Shift+F10 back, F8 play/pause.

### 2026-12-04_01-20-18_shell-activity-status-output
- index.html: title bar (brand, #doc-name dirty dot, command search box Ctrl+Shift+P), left activity bar, bottom status bar.
- New shell/Tabs.js (replaces BrowserUITabs.js and overflow dropdown), shell/ActivityBar.js + sidebar/SidebarViews.js (Gates, Library, Run & Debug placeholder), shell/StatusBar.js + statusBarItems.js, panel/OutputLog.js + outputView.js (timestamped Output tab), shell/layoutStore.js (restore before first layout, autosave key simqc.layout.auto).
- Local Storage content moved into Library sidebar view (ids kept). AppController.onStatus(cb): once listener exists only errors toast. Collapsed panels show .panel-expand.
- Fixed double inspector render (duplicate onInspector listener removed).

### 2026-12-04_01-30-20_canvas-reads-like-circuit
- Renderer: row lines behind gates, |0> labels beside qN, column ruler (1-based, headerHeight option; breakpoint marker moved to ruler via src/canvas/rulerItems.js), minColumns 8 for blank circuits, empty-state hint, family tint/outline (src/canvas/gateFamily.js, theme keys).
- gridGeometry rulerHeight added; cellCenter and snap.rowOffset include it.
- placementView hover highlight; GateHoverCard (src/ui/canvas/) after 400 ms via gateHoverInfo.js (interim; Phase 4 injects metadata). Ruler click -> AppController.toggleColumnBreakpoint(column).
- Palette glyphs (paletteGlyph in gateSymbols.js, sidebar/paletteButton.js); zoom controls in toolbar bound to view.zoom* commands.

### 2026-12-04_01-36-36_direct-manipulation
- True palette drag: new src/ui/sidebar/PaletteDrag.js drives placementView drag state machine; click arms; Shift+click sticky (setArmSticky/isArmSticky).
- Placed gates stay selected (selectGate + clearArmedEntry). Auto controls/target2 use free rows nearest target (new src/editor/freeRows.js; Interaction._placeGate and AppControllerPlacement._tryPlace).
- Control dot drag and Alt+click cycle none -> control -> anti -> none via pure src/editor/controlEdit.js; AppController.cycleControl/moveControl.
- placementView is sole canvas pointer state machine; BrowserUICanvas only renders ghost/drop and zoom (pointerTo, setDropVisible, update). conflictCells wired via setConflictCells.

### 2026-12-04_01-49-06_selection-clipboard-context-menus
- Pure model: src/editor/Selection.js (cells/rows/column ranges; union, resolve), src/editor/hitTest.js (ruler/row label/cell/empty, rubber band), src/editor/clipboard.js (copy, delete, paste merge/insert, duplicate).
- Pure transforms: src/circuit/circuitEdits.js (insertRowAt, removeRowAt refusing used rows, insertColumnAt, removeColumnAt, shiftGate incl. boxes/controls/target2); src/circuit/circuitGroup.js (groupIntoSubcircuit; refuses straddle/empty/duplicate name).
- AppControllerSelection mixin: multi-selection in _multi, clipboard copy/cut/paste/duplicate/delete/select all, groupSelection, row/col insert/remove, replaceGateWith. Render payload carries selection, rubberBand.
- Canvas: src/canvas/selectionItems.js; src/ui/canvas/selectionView.js (row-label click, Shift extend, ruler range, rubber band, right-click). Commands in registerEditCommands.js (Ctrl+C/X/V/D/A/G, row.*/column.*, edit.replaceWith.<Gate>). ContextMenu in src/ui/shell/ContextMenu.js; contextMenuItems.js. Group name via window.prompt (promptName).

### 2026-12-04_01-56-58_phase3-step0-fixes
- scripts/run-tests.js glob supports * and ? in any segment (test/ui/*/*.test.js).
- Step-trace readers moved to AppControllerTrace.js mixin (+ test) to restore file headroom.
- Main toolbar one compact nowrap row (icon buttons, row/col group, separators, Clear as danger, zoom/theme right); DOM ids unchanged.
- GateHoverCard placed below hovered cell (flips above, clamps to viewport) via anchor rect from placementView; tests added.
- FOLDER_STRUCTURE.md updated for phase 1-2 files.


### 2026-12-04_02-09-49_step-readouts-overlays
- Amended SOURCE_OF_TRUTH 2.2/3.2/7.1: readouts as canvas overlays fed by injected provider.
- New src/inspector/StepReadouts.js: P(1), Bloch vec, linear entropy per qubit per step; Dense snapshots, Ephemeral current step; memoised. Exposed as Inspector.readouts.
- Controller readoutsAt(step)/currentReadouts() (null w/o inspector or when heavy readouts deferred); draw payload carries readouts.
- Renderer: right gutter (gridGeometry.readoutGutter); items in src/canvas/readoutItems.js painted by src/ui/canvas/readoutPainter.js; row glow fainter; hover legend readoutLegend.js via GateHoverCard.

### 2026-12-04_02-16-29_playhead-state-ribbon
- Ruler 36px: breakpoint strip, column numbers, playhead label band; gridGeometry rulerStrip/rulerBand; hitTest zone 'breakpoint'|'number'.
- Playhead between columns: AppControllerDebugger.getPlayheadBoundary; new canvas/playheadItems.js replaces currentColumnMarker.
- Ruler: number click seekAfterColumn; strip click toggles breakpoint; command column.seekAfter.
- State ribbon: canvas/ribbonItems.js, AppControllerRibbon mixin, command view.cycleRibbon, shell/ribbonStore.js persistence; hidden w/o Inspector or Dense trace.

### 2026-12-04_02-22-38_floating-debug-toolbar
- UI overhaul step 3: floating DebugBar (src/ui/canvas/DebugBar.js), top-centre: Restart/Step back/Play-Pause/Step/Run to end/Run to bp, scrubber with ticks, "step k / N".
- Commands debug.restart/step/stepPrevious/playPause/runToEnd/runToBreakpoint/clearBreakpoints; keys F5, F10, Shift+F10, F8, Ctrl+Home, Ctrl+End.
- AppControllerTransport mixin: runToEnd, memoised getChangedSteps, Debugger.onBreakpointHit reporting.
- Bottom Debugger tab -> "Breakpoints"; Run & Debug side-bar lists breakpoints (ui/sidebar/RunDebugView.js).
- Fixed Sample (resample) resetting debugger step. Bar hidden w/o Debugger.

### 2026-12-04_02-24-28_ai-p2-8-and-9
- P2 #8: PROMPT_VERSION='1' in src/ai/AIExplainer.js, included in explainPrompt and explain() cache keys.
- P2 #9: buildPrompt()/explain() accept stateBoundary 'final'|'step' and selectedStep; step mode filters instructions to virtualColumn <= selectedStep.
- Tests in test/ai/AIExplainer.test.js (cache key, boundary filter, clamp). 137 AI tests pass, lint 213 files.
- Full npm test: only env failures (Windows paths in cmath_ref.py/cli.js, qiskit).

### 2026-12-04_02-26-58_debug-bar-dock-ruler-overlap
- Bug: sticky dock in src/ui/style/controls.css had height 0 + negative margin; floating bar covered column numbers.
- Fix: dock reserves 30px row. Headless verify of readouts, ribbon, legend, leaf absence.

### 2026-12-04_02-34-57_gate-info-metadata
- New src/gates/gateInfo.js: frozen table (fullName, family, summary, detail, onZero/onOne, Bloch action, matrix) for I X Y Z H S T Rx Ry Rz Cu1 CNOT CZ SWAP Toffoli; getGateInfo, gateDescriptions, tupleToEntries.
- AIExplainer hardcoded GATE_DESCRIPTIONS replaced by options.gateDescriptions (3-entry fallback). gateHoverInfo.js reads injected table.
- New src/ui/details/formatComplex.js (formatComplex/formatReal/formatPhase): pi-fraction, 1/sqrt2, decimal fallback.
- CNOT/Toffoli "X box" without inspector: not reproduced; regression test AppControllerNoInspector.test.js.

### 2026-12-04_02-36-44_merge-worktrees-into-main
- Committed + merged worktrees scrawny-umbra (464cfbe -> ca55183: stateBoundary, PROMPT_VERSION) and implement-p2-6-and-7 (e14fa0d -> 9f7718b: src/ai/ollama.js extraction, HARD_CLI_CAP guard, streaming).
- Conflict in AIExplainer.js resolved by keeping both feature sets; both branches on base 08ec8fa.
- 65 AI unit tests pass; full npm test failures env-only (qiskit, aiExplainerView "X-axis rotation" assertion with Ollama running). Worktrees removed.

### 2026-12-04_02-43-19_details-panel
- Phase 4 step 2: right panel replaced by contextual Details (#details-content) built by src/ui/details/DetailsPanel.js; pure models (detailsKind, gateCard, columnCard, rowCard, summaryCard, gateWords, angleControl, ketLabel) + DOM renderers.
- Gate card: metadata, matrix, theta slider -2pi..2pi with pi presets, numeric + rad/deg, debounced preview as one undo step, controls editor, SWAP target 2, replace dropdown, subcircuit Edit.
- Column card: before->after diff via getStateAtStep/stepAfterColumn. Row card: Bloch, P(0)/P(1), purity.
- AppControllerDetails mixin: beginGesture/endGesture, setControlPolarity, addControlAt, removeControlAt. CNOT/CZ/Toffoli/Cu1 control count locked.
- index.html: removed left Gate Properties + right tab strip; bottom panel gained Code and Insights tabs.

### 2026-12-04_02-47-03-complete-p0-p1-ai-backlog
- All P0/P1/P2 AI backlog done; only P3 remains (docs/ai.md updated).
- P1-#3 cache persistence: FileSystemStorage (src/ai/Cache.js) wired in src/main.js via loadLeaf; node:fs only if process.versions.node; cache dir .dump/ai-cache; const + async IIFE (no module mutable state). Deleting ai/ degrades to in-memory; ~2-line main.js diff.
- Verify: 158 AI tests pass (node --test test/ai/ used here); full npm test 1488 run, 70 fail all env (qiskit, aiExplainerView Rx assertion).

### 2026-12-04_02-52-45_bottom-panel-readouts
- State tab: single amplitude table (stateTable.js model + inspectorStateView.js): big-endian ket, magnitude bar, phase disc, pi-fraction, probability; density matrices in Advanced.
- Row click -> app.setHighlightBasis; Renderer marks rows (basisBitFlags.js); Details basis card (basisCard.js, basisCardView.js).
- Bloch tab: one sphere per qubit (blochGridView, blochGridPainter, blochProjection); inspectorBlochView.js removed.
- New Shots tab: Sample, histogram, "Measure once" (AppControllerShots.measureOnce, last 10, measureOnceView.js).
- Bottom panel default 140 -> 260px (max 520).

### 2026-12-04_02-58-30_details-column-numbering
- Bug: ruler labels 1..N but Details column card / gate location used 0-based.
- Fix: column + 1 in src/ui/details/columnCard.js and gateCard.js. Rows stay 0-based (q0..).

### 2026-12-04_03-03-58_phase5-step0-polish
- formatComplex plain e^(i..) text; compact column diff; Bloch captions nowrap; State tab "State readouts unavailable" w/o inspector; shots histogram bars capped 48px, height 190.
- Layout autosave key bumped to .v2; removed "Panel" header; VS Code-style bottom tabs.

### 2026-12-04_03-07-09_analysis-models
- Pure models in src/ui/analysis/: Scope (Selection + step, describe), Condition (basisProb/qubitP1/entanglement/step; allocation-free evaluate; parse/serialize), Result (normalize/validate/error/pending), AnalysisRegistry (register/list/applicableFor/run; "Analyze: <title>" commands).
- Entanglement = 1 - |Bloch|^2. Columns 1-based; step = columns applied.

### 2026-12-04_03-14-06_p3-items-10-11-12
- P3 #12: AIExplainer cache key includes sparse identity (numQubits, k, probThreshold); test per param.
- P3 #11: test/cross-validation/ai-builder-differential.test.js (new): Mock Ollama -> Bell (n=2) and GHZ (n=3) via AIBuilder -> CLI stdin/stdout -> compare to naive O(4^n) reference.
- P3 #10: static AIExplainer.warmCache(jobs, options) batch API; per-job ok/error, TypeError non-array; 4 tests.
- Fixed harnessHelpers.js Windows doubled C:\C:\ path via fileURLToPath.
- Lint 216 files; AIExplainer 25/25; differential 2/2; cli+differential 12/12.

### 2026-12-04_03-18-27_insights-panel-analyses
- Insights tab: unified InsightsPanel.js (scope chip, analysis buttons, Generate box, AI status chip + model picker, ResultCard list). Hover sets highlights -> canvas selectionItems.js highlightItems.
- Analyses in src/ui/analysis/analyses/*: explain (per-column state fix), explainAI (SparseSummary, strict option), influence (IOAnalyzer), findStep (ConditionBuilder), verify (analytic Bell/GHZ/QFT/basis), generate (AIBuilder preview Apply/Discard).
- New leaf src/ai/OllamaStatus.js (GET /api/tags), status-bar "AI: online/offline/not installed"; wiring src/ui/shell/insightsSetup.js.
- Removed BrowserUIAI.js, BrowserUIO.js, aiExplainerView.js, ioAnalyzerView.js, ai.explain/build/analyze commands.

### 2026-12-04_03-26-45_unified-breakpoints
- AppControllerBreakpoints mixin: conditional breakpoints from Condition model (ids cbpN), adapted to debugger predicate (re, im, step); disabled column bps parked in app model; drops conditions not fitting row count.
- BreakpointsView (side bar) replaces RunDebugView; ConditionBuilder hosted (applyLabel option). Removed bottom Breakpoints tab, inspectorDebuggerView, BrowserUIDebuggerPredicates.
- Commands debug.addConditionalBreakpoint, debug.disable/enableAllBreakpoints. Pause text "Paused: <label> at step N".
- Persistence: breakpointStore (FNV-1a of canonical JSON key, newest 20), breakpointPersistence.

### 2026-12-04_04-00-00_phase6-welcome-examples
- Document tab strip (Welcome + current doc, dirty dot, subcircuit breadcrumb); Welcome view; Examples side-bar (ExamplesView.js); Help commands (registerLearnCommands.js).
- Example catalog src/examples/exampleCatalog.js injected by main.js; "What to look for" note in Details summary.
- Only one document open at a time (no multi-doc).

### 2026-12-04_07-54-04_address-p0c-p1-5-ai-changes
- P0-C: AIBuilder.extractJson rewritten: try each '{' candidate, brace-match, return first valid JSON.parse. Fixes '{' in prose before real JSON.
- P1-5: AIExplainer.explain() forwards num_ctx to callOllami (model-fallback loop, ~line 344), as AIBuilder.build already did.
- 133 ai tests pass; lint 213 files.

### 2026-12-04_08-27-41_ai-p2-6-7-implemented
- Shared Ollama networking extracted to src/ai/ollama.js (constants, checkOllamaHealth, listOllamaModels, selectModel, callOllami) to dedupe and keep <400 lines.
- P2 #6 streaming: callOllami stream:true + options.onChunk (NDJSON from /api/chat); forwarded by AIExplainer.explain and AIBuilder.build.
- P2 #7: AIBuilder.build rejects numQubits > HARD_CLI_CAP (24) before Ollama call.
- Tests test/ai/ollama.test.js + streaming/max-qubit cases. 154 AI tests pass.

### 2026-12-04_11-46-53_phase6-walkthroughs-glossary-shortcuts-docs
- Walkthrough engine (progress in localStorage), walkthroughDefs (Superposition, Entanglement, Interference, Phase kickback), walkthroughContext, canvasRegionRect (canvas:<region> targets), WalkthroughView coach mark, walkthroughSetup, registerWalkthroughCommands.
- Glossary (term table, markTerm, termSpan, GlossaryTip). ShortcutSheet + registerHelpCommands ("?" key) from CommandRegistry.
- Row card shows Bloch vector, purity, linear entropy. README "browser UI" section; SOURCE_OF_TRUTH 7.1 / FOLDER_STRUCTURE updated. CSS style/learn.css.

### 2026-12-04_12-06-12_phase6-review-fixes
- Bug: glossary.js markTerm assigned node.dataset (throws strict mode on real DOM) -> Details/State crashed. Fix: assign only when missing.
- Bug: doc tab kept "Untitled" after Save as subcircuit. Fix: BrowserUICircuitLibrary onRelabel -> re-render tabs.
- Bug: Code-tab JSON load / undo / new while Welcome showing left Welcome covering canvas. Fix: learnSetup.js brings doc forward on epoch change.
- Example text ASCII |0> -> |0⟩; ShortcutSheet "Menu" label, de-duplicated "Category:" prefixes.
- Leaf-deletion checks for ai/ and debugger/ passed; src/main.js restored byte-identical.

### 2026-12-04_12-14-38_merge-fern-trampoline-into-main
- Committed fern-trampoline worktree as d50ac17 (warmCache, sparse cache-key, CLI path fix, differential test, agent log); fast-forward merged; worktree removed.
- main ahead of origin/main by 1; npm test no new failures vs base b54b48d.

### 2026-12-04_12-18-59_phase5-verification-fixes
- Browser-verified Insights actions, conditional/column bps, run-to-bp messages, Run & Debug list.
- Bug: debug-bar scrubber 6px input padding -> thumb misaligned ~8px vs ticks. Fix: padding 0, ticks inset 7.5px centred.
- Scope chip always shows step ("whole circuit, after step k"); Scope.fromSelection clamps to totalSteps (optional param).
- Convention: "step" = debugger position k of N; "column" = canvas column.

### 2026-12-04_12-22-57_fixed-control-count-guard
- Verified via CDP real input (palette click/drag, rubber band, ctrl+C/V, Alt+click, theta slider, ruler seek, Add Qubit Row, undo).
- Bug: Alt+click / Details controls editor / control drag on CNOT, CZ, Toffoli, Cu1, SWAP could add/remove control -> stepTraceApply throws "CNOT requires exactly one control".
- Fix: AppControllerPlacement._editControls refuses control-count changes on those gates (conflict 'fixed-control-count'); anti-flip and control move still allowed. Test in test/ui/controller/AppControllerControls.test.js.

### 2026-12-04_12-37-40_ui-overhaul-review-fixes
- Fixes each with regression test: moveGate past-end destination; arming parked bp removes from disabledSteps; _setCircuit carries bps via _carryBreakpoints (out-of-range wait and re-arm on undo); _pauseInfo cleared on change.
- _bumpDocumentEpoch resets bps, cond bps, selection, highlightBasis, pause info; breakpointPersistence reloads per epoch, try/catch restore; breakpointStore.load filters non-objects, adds remove().
- replaceGateWith keeps wiring via editor/rewireGate.js. Library restore baselines parent on refreshed item. WalkthroughView refresh only on content change. isEditableTarget yields to focusable containers. DocumentTabs parent pop re-render. shell/safeStorage.js. getChangedSteps memo keyed on StepTrace.filledSnapshots. Show Shots Tab command.

### 2026-12-04_13-35-28_merge-origin-main
- Merged 13 incoming AI commits. Conflicts in AIExplainer.js (kept health-check, fallback model, streaming + strict/gateDescriptions) and test/ai/AIExplainer.test.js (deduped fetch-mock helpers, <400 lines).
- npm test 2017 pass, 0 fail.

### 2026-12-04_13-48-02_architecture-fixes-injection-debugger-lint
- browserApp(deps) no longer imports main.js; main.js exports browserDeps(); index.html passes it; data-app-ready on <html>.
- Debugger UI moved to ui/shell/debugSetup.js (null w/o leaf); gated on app.hasDebugger().
- scripts/lint.js ui-layering rule: ui/canvas/editor/state may not import main.js, algorithms/, examples/. editor/gatePalette.js hand-builds QFT2/Grover2.
- Deleted scripts/probe*.mjs, browser-operate-prompt.md, browser-probe.js, cdp-client.js.

### 2026-12-04_14-07-33_step-column-single-mapping
- New src/ui/controller/stepColumnMap.js (makeStepColumnMap, stepToBoundary, columnToStep, appliedColumn, stepLabel). Routed all "where am I" labels through controller describeStep(); labels like "after column 3 (step 3/5)".

### 2026-12-04_14-15-44_physics-bloch-handedness-purity-explain
- P1: rotateBloch right-handed (det +1; +y into screen at yaw 0); Details sphere, pole labels, canvas mini-disc y marker follow. Test det +1, x cross y = z.
- P2/P4: ui/details/purityWords.js single definition: |r|, gamma=(1+|r|^2)/2, S_L=(1-|r|^2)/2, classifier.
- P3: Condition entanglement uses S_L in [0,0.5] (rowEntropy.js); scale 'sl'; legacy conditions halved on parse.
- P5: analysis/columnEffects.js relative phase changes + entanglement created/destroyed in Explain.
- P6: Verify reports nearest candidate, fidelity |<psi|phi>|^2, verifyDifference.js. P7 bitOrderHint chip. P8 q0-style labels. P9 purityGammas null above dense limit; readoutsDeferred; click calls enableHeavyReadouts.

### 2026-12-04_14-33-54_editing-save-library-cursor-clipboard
- E1: Ctrl+S Save Circuit (Library, name dialog first time), Ctrl+Shift+S Save As, Save as Subcircuit separate.
- E2: Library side-bar list (sidebar/LibraryView.js) over hidden library.* commands; View: Reset Layout.
- E3: ui/shell/storageKeys.js names all localStorage keys (simqc. prefix + version), migrates old keys.
- E4: _validateSelection clamps selection/highlights/hover/anchor/cursor/conflict after circuit change.
- E5: keyboard cursor kept by controller, drawn on empty cells (cursorItems/cursorPainter), may move past end.
- E6: sidebar/nameDialog.js in-app dialog. E7: Save/Open/Import/Export, Measure Once, Sample, Replace Gate With, AI Choose Model commands; circuit.rewind alias of debug.restart.
- E8: F5 Debug: Continue / Run to Breakpoint. E9: copy/cut mirror canonical JSON to system clipboard; paste adopts foreign JSON; dashed footprint preview.

### 2026-12-04_14-38-39_learn-walkthrough-fixes
- walkthroughDefs rewritten to real interaction: Entanglement single-click CNOT, auto control, tolerant CNOT check q0/q1 either direction; Phase kickback CZ or Cu1 theta=pi; Interference H, Z, H. Steps gained show(app, ui), final, observe.
- walkthroughContext reads state at current debugger step; final steps jump playhead to end.
- Engine no auto-advance: notify() records passed; Next needs it; skipStep().
- WalkthroughView Show me/Next/Skip/Exit, draggable, minimise; coachPlacement.js avoids target and bottom panel. WelcomeView single qubit chooser.
- New tests coachPlacement, walkthroughFlows (drives real AppController).

### 2026-12-04_14-53-50_layout-a11y-fixes
- Editor column = head (doc tabs, toolbar, debug bar; flex none) + scrolling #editor-scroll body.
- Details before/after stacked per-basis list (probabilityDelta).
- Row labels/readouts pinned to canvas edges (ui/canvas/stickyGutters.js, stickyPainter.js); bottom height 30% of app, 180..360px.
- Narrow <=900px: side panels become drawers; bottom starts collapsed.
- ARIA: activity bar tablist, doc tabs aria-controls, live toast, canvas label + cellDescription.js; command palette focus trap (shell/focusTrap.js); splitters role=separator; Toast.js auto-dismiss 6s.

### 2026-12-04_15-01-15_examples-size-selector-shor-advisory
- X1: Grover (n=2..5, marked |11..1>, floor(pi/4 sqrt N) iterations, multi-controlled Z) and QFT (n=2..5, input |5>) as sized entries; default n=3; card selector (ui/learn/exampleCard.js), withSize().
- X2: Shor example shor(15, 7, {t:3}) from src/algorithms/shor.js (untouched); 12 qubits, Dense, ~20ms; peaks 0,2,4,6 at 1/4 (r=4). Default t=8 needs 17 qubits.
- X3: src/sim/limits.js pure: sizeTier(n) (0 n<=12, 1 for 13-14, 2 for 15-19, 3 for 20), sizeAdvisory(n). Advisory to Output once per tier crossing; warning status-bar item (statusbar-warn).
- Lint 484 files; npm test 2149 pass.

### 2026-12-04_15-06-08_docs-sync-ui-overhaul
- Docs only (D1). FOLDER_STRUCTURE.md rewritten to real tree; README UI section corrected; SOURCE_OF_TRUTH 3.2/7.1 updated; stale refs in ai.md, SUBCIRCUIT_PLAN.md, NamingIssues.md, STUDY_GUIDE.md.
- docs/Plans and docs/AGENT_LOGS untouched. npm test 2149 pass, lint clean.

### 2026-12-04_15-18-03_final-fix-round
- Gated ruler hover ghost/cursor on debugger; cursor synced with selection; stale clipboard no longer overrides newer copy after failed write; theme inline script reads simqc.theme.v1 (guard test).
- Context menu lists Delete last; Find step cancels when other analysis runs; CNOT coach targets canvas:column-N; plain-language example blurbs.
- Empty-column step ambiguity kept as smallest-count convention.

### 2026-12-04_21-37-49_study-guide-ui-sync
- docs/STUDY_GUIDE.md M8 rewritten to VS Code-style layout; per-folder src/ui map; M9/M10 where visible controls live; M11 adds AIBuilderUI.js, IOAnalyzerUI.js, OllamaStatus.js, ollama.js.
- Path fixes: SparseSummary.js moved to ai/; Gate.js/SubCircuit.js -> GateColumn.js, circuitEdits.js, circuitGroup.js; stepTraceApply.js / stepTraceCompare.js renames. "ESLint + CI" -> scripts/lint.js.

### 2026-12-04_21-39-25_empty-column-playhead-label
- Bug: ruler click on empty column labelled "after column j" (last non-empty) since empty columns add no step.
- Fix: controller _boundaryPref (set by seekAfterColumn) used by describeStep/playhead/ruler while step unchanged; other step change resets. stepColumnMap.resolveBoundary(map, step, preferred).
- Tests stepColumnMap.test.js, AppControllerRibbon.test.js.
- Browser (CDP port 9470) checked Entanglement CNOT card no overlap; Bloch orientation |+>/|i> consistent across Details, grid, mini-disc. No code change.

### 2026-12-04_21-42-13_toolbar-overflow-bottom-panel-breakpoint-dot
- #main-toolbar no longer wraps; pure shell/toolbarFit.js + ToolbarOverflow.js (ResizeObserver) hides trailing buttons into "More" ContextMenu.
- adaptiveBottomHeight ~40% app height, clamp 220..420, ≤ half; only while height is legacy 260 default. Bloch cell size via ui/panel/blochCellSize.js (112..220).
- Breakpoint dot r 3->5; ruler strip 10->16px; ruler height 36->42.

### 2026-12-05_00-33-36_final-inspection-fixes
- Engine: test/debug checkNorm hook (SOURCE_OF_TRUTH 4.5/9.2): {checkNorm:true} throws on NaN/Infinity, renormalizes on drift >1e-9; off by default; test/sim/stepTraceApply.norm.test.js. Dense verify() no longer moves trace; gate control objects frozen; subcircuitClosure null-prototype table.
- Load: GateRegistry.assertRegisteredGates(); deserialize/applyCircuit validate before replacing (failed import overwrote circuit before).
- CLI: streamed output, byte-identical; 24-qubit RangeError fixed; write errors to stderr, non-zero exit.
- main.js: AI cache storage awaited (was unused promise); loadLeaf no longer swallows real errors.
- Lint: stripCode understands regex literals; export let flagged.
- Editor/debugger, AI (stale build ignored, IOAnalyzer cache null summary fix, callOllami throws on streamed error), UI (markdown link XSS fix, storage migration keeps breakpoint index, layout validated all-or-nothing, etc.).
- Conventions: frozen filename facades added to 39 files; IOAnalyzer let->const. Docs renames DEAD_CODE_2026-12-03.md, UI_AUDIT_HISTORICAL.md.
- Not changed: GateRegistry module tables (FOLDER_STRUCTURE API), leaf removal zero-line via loadLeaf. npm test 2225 (2216 pass, 9 skipped Shor). Lint 491 files.

### 2026-12-05_00-52-31_remove-dead-ascii-geom
- Deleted src/circuit/Ascii.js, src/canvas/geom.js + mirrored tests (unused). Docs references removed. npm test 2201 pass.

### 2026-12-05_01-18-04_dead-code-and-import-cleanup
- Scratch tools in .tmp/ (scan.js, deadcode.js, locals.js, imports.js, fiximports.js; not in repo).
- Removed dead ccz in exampleCatalog, unused locals, unused imports; merged 25 duplicate imports, hoisted 9 late imports, dropped export from 16 unused symbols, removed commandPalette alias and gateAntiControlCount.
- Deleted re-export shims test/cross-validation/harness_helpers.js and python_env.js. Dynamic edges (loadLeaf, import()) treated as using all exports. npm test 2201 pass.

### 2026-12-05_01-32-23_test-only-exports-and-rename
- Renamed src/editor/gatePalette.js -> gateCatalog.js (+ test).
- GateRegistry.js, Layout.js, kernel.js kept as documented toolbox exceptions.
- Triaged 90 test-only exports (3 Haiku subagents): dropped 12 trivial (playheadLabel, columnPitch/rowPitch, tupleToEntries, teleportationResource, controlText, HOVER_DELAY_MS, formatTime, hasHighlights, BLOCH_LEGEND, parentTabId, themes). Removed PHASE_*/snapCell from main.js.

### 2026-12-05_01-40-13_underscore-prefix-rule-remove-facades
- CONVENTIONS rule: `_`-prefixed files need no filename-matching export.
- Removed 55 unused facade/alias exports (frozen facades, export-as aliases, Evaluator static class). Renamed 55 source files + tests to _name.js via script rewriting importers, headers, paths, docs. npm test 2196 pass.

### 2026-12-05_01-44-25_underscore-kernel-registry-layout-ollama
- Renamed kernel.js, GateRegistry.js, Layout.js, ai/ollama.js (+ tests) to _ names. Removed unused ollama facade. Dropped primary-export allowlist from scratch auditor. npm test 2196 pass.

### 2026-12-05_01-48-13_underscore-main-and-debugger-mixins
- Renamed src/main.js, debugger/DebuggerPlayback.js, DebuggerBreakpoints.js (+ tests) to _ names; updated importers, index.html, loadLeaf paths, scripts/lint.js MAIN_FILE, package.json test globs. npm test 2196 pass.

### 2026-12-05_02-04-28_insights-providers-and-generate-pane
- ai/ leaf: src/ai/_provider.js maps {kind:'ollama'|'openai', baseUrl, apiKey?} to endpoints (Ollama /api/tags,/api/chat; OpenAI /models, /chat/completions, Bearer, SSE). options.provider accepted by OllamaStatus, AIExplainer, AIBuilder, AIBuilderUI, IOAnalyzer. qwen2.5:0.5b fallback only for Ollama.
- ui/panel: AIStatus.js provider mgmt (built-in "Ollama (local)" + OpenAI-compatible in localStorage simqc.ai.providers.v1, simqc.ai.provider.v1, simqc.ai.models.v1).
- New AIConnectionBar.js, ProviderManager.js (cost disclaimer), GeneratePane.js, _providerStore.js, _domHelpers.js; InsightsPanel composes Analyze + Generate panes; insightsSetup ai.manageProviders.
- npm test 2244 pass; docs FOLDER_STRUCTURE, SOURCE_OF_TRUTH updated.

### 2026-12-05_02-09-21_rename-ollamastatus-to-providerstatus
- OllamaStatus.js -> ProviderStatus.js (class + test) since it probes any provider; injected param ollama -> providerStatus in insightsSetup.js, AIStatus.js. Docs updated; historical logs untouched.

### 2026-12-05_02-11-24_rename-generic-ollama-identifiers
- _ollama.js -> _providerClient.js. callOllami->callProvider, checkOllamaHealth->checkProviderHealth, listOllamaModels->listProviderModels, callOllamaWithRetry->callProviderWithRetry, OLLAMA_TIMEOUT_MS->PROVIDER_TIMEOUT_MS, OLLAMA_UNREACHABLE->PROVIDER_UNREACHABLE.
- Kept Ollama-specific: OLLAMA_PROVIDER, OLLAMA_*_ENDPOINT, ollama kind, Ollama-only texts. Lint + npm test pass.

### 2026-12-05_02-44-01_informative-tooltips
- Audit of all browser UI controls; tooltips state effect, modifiers, units, ranges, undo, storage; claims checked against code.
- New sidebar/paletteTooltip.js (gateInfo-based multi-line tooltip; subcircuit inner sequence). bindCommandButtons keeps authored title + shortcut.
- New canvas regionHoverInfo.js (control dots, ruler, row labels, empty cells while armed); gate hover card shows effects, placement, theta units.
- Analyses get description tooltip; titled() helper in _domHelpers.js.
- Fixed false positive in test/ui/style/theme.test.js (regex matched white-space).

### 2026-12-05_02-51-34_explainer-ket-order-prompt
- Bug: explainer prompt said little-endian row 0 LSB, but state summaries write big-endian |q_{n-1}...q_0>. Fix: prompt says row 0 is top row and rightmost digit, 2-row example.
- PROMPT_VERSION 2 (invalidate cache). Tests: hardcoded cache keys updated, version-bump test uses '3', wording check. AIBuilder keeps little-endian (JSON bitOrder).

### 2026-12-05_03-00-01_bloch-sphere-step-trail
- Bloch grid and row card draw fading trail of recent path, up to 8 moving steps; newer brighter; behind-sphere dimmer in grid. Leg = gate rotation arc if single-qubit (or controlled with control on) explains change; else chord (entanglement, SWAP). Dense mode only.
- New src/ui/panel/_blochRotation.js (tuple->axis/angle, phase removed, Rodrigues, rowRotation) and blochTrail.js (segments, TRAIL_SEGMENTS, trailAlpha).
- AppControllerStructure keeps _schedule; AppControllerInspector.blochTrail(q). Painters take trail option.

### 2026-12-05_03-26-58_bloch-arrow-glide-and-trail-gradient
- Fade fix: opacity was per leg (flat along arc); now 0.05 oldest -> 0.9 at arrow over whole trail; trailPosition(j,i,n,m); segments tagged by step; per-pair lines with round caps.
- Glide: arrow animates old->new step along trail path (arcs or chords); forward grows trail, back shrinks; multi-step passes all legs. 320ms/leg + 160ms per extra, max 900ms.
- Skipped after circuit edits, under prefers-reduced-motion, or w/o requestAnimationFrame.
- New blochMotion.js (pure) and _blochAnimator.js (injectable raf/clock). blochTrail(q, step) optional step; renderRowCard returns cancel fn.

### 2026-12-05_03-35-59_hide-add-control-on-fixed-gates
- Bug: Details offered Add control on SWAP; placement refused, so always failed. Panel locked only controls>0, not SWAP.
- Fix: hasFixedControlCount(entry) in src/editor/gateCatalog.js used by DetailsPanel.js (lock rows) and AppControllerPlacement.js (refusal) so rules cannot drift. Test _gateCard.test.js. 2335 pass.

### 2026-12-05_13-50-09_welcome-controls-unsaved-warning-library-search
- Welcome tab hides circuit controls (Run, qubits/columns, File/history, Clear, zoom, More, debug bar) via is-welcome class on #editor-head (controls.css), toggled by learnSetup.js onWelcomeChange; panel + theme toggles stay; shortcuts still work.
- Overflow created before learnSetup, re-measured on Welcome close.
- New shell/unloadGuard.js beforeunload when library isDirty(); wired in browserApp.js.
- LibraryView search box filters by name (libraryFilter.js, case-insensitive substring); empty-state lines.
- Tests unloadGuard, libraryFilter, LibraryView, learnSetup. npm test shortout: 2348 pass. Not checked in real browser.

### 2026-12-05_14-53-54_group-publish-dblclick-save-menu
- Group into Subcircuit publishes to Library (BrowserUICircuitLibrary.publishGroup); built-in or existing names refused (groupNameProblem).
- Double-click subcircuit box opens definition (ui/canvas/_boxOpen.js from _placementView.js).
- refreshFromLibrary removes boxes whose saved row count changed (stale copy no longer kept); boxCount().
- Toolbar Save arrow (btn-save-menu, shell/saveMenuButton.js): Save As..., Save as Subcircuit...; overflow data-menu-commands.
- Palette listeners moved to sidebar/_paletteActions.js (BrowserUICircuitLibrary.js at 400-line cap).

### 2026-12-05_15-11-24_parent-save-and-end-marker
- Opening subcircuit from unsaved main then Save kept main's saved name and clean state: parent snapshot carries docName, label, savedJson; restore() re-attaches; no re-prompt.
- New trimEmptiedTail(before, after) in circuit/_circuitEdits.js drops trailing columns emptied by delete/cut/move/group; pre-existing empty columns kept.
- Tests: trimEmptiedTail, BrowserUICircuitLibraryParent.test.js (split for size cap).

### 2026-12-05_19-57-38_subcircuit-layout-modes-and-conflicts
- Docs-only entry (no code/test change). Gate.expanded (boxes only, default false); collapsed box = 1 column (or wide holding nothing else); expanded box covers c..c+W-1 on its rows only. checkLayout rejects conflicts.
- Canonical JSON: "expanded": true (omitted when false); version stays 1. migrateLegacyLayout expands legacy shared-column boxes, adds max(W)-1 spacers.
- Flatten: collapsed box widens to W virtual cols; expanded runs step k at c+k; instruction list stably sorted.
- _layoutRepair.js: shiftRepair, removeBlockingRepair, unequipRepair, rawDocument/buildCircuit. _structurePlans.js, _boxPlans.js, _planKit.js, AppControllerLayout, ConflictDialog.js; commands edit.toggleExpand, circuit.expandAll/collapseAll.
- _definitionChange.js, _libraryCascade.js: width change checks all instances per scope, asks per instance, no commit on cancel. Property tests for repair safety and legacy migration. SOURCE_OF_TRUTH 3.2/5.3/6.1/6.2, CONVENTIONS 8/9/11, FOLDER_STRUCTURE updated.

### 2026-12-05_20-07-20_titlebar-panel-toggles-debugbar
- Panel toggles moved to title bar right side (VS Code-style outline). Title bar 3-col grid (1fr auto 1fr) centers search; circuit name ellipsizes.
- Zoom controls removed from toolbar (commands, shortcuts, Ctrl+wheel, status readout remain).
- Debug bar lost glow, docked below canvas, hidden on Welcome.

### 2026-12-05_20-25-41_toolbar-zoom-theme-icons
- Panel toggle SVGs redrawn; theme button moved to title bar left of toggles.
- Removed toolbar Run to end and rewind buttons (duplicates of debug bar); commands/shortcuts Ctrl+Enter, Ctrl+Home remain; buttonId dropped; two tests updated.
- Toolbar centered; zoom group "+ percent -", percent resets to 100%; 1:1 button removed.

### 2026-12-05_21-00-57_ai-prompt-engineering
- New src/ai/_prompts.js: Builder and Explainer system messages, sampling presets (low temp, fixed seed), two Builder few-shot examples (Bell; Toffoli/SWAP/Cu1/Rz), <request> delimiting, repair-prompt builder, {"error":...} escape for impossible requests.
- _provider.js/_providerClient.js: chatBody and callProvider accept system, temperature, seed, json (Ollama format:"json", OpenAI response_format). Retry once without JSON mode on HTTP 400/422.
- AIBuilder.js: system prompt + JSON mode; parse/validation failure re-prompts with exact error (options.repairs, default 2); model-declared errors not retried.
- AIExplainer.js: persona/rules in system message; PROMPT_VERSION 3; cache keys include system text; AIExplainer.systemPrompt; Insights "Prompt sent" shows system + user.
- Tests: _prompts.test.js, AIBuilderRepair.test.js; npm test 0 failures.

## Part II — Team Reports (others/U1–U5)

## Report U1

Title: SimQC -- Weekly Progress Report. Affiliation: Department of Electrical and Computer Engineering, North South University, Dhaka, Bangladesh.

Abstract: Foundational development of the SimQC simulation engine: mathematical abstraction layer, memory layout decisions, baseline gate-application benchmarks.

### Progress Summary
- Completed mathematical foundation layer of the simulation core; architecture prepared for state-vector engine.
- `Complex` class: addition, multiplication, conjugation, modulus, scalar helpers. Unit tests against exact analytical values (proposal validation Layer 1).
- `Matrix` class: complex matrix-vector and matrix-matrix products. Doubles as naive $\mathcal{O}(4^n)$ reference for differential testing (Layer 6).
- `CONVENTIONS.md` written: bit ordering, memory layout, gate-application contract, frozen before state-vector code.
- `StateVector` class deliberately deferred until conventions frozen (endianness/layout propagate into every kernel).

### Learning: What to Use, What Not to Use, and Why
- Kronecker approach unusable at scale: $U = I \otimes \dots \otimes G \otimes \dots \otimes I$ applied to state costs $\mathcal{O}(4^n)$.
- 16 qubits: a single full gate matrix needs $\sim$34 GB RAM.
- Sparsity: $(I \otimes I \otimes H)$ on 3 qubits has 48 of 64 zero entries; 75% of arithmetic involves zero amplitudes.
- Matrix-free pairwise method (proposal Eq. 6): update only $2^{n-1}$ amplitude pairs with indices differing in bit $t$ ($j = i \oplus 2^t$), same $2 \times 2$ matrix $G$. Runtime $\mathcal{O}(2^n)$ per gate.
- 3-qubit worked example: pairwise and Kronecker methods numerically identical.
- CNOT reduces to in-place amplitude swap (permutation), no floating-point multiplication.
- Entanglement forbids lazy Kronecker products: per-qubit $2 \times 1$ vectors only valid while state is separable.
- 2-qubit separability condition: $c_{00}c_{11} - c_{01}c_{10} = 0$. Holds after single-qubit gates, violated by entangling gates (CNOT, CZ).
- CNOT does not factorize as $A \otimes B$.
- Simulator must keep full $2^n$ vector from the start. Memory limits: warning at 20 qubits, hard cap at 24 qubits.
- Object allocation excluded from hot path:
  - Array of `Complex` objects rejected. V8 object overhead ~40–56 bytes vs 16 bytes for two 64-bit floats in `Float64Array` ($\approx 3\times$ memory reduction).
  - Complex multiply-add allocates temporaries; at $2^{20}$ amplitudes per gate this causes GC pauses that freeze editor UI during drag-and-drop.
- Decision:
  - `StateVector` facade: `get`/`set` by index; storage in two flat `Float64Array` buffers `re`, `im`.
  - `Complex` and `Matrix` restricted to gate construction (flattened to raw number tuples at definition time), test fixtures, UI calculations.
  - Pairwise kernel operates only on primitive doubles, zero heap allocation.

### Conventions Adopted
Table: Conventions Adopted for the Simulation Core (frozen in `CONVENTIONS.md`)

| Convention | Decision |
|---|---|
| Qubit ordering | Little-endian: qubit $q$ = bit $q$ of amplitude index (partner $j = i \oplus (1 \ll q)$); UI reverses bits for display only |
| Memory layout | Two `Float64Array`, `re[i]` and `im[i]`, hidden behind `StateVector` facade |
| Kernel arithmetic | Raw scalar doubles only; no `Complex` instances in gate loops |
| Controlled gates | Pair update only when `(i & controlMask) === controlMask`; other amplitudes untouched bit-for-bit |
| Normalization | Norm checked after every gate; renormalize only if drift $> 10^{-9}$, with warning logged |
| Column semantics | Gates in one column act on disjoint qubits; overlap validated and prevented in UI |
| Serialization | JSON schema stores explicit qubit indices; endianness declared in schema metadata |

### Literature Review: Conventions in Existing Systems
- Conventions are not standardized; divergence causes documented cross-library bugs.
- Qiskit: little-endian internally (qubit 0 = LSB), matching SimQC indexing. Circuit diagrams show qubit 0 at top, so display and internal indices diverge. SimQC separates core (indices) from UI (labels).
- OpenQASM: qubit order as declared in `qreg`; agnostic about simulator layout. Motivates explicit endianness in JSON schema.
- Quirk: hides indexing by showing per-column probability and amplitude displays instead of raw basis labels, suited to reactive inspection.
- qHiPSTER and De Raedt et al. framework use the same pairwise update model; $\mathcal{O}(2^n)$ in-place updates over explicit state vector is standard practice.
- Differential test harness (Layer 6) mitigates cross-framework index/convention mismatches.

### Proposed Solution and Next Steps
Next sprint tasks:
1. Implement `StateVector` class: split-array layout, facade API, zero-state init $\alpha_0 = 1$.
2. Implement pairwise update kernel: block iteration (stride $2^t$), branch-free inner loop, unrolled $2 \times 2$ complex multiply-add, bitwise control masks.
3. Define single-qubit gates $X, Y, Z, H, R_x, R_y, R_z$ via `Matrix` representations flattened into raw numeric tuples.
4. Differential testing harness: pairwise kernel vs naive matrix product path for $n \le 6$, pseudo-random state distributions.

Exit criterion: H followed by CNOT on Bell state must give normalized amplitudes $(1/\sqrt{2}, 0, 0, 1/\sqrt{2}) \approx (0.7071, 0, 0, 0.7071)$ up to endianness conventions. Naive-vs-kernel agreement within $10^{-12}$.

### AI Module (Explainer & Builder): Phased Implementation

#### Rationale: Pretrained Open-Weights Models, Not From-Scratch Training
- From-scratch LLM training infeasible at course scale.
- Adopt pretrained, openly licensed instruct-tuned model and adapt it.
- Adaptation ladder: prompting, grounding, few-shot exemplars, evaluation, then parameter-efficient fine-tuning (LoRA, QLoRA). Each rung useful alone.
- Key insight: simulation core computes exact intermediate state after every circuit column. Core acts as ground-truth labeling oracle for grounding explainer prompts and generating fine-tuning dataset (Phase 5), removing manual annotation.

#### Phase 0: Conceptual Foundation
- Study: (i) tokenization and autoregressive inference; (ii) base vs instruct-tuned models; (iii) post-training quantization (GGUF `Q4_K_M`, $\approx$4.5 bits/weight) and memory-quality trade-off; (iv) three-layer local stack: `llama.cpp` inference engine, GGUF weight format, Ollama serving layer (REST API on `localhost:11434`).
- Deliverables: internal comprehension checklist; frozen interface contract `AI_INTERFACE.md`.

#### Phase 1: Local Inference Infrastructure and Hardware Budget
- Hardware: 16 GB system RAM, RTX 3050 Laptop GPU (4 GB VRAM), Intel Core i5 12th-gen.
- Decision: `qwen2.5:3b` is default dev model (fully in VRAM, 100% GPU, $\approx$40 tokens/s measured).
- `qwen2.5-coder:7b` reserved for quality-reference runs via hybrid CPU/GPU offload.
- 14B tier exceeds budget; deferred to Google Colab as Phase 5 teacher model.
- Integration constraints: Ollama default 2048-token context must be raised for circuit-JSON prompts; `OLLAMA_ORIGINS` must be set for browser cross-origin requests in development.
- Throughput baseline per candidate recorded in project log; comparison point for fine-tuned model in Phase 7.

Table: Candidate Model Evaluation Under Hardware Budget (16 GB RAM, RTX 3050 4 GB VRAM, GGUF Q4_K_M)

| Model (Ollama tag) | Disk | Runtime Mem. | Hardware Fit | Role |
|---|---|---|---|---|
| `qwen2.5:3b` | 1.9 GB | $\approx$3 GB | 100% GPU | Default dev explainer |
| `qwen2.5-coder:7b` | 4.7 GB | $\approx$6 GB | $\approx$46/54 CPU/GPU | Quality reference |
| `qwen2.5:14b` | 9.0 GB | $\approx$11 GB | Exceeds budget | Phase-5 teacher (Colab) |

### Risks and Mitigations
1. Memory ceiling: at 24 qubits amplitudes need $\approx$256 MB. Mitigation: hard limit at 24 qubits, UI warnings at 20 qubits.
2. GC pressure: mitigated by zero-allocation kernel design (see Learning section).
3. Bit-ordering inconsistencies: mitigated by frozen conventions spec and automated differential tests against reference implementation. Analytical iteration structures referenced to Press et al.

### References (titles only)
- Quirk: A drag-and-drop quantum circuit simulator that runs in your browser (Gidney; GitHub, Apache-2.0)
- Qiskit: An open-source framework for quantum computing (Javadi-Abhari et al., IBM, 2017)
- Computational methods for simulating quantum computers (De Raedt and Michielsen, Wiley, 2004)
- qHiPSTER: The Quantum High Performance Software Toolkit (Smelyanskiy et al., arXiv:1601.07195)
- OpenQASM 3 specification (Cross et al., 2021)
- Ollama: Run large language models locally (2023)
- Numerical Recipes: The Art of Scientific Computing, 3rd ed. (Press et al., 2007)
- Intro to large language models (Karpathy, YouTube lecture, 2023)
- LoRA: Low-rank adaptation of large language models (Hu et al., arXiv:2106.09685)
- QLoRA: Efficient finetuning of quantized LLMs (Dettmers et al., arXiv:2305.14314)
- llama.cpp: Port of Facebook's LLaMA model in C/C++ (Gerganov, 2023)

## Report U2

### Title and Abstract
- SimQC Weekly Progress Report, Sprint 2 of the SimQC quantum simulator.
- Scope: state-vector engine core, matrix-free pairwise gate kernel, gate/parameter/registry layer, circuit model with subcircuit inlining and flattening, canonical JSON serializer, differential test harness validating the $O(2^n)$ kernel against the $O(4^n)$ Kronecker reference.
- Translates Sprint 1 frozen conventions into a zero-allocation JavaScript engine; differential validation for circuits up to 6 qubits.

### 1. Progress Summary
- Implemented simulation core per Sprint 1 frozen conventions.
- Deliverables:
  1. `StateVector` class: facade with `get`/`set`, `probability`, `probabilities`, `normSquared`, `clone`, `renormalize`. Storage: two flat `Float64Array` buffers `re`, `im`. Initialized to $\alpha_0 = 1$, others zero. Internal `_re`/`_im` exposed only for kernel access.
  2. Zero-allocation pairwise kernel `kernel.js`:
     - `apply1QubitOp`: stride-$2^t$ block iteration over pairs $(i, i \oplus (1 \ll t))$.
     - Control mask test `(i & controlMask) === controlMask`; anti-control filtering.
     - Inner loop unrolls complex $2\times2$ multiply-add on flat 8-double tuple $g = [g_{00}^r, g_{00}^i, g_{01}^r, g_{01}^i, g_{10}^r, g_{10}^i, g_{11}^r, g_{11}^i]$; primitive doubles only.
     - `applySwap`: SWAP/CNOT as direct amplitude exchange, no multiplication.
  3. Gate layer:
     - `basis.js`: static gates $I, X, Y, Z, H, S, T$ defined via Sprint 1 `Matrix`, flattened to 8-tuples by `matrixToFlat8` at module init.
     - `param.js`: rotations $R_x, R_y, R_z$ as pure functions of $\theta$ returning flat tuples.
     - `registry.js`: immutable map from string IDs (`"H"`, `"X"`, `"Rx"`) to tuples or generator functions; debug assertion of unitarity $\|G^\dagger G - I\| < 10^{-12}$ on registration.
  4. Circuit model:
     - `GateColumn`: passive value class, one time slice across qubit rows; asserts intra-column disjointness of target and control qubits.
     - `Circuit`: immutable list of columns; `withColumnAt`, `withWires`, `numQubits`.
     - `Flatten`: two-layer pipeline. Layer 1 recursively inlines subcircuits into flat instruction objects with `virtualColumn` metadata. Layer 2 groups instructions sharing a virtual column into contiguous execution batches.
     - `Ascii`: ports Quirk's diagram parser to build test circuits from text diagrams.
  5. Canonical JSON `Serializer` (`toJson`/`fromJson`), v1 schema: `"format": "simqc-circuit"`, `"version": 1`, `"bitOrder": "little-endian"`, controls as explicit objects, e.g. `controls: [{wire: 0, on: true}]`.
  6. Differential harness: `kernel.test.js`, `Circuit.test.js`, `GateColumn.test.js`, `Serializer.test.js`. Compares pairwise kernel vs. Sprint 1 $O(4^n)$ Kronecker reference on pseudo-random circuits, $n \le 6$; asserts $\lVert\psi\rVert^2 \in 1.0 \pm 10^{-9}$ after each gate.
- Repo structure finalized under `src/core`, `src/circuit`, `src/gates`, `src/cli`. `CONVENTIONS.md`, `FOLDER_STRUCTURE.md`, `SOURCE_OF_TRUTH.md` frozen as source of truth.

### 2. Learning: Matrix-Free Pairwise Simulation vs. Kronecker Products
- Kronecker approach: single-qubit gate $G$ on target $t$ lifted to $U = I \otimes \cdots \otimes G \otimes \cdots \otimes I$; applying costs $\mathcal{O}(4^n)$.
- Memory: ~34 GB for one lifted operator at 16 qubits.
- Sparsity: for $(I \otimes I \otimes H)$ on 3 qubits, 48 of 64 entries are zero (75% of arithmetic on zeros).
- Pairwise method: updates only the $2^{n-1}$ pairs differing in bit $t$ ($j = i \oplus 2^t$) with the same $2\times2$ $G$; runtime $\mathcal{O}(2^n)$ per gate.
- Worked 3-qubit example: pairwise and Kronecker results numerically identical; CNOT is an in-place amplitude permutation with no float multiplication.
- **Entanglement forbids lazy Kronecker products:** keeping per-qubit $2\times1$ vectors works only for separable states. Separability test for 2 qubits: $c_{00}c_{11} - c_{01}c_{10} = 0$. Holds after single-qubit gates, violated by entangling gates (CNOT, CZ), since CNOT is not $A \otimes B$. Simulator must hold the full $2^n$ vector from the start.
- **No object allocation in hot path:** Sprint 1 `Complex` class is correct but an array of `Complex` objects was rejected.
  - V8 object overhead ~40–56 bytes vs. 16 bytes for two 64-bit floats in `Float64Array` (~3x memory reduction).
  - Object-based multiply-add allocates temporaries; at $2^{20}$ amplitudes per gate this causes GC pauses that freeze the UI during drag-and-drop.

### 3. Architecture Decisions
- Layout: little-endian indexing $j = i \oplus (1 \ll q)$; two flat `Float64Array` buffers behind `StateVector` facade.
- Kernel arithmetic: raw scalar doubles only; no `Complex` instances in gate loops.
- Controlled gates: pair update only when `(i & controlMask) === controlMask`; other amplitudes untouched bit-for-bit.
- Normalization: norm checked after every gate; renormalize only if drift $> 10^{-9}$ (silent correction would mask bugs).
- Column semantics: gates in one column act on disjoint qubits; overlap prevented at construction.
- Serialization: explicit qubit indices; little-endian declared in schema metadata.

### 4. Differential Validation
- Harness: pairwise $O(2^n)$ kernel vs. Sprint 1 $O(4^n)$ Kronecker reference, pseudo-random circuits, $n \le 6$.
- Tolerance: agreement $\epsilon \le 10^{-12}$; norm $\lVert\psi\rVert^2 \in 1.0 \pm 10^{-9}$ after each gate.
- Bidirectional CNOT tests guard against endianness slips:
  - $0 \to 1$ swaps $\{1,3\}$, $\{5,7\}$.
  - $1 \to 0$ swaps $\{2,3\}$, $\{6,7\}$.
- Bell-state end-to-end check through headless CLI: `cat test/fixtures/bell_state.json | node src/cli.js`. Circuit $H$ then CNOT$(0\to1)$ yields $(0.7071, 0, 0, 0.7071)$.
- Naive Kronecker and pairwise kernel agree within tolerance across all tested depths and gate mixtures.

### 5. Next Steps
1. Complete headless CLI runner `src/cli.js`: reads canonical circuit JSON from `stdin`, writes state-vector amplitudes or probabilities to `stdout`.
2. Extend differential harness to parameterized gates ($R_x, R_y, R_z$) and multi-qubit controlled operations.
3. Phase 1 of AI module: local inference via Ollama/llama.cpp under frozen `AI_INTERFACE.md` contract; default dev model `qwen2.5:3b`.
4. Explore Worker-thread parallelism for kernel block iteration over independent amplitude pairs.

- Exit criterion: differential validation passes for $n \le 6$ at $\epsilon \le 10^{-12}$; CLI produces Bell-state probabilities $[0.5, 0.0, 0.0, 0.5]$ from `bell_state.json`.

### 6. Risks and Mitigations
1. Memory ceiling: ~256 MB at 24 qubits. Mitigation: hard simulation limit at 24 qubits; UI threshold warning at 20 qubits.
2. GC pressure: mitigated by zero-allocation kernel design.
3. Bit-ordering inconsistencies: mitigated by frozen conventions spec and automated bidirectional differential tests.
4. Numerical drift (IEEE-754 rounding over deep circuits): mitigated by per-gate norm check and selective renormalization at $10^{-9}$.

### References
- C. Gidney, "Quirk: A drag-and-drop quantum circuit simulator that runs in your browser" (GitHub, Apache-2.0).
- A. Javadi-Abhari et al., "Qiskit: An open-source framework for quantum computing," IBM, 2017.
- H. De Raedt and K. Michielsen, "Computational methods for simulating quantum computers," in *Quantum Computing and Quantum Bits in Mesoscopic Systems*, Wiley, 2004.
- M. Smelyanskiy, N. P. D. Sawaya, and A. Aspuru-Guzik, "qHiPSTER: The Quantum High Performance Software Toolkit," arXiv:1601.07195, 2016.
- A. W. Cross et al., "OpenQASM 3 specification," 2021.

## Report U3

Title: SimQC -- Weekly Progress Report (Sprint 3)

### Abstract
- Sprint 3 of SimQC (zero-dependency browser quantum circuit simulator, bare Node.js CLI).
- Scope: engine analysis core, tiered step trace, qubit-ceiling limits, QFT and Shor builders, circuit extensions (URL codec, subcircuit nesting/flattening, undo/redo), read-only leaves `inspector/` and `debugger/`.
- Hardening: zero-allocation state-vector engine; 1:1 mirrored test per source module; `node --test` 100% pass; CLI emits correct Bell-state JSON on stdout.
- Deferred to Sprint 4: `ai/` module, DOM-bound `canvas/` panels.

### Progress Summary
Implemented build-order steps 5, 7-10 of the frozen Sprint 3 plan.
- `src/sim/analytic.js`: closed-form expectations (Bell, GHZ, QFT phase transforms, teleportation). `verify(analyticExpectation)` tolerance: $10^{-12}$ for $n\le8$, $10^{-9}$ for $n>8$.
- `src/sim/StepTrace.js`: tiered step trace over circuit columns.
  - Dense Mode ($n\le12$): clones state pairs at column boundaries, $O(1)$ scrubbing.
  - Ephemeral Replay Mode ($n>12$): single buffer pair, fast-forward on `seek()`.
  - API: `reset()`, `next()`, `seek(targetCol)`, `findStepWhere(predicate)`, `verify()`, read-only `currentState()`.
- `src/sim/limits.js`: `MAX_DENSE_QUBITS=12`, `MAX_EPHEMERAL_QUBITS=20`, `HARD_CLI_CAP=24`; `evaluate()` emits advisory warning for $15\le n\le20$.
- `src/algorithms/qft.js` and `src/algorithms/shor.js`: circuit builders verified against `analytic.js` phase expectations. Step 5 check: $\ge3$ canonical algorithms (Deutsch-Jozsa from Sprint 2, QFT, Shor) pass closed-form distribution checks.
- `src/circuit/Serializer.js`: Tier 2 URL codec. `deflate-raw` + URL-safe Base64 (`[A-Za-z0-9-_]`, no `=` padding). Lossless with subcircuits, controls, anti-controls.
- `src/circuit/GateColumn.js`: `Gate` has optional embedded `Circuit` (`subcircuit`/`subcircuitName`); `isEqualTo` compares subcircuits structurally.
- `src/circuit/Flatten.js`: `flattenCircuit` recursively inlines subcircuits, deterministic left-to-right, top-to-bottom order; `virtualColumn` metadata shifts correctly.
- `src/state/History.js`: linear stack of immutable `Circuit` references; `undo()`/`redo()` round-trip over 100 random operations via `isEqualTo()`.
- `src/inspector/` (read-only leaf):
  - `Inspector.js`: amplitude/probability readouts from `StepTrace.currentState()`.
  - `Purity.js`: single-qubit purity $\gamma_q=\mathrm{Tr}(\rho_q^2)$, linear entropy $S_L(q)=1-\gamma_q$, into pre-allocated `Float64Array` buffers.
  - `Bloch.js`: $\vec r_q=(2\Re[\rho_{01}],-2\Im[\rho_{01}],\rho_{00}-\rho_{11})$.
  - `Histogram.js`: shot sampler returning count maps summing to shots.
  - Zero mutations; no imports from `debugger/` or `ai/`.
- `src/debugger/` (read-only leaf):
  - `Debugger.js`: playback controls `reset`/`next`/`seek`.
  - `BreakpointManager.js`: `findStepWhere` breakpoint toggle.
  - `Timeline.js`: scrubber, $O(1)$ snapshot copy (Dense) or zero-allocation replay (Ephemeral).
  - Zero mutations; no imports from `inspector/` or `ai/`.
- `ai/` (step 11) removed, untouched this sprint. `canvas/` panels (step 6) deferred to Sprint 4.
- Frozen conventions `CONVENTIONS.md`, `FOLDER_STRUCTURE.md`, `SOURCE_OF_TRUTH.md` remain source of truth.

### Learning: Tiered Step Trace and Read-Only Leaves
- Materializing every snapshot costs $\mathcal{O}(n\cdot 2^n)$ memory and blocks interactive scrubbing at scale.
- Tiered `StepTrace` solves this: Dense Mode for $n\le12$ (cloned pairs, $O(1)$ access); Ephemeral Replay Mode beyond (one buffer pair, zero-allocation). Cited: [1] (Quirk-style browser simulators context).
- Mirrors Sprint 2 matrix-free pairwise kernel: updates only $2^{n-1}$ amplitude pairs differing in target bit, $\mathcal{O}(2^n)$ per gate.
- Trace is append-only, snapshots immutable, so `inspector/` and `debugger/` read `StepTrace` only. Decouples analysis UI from engine; inspector/debugger activity cannot corrupt an in-flight simulation. Prerequisite for leaf-import rule (leaves imported only by `main.js`, injected via `GateRegistry`).

### Architecture Decisions
- Layering: `core/` imports internal `core/` only; `circuit/` imports `core/` + internal `circuit/`; `sim/` imports `core/` + `circuit/`. Leaves (`gates/`, `debugger/`, `inspector/`) imported only by `main.js`, injected into `circuit/` via `GateRegistry`; zero imports between leaves.
- State format: split `Float64Array` buffers (`re[]`, `im[]`); gates flattened at definition time into contiguous 8-double tuples.
- Zero mutations: inspector/debugger use read-only `currentState()`; no module-level mutable state.
- CLI pipe contract: headless runner reads canonical v1 circuit JSON from stdin, writes deterministic state-vector JSON to stdout; diagnostics to stderr.
- Testing: every source module has 1:1 mirrored `*.test.js` under `test/`; no test asserts hardcoded non-constant outputs.

### Validation
- Bare Node.js, `node --test` from repo root: suite passes 100%.
- `cat test/fixtures/bell_state.json | node cli/cli.js` produces correct Bell-state JSON on stdout.
- QFT and Shor builders differentially validated against `analytic.js` within tolerance.
- Serializer round-trip `decode(encode(c)).isEqualTo(c)` holds on generated circuits with subcircuits, controls, anti-controls.
- Layering audit: `gates/` imported only by `main.js`; zero inter-leaf imports; `ai/` folder absent.

### Next Steps
1. Sprint 4: implement `src/ai/` (step 11, local inference under frozen `AI_INTERFACE.md` contract, strictly last) and remaining `src/canvas/` work (`Interaction.js`, dark-mode dockable panels, step 6). Cited: [1].
2. Extend differential harness to parameterized gates ($R_x, R_y, R_z$) and multi-qubit controlled operations.
3. Explore Worker-thread parallelization of kernel block iteration over independent amplitude pairs.

Exit criterion: `node --test` passes 100%; every source module has 1:1 test; CLI emits correct Bell-state output; no layering violations.

### Risks and Mitigations
1. Memory ceiling: ~256 MB at 24 qubits. Mitigation: `HARD_CLI_CAP=24`, advisory warnings at $15\le n\le20$.
2. GC pressure. Mitigation: zero-allocation kernel and Ephemeral Replay Mode.
3. Bit-ordering inconsistencies. Mitigation: frozen conventions, automated bidirectional tests against Kronecker reference.
4. Numerical drift (IEEE-754 rounding over deep circuits). Mitigation: per-gate norm verification, selective renormalization at $10^{-9}$ drift threshold.
5. Layering drift (forbidden inter-leaf imports). Mitigation: layering audit in verification checklist.

### References
- C. Gidney, "Quirk: A drag-and-drop quantum circuit simulator that runs in your browser" (GitHub, Apache-2.0).
- A. Javadi-Abhari et al., "Qiskit: An open-source framework for quantum computing" (IBM, 2017).
- H. De Raedt and K. Michielsen, "Computational methods for simulating quantum computers," in Quantum Computing and Quantum Bits in Mesoscopic Systems (Wiley, 2004).
- M. Smelyanskiy, N. P. D. Sawaya, A. Aspuru-Guzik, "qHiPSTER: The Quantum High Performance Software Toolkit" (arXiv:1601.07195, 2016).
- A. W. Cross et al., "OpenQASM 3 specification" (2021).

## Report U4

Title: SimQC -- Weekly Progress Report (Sprint 4). Department of Electrical and Computer Engineering, North South University (affiliation only; author contacts omitted).

### Abstract
- Sprint 4 of SimQC (zero-dependency, browser-resident quantum circuit simulator with Node CLI) added independent cross-validation against reference libraries as standard testing.
- References: Node.js built-in `crypto` (SHA-256); Python `cmath`/NumPy (complex and matrix algebra); Qiskit (state vector evolution, measurement, purity, Bloch vectors, canonical algorithms: Deutsch-Jozsa, Grover, QFT, Shor).
- Differential CLI pipe harness (stdin -> stdout JSON) drives Python Qiskit runner.
- Fixture library of canonical circuits (Bell, GHZ, QFT, DJ, Grover) anchors comparisons.
- Result: `node --test` passes 100%; Qiskit/NumPy tests skip gracefully when unavailable.

### Progress Summary
- Implemented cross-validation infrastructure from Sprint 4 plan. Deliverables:
  1. Cross-validation test tree `test/cross-validation/`, 1:1 test per SimQC module; canonical v1 JSON fixtures: Bell pair, 3-qubit GHZ, QFT n=3/4, Deutsch-Jozsa constant/balanced, Grover n=2, analytic states, random circuits across six amplitude profiles.
  2. SHA-256: `Cache.sha256Hex` vs Node `crypto.createHash('sha256')` byte-for-byte; inputs: empty, random strings up to 2048 chars, binary/surrogate-pair, real circuit JSON, cache-key format `canonicalJson | schemaVersion | promptVersion`.
  3. Complex arithmetic vs hand-computed analytic values: add, subtract, multiply, divide, conjugate, magnitude, phase, `fromPolar`; quadrant-correct `atan2` phase; division-by-zero `RangeError`.
  4. Matrix algebra vs NumPy: `multiply`, `tensorProduct` (Kronecker), `conjugateTranspose`, `isUnitary`, Frobenius norm; random complex matrices up to 4x4 within 1e-12.
  5. State vector vs Qiskit `Statevector`: init to |0...0>, probabilities, norm; random circuits n=1..6 within 1e-12.
  6. Measurement: Born-rule collapse and shot histograms vs Qiskit counts within statistical tolerance; source state not mutated.
  7. Purity and Bloch: single-qubit purity gamma_q = Tr(rho_q^2), linear entropy S_L(q), Bloch coordinates vs Qiskit partial-trace density matrices for product, Bell, GHZ states within 1e-9.
  8. Differential CLI pipe harness: spawns `node cli/cli.js`, feeds canonical v1 JSON on stdin, parses deterministic JSON on stdout, asserts stderr empty for well-formed input.
  9. Python runner `qiskit-differential.py`: reads canonical v1 JSON on stdin, emits reference state vectors/probabilities on stdout. Gates: I, X, Y, Z, H, S, T, CNOT, CZ, SWAP, Rx, Ry, Rz, Cu1, Toffoli. Little-endian row mapping (SimQC row q = Qiskit qubit q).
  10. Node tests driving Qiskit: gate-level matrix equality (incl. bidirectional CNOT swap pairs {1,3},{5,7} and {2,3},{6,7} on n=3); algorithm comparisons for Bell, GHZ, QFT (n=1..4), Deutsch-Jozsa, Grover (n=2), Shor order-finding (15,7), (21,2), (35,2); tolerance 1e-12 (n<=8) / 1e-9 (n>8).
- No new source modules in Sprint 4; SimQC modules under test treated as read-only references.
- M3 (AI subsystem) delivered `AI_INTERFACE.md` contract and five modules with 1:1 tests (431 tests pass incl. `test/ai/`):
  - `Cache.js`: pure-JS SHA-256 (no Node crypto); content-addressed cache keyed by SHA-256(canonicalJson | schemaVersion | promptVersion); class `Cache` with `get`/`set`/`has`/`computeKey`/`sha256Hex`.
  - `AIExplainer.js`: deterministic prompts from `Flatten.js` instructions and sparse summaries; calls Ollama chat API (model `qwen2.5:3b`) with template fallback; caches successful explanations.
  - `AIBuilder.js`: NL prompt -> canonical v1 JSON validated via `Serializer.fromJson`; markdown-fence JSON extraction; results `{ok, circuit, json}`.
  - `IOAnalyzer.js`: causal input/output analysis over flattened schedule using `StepTrace`; groups instructions by virtual column; tags input/output-affected columns.
  - `SparseSummary.js`: sparse Top-k state summaries with per-qubit marginals (`rho00`, linear entropy S_L) and gamma.
  - Supporting docs: `AI_INTERFACE.md`, `aiplan.md`, agent implementation log.
- M4 (bug fixes) delivered: `Cache.js` fixes; one-line corrections to `Bloch.js` and `Purity.js`; fixes across all five `test/ai/` test files; README edits; `AGENTS.md` update; agent logs `fix-critical-bugs-verify-tests.md` and `fix-test-runner.md`; `package.json` test script changed to `node --test` from repo root.

### Cross-Validation Methodology
- Each module validated against an independent reference without sharing implementation code:
  - SHA-256: Node `crypto` (built-in).
  - Complex/Matrix: analytic values plus NumPy (`@`, `np.kron`, conjugate transpose).
  - State vector / gates / algorithms / measurement / purity / Bloch: Qiskit `Statevector` and partial-trace density-matrix computations.
- Differential pipe keeps canonical v1 JSON as contract: SimQC emits via `Serializer.toJson`; Python runner rebuilds equivalent `QuantumCircuit` under little-endian row mapping; returns amplitudes/probabilities on stdout.
- Diagnostics to stderr only, keeping stdout valid JSON.
- External references opt-in: Qiskit/NumPy tests skip when `python3` or libraries unavailable; bare `node --test` passes anywhere.

### Differential Validation Results
- Acceptance criteria (Sprint 4 plan):
  - `node --test` passes 100%; every new cross-validation harness has a 1:1 test.
  - SHA-256 matches Node crypto byte-for-byte on all random inputs (zero mismatches).
  - Matrix ops match NumPy within 1e-12.
  - Qiskit pipe matches state vectors/probabilities for all gate types, Bell, GHZ, QFT, DJ, Grover, Shor order-finding within 1e-12 (n<=8) / 1e-9 (n>8).
  - Purity/Bloch match Qiskit partial trace within 1e-9; measurement frequencies match Qiskit counts within statistical tolerance.
  - No layering violations: `gates/` imported only by `main.js`; zero imports between `debugger/`, `inspector/`, `ai/`; `test/cross-validation/` imports `src/` only via public APIs.
- Exit criterion: differential validation passes for n<=6 at epsilon <= 1e-12; CLI produces correct Bell-state probabilities from fixture JSON.

### Next Steps
1. Extend cross-validation to additional gate mixtures and deeper random circuits.
2. Evaluate Cirq or PennyLane as third reference library using template in `test/cross-validation/README.md`.
3. Begin Phase 1 of AI module: local inference via Ollama/llama.cpp under frozen `AI_INTERFACE.md` contract; default dev model `qwen2.5:3b`.
4. Explore Worker-thread parallelization of kernel block iteration over independent amplitude pairs.

### Risks and Mitigations
1. External dependency availability: Qiskit/NumPy optional; differential tests skip gracefully.
2. Bit-ordering inconsistencies: little-endian conventions; automated bidirectional CNOT differential tests.
3. Numerical drift (accumulated IEEE-754 rounding in deep circuits): per-gate norm verification; selective renormalization at 1e-9 threshold.
4. Statistical tolerance in measurement tests: Born-rule histograms need sufficient shots; mitigated by shot-count tuning and tolerance bands.

### References
- C. Gidney, "Quirk: A drag-and-drop quantum circuit simulator that runs in your browser" (GitHub, Apache-2.0).
- A. Javadi-Abhari et al., "Qiskit: An open-source framework for quantum computing" (IBM, 2017).
- C. R. Harris et al., "Array programming with NumPy," Nature, vol. 585, pp. 357-362, 2020.
- H. De Raedt and K. Michielsen, "Computational methods for simulating quantum computers," in Quantum Computing and Quantum Bits in Mesoscopic Systems, Wiley, 2004.

## Report U5

Title: SimQC -- Weekly Progress Report (Sprint 5). Source: others/U5/Report.tex. Authors and contact details omitted.

### Abstract
- Covers Sprint 5 of SimQC, a browser-resident quantum circuit simulator.
- Scope: VS Code-style dark-mode UI shell with dockable panels (Left Gate Palette, Main Qubit-Row Circuit Editor, Right Code/AI container, Bottom Inspector container), pure canvas painting and drag-and-drop interaction layer, undo/redo history, theme system.
- Every new UI source module has a 1:1 mirrored test under `test/canvas/`, `test/editor/`, `test/ui/`, `test/state/`.
- `node --test` passes 100%. Shor's tests skip by default when Qiskit/NumPy are unavailable.
- Headless CLI emits correct Bell-state JSON on stdout, unchanged from Sprint 4.
- Engine (`core/`, `circuit/`, `sim/`) untouched; no `window`/`document` leakage.

### Progress Summary
- Implemented build-order steps M1.1–M1.5 and M2.1–M2.4 of the frozen Sprint 5 plan.
- Deliverables:
  - `src/canvas/geom.js`: pure, DOM-free `hitTest(point, rect)` (inclusive bounds), `clamp(value, min, max)`, `snapToGrid(value, grid)` (passthrough for grid <= 0). Test: `test/canvas/geom.test.js` (8 tests).
  - `src/editor/Layout.js`: `columnPitch`, `rowPitch`, `dockLeftRect`, `dockRightRect`, `dockBottomRect`, `dockMainRect`, `panelBounds` (dispatches on region 'left'|'main'|'right'|'bottom', throws on unknown). Test: `test/editor/Layout.test.js` (15 cases).
  - `src/canvas/Renderer.js`: pure draw-command emitter `renderCircuit(circuit, theme, {colWidth, colGap, rowHeight, rowGap})` returning fixed-shape DrawCommand descriptors (gate, line, label, glow). Positions via `Layout.columnX/rowY`. Includes control lines, entanglement glows, row labels, column separators. Test: `test/canvas/Renderer.test.js`.
  - `src/ui/theme.js`: dark-mode theme constants (panel, border, glow, row colors, gates, text) exported as synchronized CSS custom properties. Test: `test/ui/theme.test.js`.
  - `src/ui/panels.js`: dockable panel model (`PanelRegion` + `PanelModel`; constants PANEL_LEFT/MAIN/RIGHT/BOTTOM). Manages four regions, visibility toggles, z-order, layout rects. Test: `test/ui/panels.test.js` (10 tests).
  - `src/editor/Interaction.js`: pure drag-and-drop state machine (pick/drag/snap/drop/cancel). Enforces intra-column row disjointness via `GateColumn`. Returns an immutable `Circuit` on drop. Supports controls, target2 (SWAP), and `thetaRad` for parameterized gates. Test: `test/editor/Interaction.test.js` (25 tests).
  - `src/editor/gatePalette.js`: categorized draggable catalog.
    - Core: I/X/Y/Z/H/S/T.
    - Extensions: Rx/Ry/Rz/Cu1/CNOT/CZ/SWAP/Toffoli.
    - Subcircuits: Bell/QFT2/Grover2.
    - Metadata: arity, control, target2, parameterized. Test: `test/editor/gatePalette.test.js`.
  - `src/state/History.js`: extended undo/redo with `canUndo()`, `canRedo()`, `size()`, `clear()`. 100-op undo/redo round-trip over random `Circuit` operations via `Circuit.isEqualTo()`. Test: `test/state/History.test.js`.
  - `src/main.js`: wires all UI leaves (panel model, theme, interaction, gate catalog, history, inspector, debugger, ai), each on its own import line. Also URLCodec, AI registry facade, Cache.
  - UI audit remediation, Waves 1–6:
    - `src/ui/AppController.js` split into method-group modules (circuit, gates, placement, structure, debugger, inspector, shots).
    - Ten `src/ui/*View.js` browser views.
    - Inspector/Bloch/Debugger tab routing; shot histogram under State tab.
    - URL codec share/import; AI Builder and IO Analyzer workflows.
    - localStorage persistence; ARIA labels; responsive breakpoints.
    - Pointer capture, drag ghost, drop-target overlays; keyboard navigation; zoom/pan.
  - Optional-leaf deletability: `ai/`, `debugger/`, `inspector/` imported only via `main.js` using dynamic `import()` with try/catch and null guards. Deleting a leaf degrades to `undefined` instead of a link-time crash.
  - Real-browser integration harness: `test/browser/` with CDP client over WebSocket, browser probe, and a skip-when-no-browser integration test asserting all UI surface selectors and zero console errors.
- Engine modules (`core/`, `circuit/`, `sim/`, `gates/`, `measurement/`, `algorithms/`) frozen from Sprint 4. No new layering violations.
- Governing docs: `CONVENTIONS.md`, `FOLDER_STRUCTURE.md`, `SOURCE_OF_TRUTH.md`.

### Learning: Pure UI Model and Leaf Deletability
- Guiding constraint: UI shell must be testable in bare Node.js without a DOM.
- Canvas renderer, interaction state machine, panel model, theme, and history are pure functions/classes returning data descriptors. No `window`/`document` access.
- DOM work confined to `src/ui/*View.js` and `index.html`, which assemble the pure model into the browser.
- `debugger/`, `inspector/`, `ai/` imported only by `main.js`; gates injected via `GateRegistry`; UI leaves via direct export.
- Deleting any leaf needs at most a 2-line diff in `main.js`.
- Missing leaf degrades gracefully: `cache` becomes `null`, inspector/debugger construction skipped, browser still starts.

### Architecture Decisions
- Layering:
  - `core/` imports only internal `core/`.
  - `circuit/` imports `core/` + internal `circuit/`.
  - `sim/` imports `core/` + `circuit/`.
  - `src/canvas/`, `src/editor/`, `src/ui/` import `src/` only via public APIs.
  - `gates/` and leaves (`debugger/`, `inspector/`, `ai/`) imported only by `main.js`.
- State format: split `Float64Array` buffers (`re[]`, `im[]`); gates flattened at definition time into contiguous 8-double tuples.
- Zero module-level mutable state; `const` default; `let` only for loop counters/accumulators; `var` forbidden; named exports only; no default exports; no barrel `index.js`.
- File cap: every source/test module <= 400 lines. Oversized modules (`StepTrace.js`, `Debugger.js`, `AppController.js`, inline browser script) split into focused 1:1 mirrored modules.
- Testing: 1:1 mirrored `*.test.js` under `test/`. DOM-free suites run in `node --test`. Browser acceptance uses DOM shims plus optional CDP harness that skips without a browser runtime.
- CLI pipe contract: reads canonical v1 circuit JSON from stdin, writes deterministic state-vector JSON to stdout, diagnostics to stderr only.

### Validation
- Bare Node.js via `node --test` and `npm test` from repo root: 100% pass, 0 failures.
- Shor's tests skip without Qiskit/NumPy. Real-browser probe skips without Chromium/Firefox.
- `cat test/fixtures/bell_state.json | node cli/cli.js` produces correct Bell-state JSON on stdout.
- Layering audit: `core/`, `circuit/`, `sim/` never reference `window`/`document`. `gates/` imported only by `main.js`. Zero inter-leaf imports among `debugger/`, `inspector/`, `ai/`.
- Test count: ~563 (end of M1) to ~1140 (end of Sprint 5), with 23 Shor's tests skipped.

### Next Steps
- Harden real-browser acceptance where a browser runtime exists (CDP harness ready; skips here).
- Sprint 6: implement `src/ai/` local inference under frozen `AI_INTERFACE.md` contract (strictly last), plus remaining canvas work.
- Extend differential harness to parameterized gates ($R_x, R_y, R_z$) and multi-qubit controlled operations.
- Explore Worker-thread parallelization of kernel block iteration over independent amplitude pairs.

### Exit Criterion
- `node --test` passes 100%.
- Every source module has a 1:1 test.
- CLI emits correct Bell-state output.
- No layering violations.

### Risks and Mitigations
- No browser runtime: real-browser acceptance not exercisable here. Mitigation: skip-when-no-browser CDP harness and DOM-shim integration tests.
- File size drift: new UI modules may exceed 400 lines. Mitigation: split into 1:1 mirrored modules.
- Layering drift: forbidden inter-leaf imports or DOM leakage into `core/`/`circuit/`/`sim/`. Mitigation: layering audit in verification checklist.
- Test file size: mirrored tests may exceed 400 lines. Mitigation: split into focused tests.

### References
- C. Gidney, "Quirk: A drag-and-drop quantum circuit simulator that runs in your browser" (GitHub, Apache-2.0).
- A. Javadi-Abhari et al., "Qiskit: An open-source framework for quantum computing," IBM, 2017.
- H. De Raedt and K. Michielsen, "Computational methods for simulating quantum computers," in Quantum Computing and Quantum Bits in Mesoscopic Systems, Wiley, 2004.
- M. Smelyanskiy, N. P. D. Sawaya, A. Aspuru-Guzik, "qHiPSTER: The Quantum High Performance Software Toolkit," arXiv:1601.07195, 2016.
- A. W. Cross et al., "OpenQASM 3 specification," 2021.

