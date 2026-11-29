Title: Center snap shadow on target cell and prime drop target on pointerdown

Summary:
The snap shadow (`#drop-target`) was positioned with its top-left at the snapped
cell centre, so it rendered half a gate down and to the right of the target cell.
`src/ui/browser-ui-canvas.js` now subtracts half the scaled drop size so the
shadow is centred on the cell, matching the gate box drawn by `canvas/Renderer.js`
(label gutter 48, column 64x40 at 80/48 pitch).

The drop target is also primed on `pointerdown` via `interaction.snap(...)` using
the shared `SNAP` geometry, so the shadow is correct on the first frame instead
of showing the stale `{column:0,row:0}` target until the first pointermove.

Verified in a fresh headless Chromium via the repo CDP harness: drop-shadow
centre equals the target cell centre (e.g. 249,184) and the ghost centre equals
the cursor; placement writes the expected canonical JSON.