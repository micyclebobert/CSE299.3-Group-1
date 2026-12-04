Title: Bloch sphere trail across debugger steps

Summary:
Both Bloch sphere views (the bottom-panel grid and the right-panel row card) now draw a fading trail of each qubit's recent path, up to the current step. The trail holds up to 8 moving steps (steps where the vector does not move are skipped). Newer legs are brighter, and in the grid view the parts behind the sphere are dimmer. A leg is drawn as the gate's true rotation arc when the step's gate on that row (single-qubit, or controlled with the control fully on) explains the change. Otherwise (entanglement, SWAP) the leg is a straight chord. The trail depends only on the circuit and the current step, so it needs no UI state. It shows only in dense mode, where earlier step readouts are stored.

- New pure modules: src/ui/panel/_blochRotation.js (gate tuple to axis and angle with the global phase removed, Rodrigues rotation, rowRotation per column) and src/ui/panel/blochTrail.js (trail segments, TRAIL_SEGMENTS, trailAlpha).
- AppControllerStructure keeps the schedule (this._schedule). AppControllerInspector.blochTrail(q) builds the trail from readoutsAt(step) and the schedule.
- _blochGridPainter and _blochSpherePainter accept a `trail` option and draw it under the arrow. blochGridView, rowCardModel, renderRowCard and DetailsPanel pass it through. The legend and tooltips mention the faded path.
- Tests: new _blochRotation.test.js and blochTrail.test.js, plus new cases in the painter, grid view, row card, info cards and AppControllerInspector tests.
