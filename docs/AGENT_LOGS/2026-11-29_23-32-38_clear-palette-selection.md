Title: Clear palette selection after placing, outside click, or Escape

Summary:
The palette selection (and armed drag ghost) is now dropped in all three exit
paths.

`src/ui/placementView.js` clears the app selection after a successful pointer or
keyboard placement, then invokes `onPlace` so the palette highlight refreshes;
`clearSelection` is called through a guarded local helper so DOM-free test mocks
without the method keep working.

`src/ui/browserApp.js` adds `clearPaletteSelection()` (clears the app selection,
disarms the ghost via `canvasUi.armGhost(null)`, refreshes palette highlight and
gate controls). A document `pointerdown` listener invokes it whenever the click
target is outside the canvas, and a document `keydown` listener invokes it on
`Escape`.