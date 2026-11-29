Title: Fix UI drag-and-drop, snap shadow, panel collapse, resize, and tab overflow issues

Summary:
- Fixed drag ghost appearing offset from cursor: changed `ghost.left = p.x + go.x` to `p.x - go.x` in `browser-ui-canvas.js` `updateDragFeedback`, since `ghostOffset` is `pointer - cell` and needs subtraction to place the shadow under the cursor.
- Fixed snap shadow visible over non-existing rows/columns: added validity check in `updateDragFeedback` that requires `dt.row` to be within `circuit.numQubits` and `dt.column >= 0` before showing the drop target.
- Fixed clicking an existing gate to immediately pick it for dragging (shadow appears under cursor): `placementView.js` pointerdown now calls `interaction.pick()` on canvas-gate clicks and tracks `pickOrigin`.
- Fixed drag-and-drop of an existing gate duplicating instead of moving: `placementView.js` pointerup calls `app.moveGate()` when `pickOrigin` is set (canvas origin), otherwise `placeGateFromCell()` (palette origin).
- Fixed collapsed panels having no way to be brought back: `browserApp.js` `applyLayout` now keeps collapsed panels in the grid with a `COLLAPSED_SIZE` (28px) and a `.collapsed` CSS class that hides all children except `.panel-title`, keeping the toggle button accessible. Added CSS in `index.html`.
- Fixed resize handle bugs: `pointerCapture` property → `hasPointerCapture()` method, and `leftRegion.width` → `leftRegion.rect.w` in `browserApp.js`.
- Added tab overflow collapsing for sub-panel tab lists: `browser-ui-tabs.js` now hides overflowing tabs behind a "…" button that expands all tabs on click, with resize re-check.
- All 1139 tests pass (the 1 pre-existing failure is the Chrome-dependent real-browser integration test, unavailable in this environment).
