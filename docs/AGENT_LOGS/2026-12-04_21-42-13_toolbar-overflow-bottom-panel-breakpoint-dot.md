Title: Single-row toolbar overflow, taller adaptive bottom panel, larger breakpoint dot

Summary:
- Toolbar: `#main-toolbar` no longer wraps. New pure `src/ui/shell/toolbarFit.js` decides how many items fit; thin DOM view `src/ui/shell/ToolbarOverflow.js` (ResizeObserver, injected doc/win) hides trailing buttons and shows a "More" button that opens the shared ContextMenu with the same registry commands (shortcuts and enabled state included; ArrowDown/Enter/Space open it). Wired in `browserApp.js`; CSS in `controls.css`.
- Bottom panel: `adaptiveBottomHeight` is now ~40% of the app height, clamped 220..420 and never above half the area (applies only while the height is still the legacy 260 default, so a user-resized or persisted size is kept). Bloch grid spheres size from the room left in the panel (`src/ui/panel/blochCellSize.js`, min 112, max 220), re-rendering when the panel resizes or the tab is first shown.
- Breakpoint marker: dot radius 3 -> 5, ruler strip 10 -> 16 px (hit target is the full strip, one column wide), ruler height 36 -> 42. Hover ghost still only when a debugger is present.
- Tests added: toolbarFit, ToolbarOverflow, blochCellSize; layout test updated.
