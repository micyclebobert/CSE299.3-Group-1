Title: UI/UX overhaul phase 4 step 1 - gate metadata and complex formatter

Summary:
- Added src/gates/gateInfo.js: frozen metadata table (fullName, family, summary, detail, onZero/onOne, Bloch action, matrix data) for I X Y Z H S T Rx Ry Rz Cu1 CNOT CZ SWAP Toffoli, plus getGateInfo, gateDescriptions and tupleToEntries helpers. Fixed matrices derive from basis.js tuples, parameterized ones are theta -> entries via param.js, multi-qubit gates carry text.
- main.js exports gateInfo/getGateInfo/gateDescriptions; browserApp passes gateInfo into AppController (gateInfo / gateDescriptions getters) and GateHoverCard.
- AIExplainer: hardcoded GATE_DESCRIPTIONS replaced by options.gateDescriptions (injected via aiExplainerView) with a 3-entry standalone fallback.
- gateHoverInfo.js now reads the injected table (bare gate name when absent).
- Added src/ui/details/formatComplex.js (formatComplex, formatReal, formatPhase): pi-fraction phases, 1/sqrt2 style fractions, decimal fallback.
- Investigated CNOT/Toffoli rendering as an X box without the inspector leaf: could not reproduce; Renderer/canvasRenderer symbol paths do not depend on readouts or the inspector. Added regression test AppControllerNoInspector.test.js.
- Tests: gateInfo, formatComplex, hover card/info, AIExplainer injection, no-inspector render, main exports.
