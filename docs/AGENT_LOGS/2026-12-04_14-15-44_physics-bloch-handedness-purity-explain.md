Title: Physics fixes: right-handed Bloch views, one purity/S_L definition, phase and entanglement in Explain, Verify nearest state, not-computed readouts

Summary:
- P1: rotateBloch is right-handed (determinant +1; +y points into the screen at yaw 0). Details sphere projection and pole labels, and the canvas mini-disc y marker (cross for +y, dot for -y) follow. Test asserts det +1 and x cross y = z for |+>, |i>.
- P2/P4: new ui/details/purityWords.js is the single definition: Bloch length |r|, purity gamma = (1+|r|^2)/2, linear entropy S_L = (1-|r|^2)/2, one pure/partial/maximal classifier. Used by Details row card, Bloch tab captions, readout legend, glossary.
- P3: Condition entanglement now uses S_L in [0, 0.5] (shared rowEntropy.js); conditions carry scale 'sl', legacy saved conditions (no scale) are halved on parse. ConditionBuilder range/labels, walkthrough thresholds and glossary updated.
- P5: new analysis/columnEffects.js adds relative phase changes (grouped per phase, global phase ignored) and entanglement created/destroyed (Bell state name for 2 rows) to local Explain.
- P6: Verify always reports the nearest candidate with fidelity |<psi|phi>|^2, why it differs (verifyDifference.js) and highlights differing rows.
- P7: bit-order chip generated from numQubits (bitOrderHint).
- P8: Details row card, row select and aria labels use q0 style.
- P9: purityGammas() returns null above the dense limit until computed; Renderer reserves the gutter and draws dashes (readoutsDeferred); hover shows "not computed above 12 qubits - click to compute" and a click calls enableHeavyReadouts.
