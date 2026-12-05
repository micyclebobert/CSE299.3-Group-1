Title: Title bar panel toggles, centered search, debug bar at bottom

Summary:
- Panel collapse toggles moved from the editor toolbar into the title bar (right side) and restyled VS Code-like: outlined frame with a filled inner rect when the panel is open, outlined inner rect when collapsed. The accent background on the open state is gone.
- Title bar is now a 3-column grid (`1fr auto 1fr`) so the Search commands button is truly centered; the circuit name ellipsizes before it reaches the search box.
- Removed the zoom controls from the editor toolbar (zoom commands, shortcuts, Ctrl+wheel and the status-bar readout remain).
- Debug bar lost its box-shadow glow and now docks below the circuit canvas (hidden on the Welcome tab via a sibling selector).
