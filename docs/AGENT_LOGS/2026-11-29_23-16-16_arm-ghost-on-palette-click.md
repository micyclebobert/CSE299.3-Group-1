Title: Arm drag ghost immediately on palette gate click

Summary:
Clicking a gate button in the left palette now arms the drag ghost right away
instead of waiting for a canvas pointerdown.

`src/ui/browser-ui-canvas.js` gains `armGhost(entry, clientX, clientY)`, which
cancels any stale interaction, records the palette click position as the ghost
anchor, and shows the fixed-position ghost. While armed, a document-level
`pointermove` keeps the ghost centred under the cursor anywhere on the page; the
ghost is disarmed on canvas `pointerup` (after placement) and on `Escape`.
`updateDragFeedback` now treats an armed entry as active even in the idle phase,
while the drop-target cell remains hidden until a real drag is in progress.

`src/ui/browserApp.js` captures the canvas UI handle and calls
`canvasUi.armGhost(app.getSelectedEntry(), ev.clientX, ev.clientY)` from the
palette click listener.