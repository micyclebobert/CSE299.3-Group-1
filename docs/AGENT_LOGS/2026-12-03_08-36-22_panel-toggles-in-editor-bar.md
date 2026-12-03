Title: Move panel collapse toggles into Circuit Editor top bar

Summary:
Collapsed left/right panels were 28px wide but their collapse/expand button lived inside the panel title and was clipped out of view, so panels could not be reopened. Replaced the per-panel buttons with a VS Code-style trio (left / bottom / right) in the Circuit Editor top bar (index.html). Collapsed panels now hide all children; the toggle buttons show a selected state mirroring panel visibility (src/ui/browserApp.js applyLayout).
