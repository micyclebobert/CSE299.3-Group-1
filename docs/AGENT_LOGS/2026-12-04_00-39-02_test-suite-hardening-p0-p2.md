Title: Test-suite audit hardening (P0–P2) and bug fixes it exposed

Summary:
Audited the test suite and implemented priorities P0–P2: infrastructure, engine correctness, and the catalog, algorithms and feature leaves. Suite went from 1262 to 1498 tests; 0 failures.

Infrastructure:
- scripts/lint.js
  - Rewritten with exported rule functions.
  - Now catches `export … from` and dynamic `import()`, extra DOM globals in the engine, and the trailing-newline line count.
  - Tested by test/scripts/lint.test.js using fixtures.
- test/discardability.test.js deletes each leaf (debugger/inspector/ai) in a temp copy and runs a Bell circuit through the CLI.
- run-tests.js
  - Passes explicit *.test.js files, so helper modules no longer run as tests.
  - Fails on a glob that matches nothing.
- CI runs `npm run lint` and `npm test` on Node 22.
- Shared helpers: test/helpers/{mulberry32,randomCircuit,naiveReference}.js.
- Cheap Shor math tests are un-skipped.

Bugs fixed (each pinned by a failing-first test):
- Evaluator/stepTraceApply ignored anti-controls on CNOT/CZ/Toffoli. Evaluator now delegates to applyColumn.
- Rows >= numQubits, duplicate controls, control==target, and NaN/Inf theta were accepted. Out-of-range rows produced NaN state and exit 0 in the CLI.
- The kernels now range- and disjointness-guard their arguments.
- compareStates passed NaN and length mismatches.
- Matrix.isUnitary used the squared Frobenius norm.
- dj.js packed multi-gate oracles into one column, which threw.
- Inspector.topAmplitudes(0) crashed.
- Timeline scrub cache skipped callbacks after an external step.
- IOAnalyzer dropped every column on ephemeral or un-stepped traces.
- AIBuilder retries defaulted to 1 instead of the documented 3, and AIBuilder did not validate the model's gates, rows or numQubits.
- URLCodec inflateRaw accepted corrupt or truncated input.
- Subcircuit tables used a normal object prototype; they are now null-prototype.
- measurement takes an injectable rng and throws on zero norm.

New coverage:
- Kernel vs Kronecker differential (n=1..6, 6 amplitude profiles, all ops, through applyColumn/evaluate/StepTrace).
- Object.is pass-through checks on re and im.
- Serializer and URL property round-trips over seeded circuits.
- StepTrace dense ≡ ephemeral.
- Seeded chi-square measurement tests.
- CLI stdout/stderr contract.
- Gate unitarity and identity table.
- Exact Grover/QFT/DJ checks.
- Teleportation.
- Purity/Bloch invariants.
- Ephemeral debugger.
- AIBuilder error paths.
- Seeded History model test.

Known gaps:
- URL length: the spec's < 150 chars for a 15×5 circuit is not met (about 344 chars mixed, 158 for 15×H). Tests assert compression only.
- UI-layer work (P3) is not done.
