Title: UI overhaul step 3 - bottom panel readouts

Summary:
State tab is now one amplitude table (stateTable.js model + inspectorStateView.js): big-endian ket, magnitude bar, phase disc and pi-fraction text, amplitude (exact or decimals), probability; hide ~0, sort, ket filter, bit-order legend chip. The duplicate text dump, second probability table and bar chart are gone; density matrices sit in a collapsible Advanced section. Clicking a row calls app.setHighlightBasis: the draw payload carries highlightBasis, the Renderer marks rows whose bit is 1 (basisBitFlags.js) and Details shows a basis-state card (basisCard.js, basisCardView.js).
Bloch tab shows one sphere per qubit (blochGridView, blochGridPainter, blochProjection) with labelled poles, |r| and purity captions and a shared drag-to-rotate view held in the view closure. inspectorBlochView.js was removed; projectBloch moved to blochSpherePainter.js and entropyColor to details/entropyColor.js.
New Shots tab: shots input, Sample, histogram at the current step, and "Measure once" (AppControllerShots.measureOnce collapses a clone; last 10 outcomes, measureOnceView.js).
Code tab: codeEditorView.js moved the JSON editor wiring out of browserApp.js; validation errors show on an inline line and in the Output log, no alerts.
Bottom panel default height raised from 140 to 260 (max drag 520); persisted by the existing layout autosave (previously saved layouts keep their old height).
