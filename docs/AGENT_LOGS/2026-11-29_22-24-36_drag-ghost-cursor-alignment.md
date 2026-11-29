Title: Fix drag ghost visibility and cursor alignment

Summary:
`src/ui/browser-ui-canvas.js` now shows the drag ghost immediately on pointerdown
(after `Interaction.pick`) instead of waiting for the first pointermove.

The ghost and drop-target were positioned with canvas-local `offsetX/offsetY`
coordinates while being absolutely positioned against the viewport, which offset
them by the canvas origin (left panel width + panel padding/title). They are now
`position: fixed` and positioned from `pointerClient` (`clientX/clientY`), so the
ghost is centred exactly under the cursor. Drop-target cells are mapped from
canvas-local geometry to client coordinates via `canvasToClient`, which also
accounts for the current zoom scale; ghost/drop sizes scale with zoom as well.
