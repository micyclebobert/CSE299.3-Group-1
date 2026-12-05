Title: Group publishes to Library, double-click opens subcircuit, Save arrow menu

Summary:
- Group into Subcircuit now also adds the new definition to the Library (BrowserUICircuitLibrary.publishGroup), so it shows in the Library list and the Subcircuits palette. Names that are built-in or already in the Library are refused before grouping (groupNameProblem).
- Double-clicking a subcircuit box on the canvas opens its definition for editing (new ui/canvas/_boxOpen.js, wired from _placementView.js).
- refreshFromLibrary now removes boxes (and the stale definition) whose saved row count changed, instead of keeping the old embedded copy; restoring a parent reports how many boxes were removed. Added boxCount().
- Toolbar: a down-arrow after Save (btn-save-menu, ui/shell/saveMenuButton.js) opens Save As… and Save as Subcircuit…. _ToolbarOverflow supports data-menu-commands so the arrow's commands appear in the More menu when it collapses.
- Moved the palette dblclick/contextmenu/Delete listeners into ui/sidebar/_paletteActions.js (BrowserUICircuitLibrary.js was at the 400-line cap).
- Updated the refreshFromLibrary test that asserted the old keep-stale-copy behaviour. Added mirrored tests for each new module.
