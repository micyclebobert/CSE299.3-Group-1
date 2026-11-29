Title: Fix remaining UI issues: shadow position, move vs duplicate, panel collapse, resize, tab overflow

Summary:
- Fixed shadow position: ghost now appears centered under cursor (p.x - GHOST_SIZE.w/2, p.y - GHOST_SIZE.h/2) instead of at snapped cell position in `browser-ui-canvas.js` `updateDragFeedback`.
- Fixed move vs duplicate: `placementView.js` pointerdown now checks if a gate exists at the clicked cell via `app.selectGate()`. If yes, picks that gate for moving (sets pickOrigin). If no gate but palette entry selected, picks palette entry for placement. If neither, clears selection. This prevents duplicating existing gates on drag.
- Removed main panel collapse button from `index.html` (circuit editor should not be collapsable). Added `COLLAPSIBLE` set in `browserApp.js` excluding PANEL_MAIN. Fixed collapsed panel CSS so title bar with toggle button stays visible and clickable.
- Fixed left panel resize: removed broken `hasPointerCapture` check that caused early return. Added resize handles for right panel (`resize-main-right`) and bottom panel (`resize-main-bottom`) in both `index.html` and `browserApp.js`.
- Fixed tab overflow: replaced simple expand-all "…" button with dropdown menu listing hidden tabs. Clicking "…" shows a selectable list of hidden tabs; clicking one activates it. Dropdown auto-hides on resize or document click. Guards added for test mocks lacking `document.addEventListener`.
- All 1139 tests pass (1 pre-existing Chrome-dependent real-browser integration failure unchanged).
