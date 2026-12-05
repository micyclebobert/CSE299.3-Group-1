Title: Toolbar cleanup, zoom group, theme button in title bar, flush panel icons

Summary:
- Panel toggle SVGs redrawn so the inner region shares the frame's edges (no double outline, no gap); toggle spacing tightened.
- Theme button moved to the title bar, left of the panel toggles.
- Removed toolbar "Run to end" and rewind buttons (duplicates of the debug bar's Run to End / Restart); commands and shortcuts (Ctrl+Enter, Ctrl+Home) remain. Dropped their buttonId and updated the two tests that listed them.
- Toolbar contents centered; separator added after Clear.
- Zoom group is now `+  <percent>  −`; the percent button resets zoom to 100%; the 1:1 button is removed (the earlier removal had left stray markup).
