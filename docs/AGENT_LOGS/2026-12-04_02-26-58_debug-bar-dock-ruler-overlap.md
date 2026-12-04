Title: Debug bar dock no longer covers column ruler

Summary:
Phase 3 review. The sticky debug bar dock in src/ui/style/controls.css had height 0 with a negative bottom margin, so the floating bar covered the column numbers drawn at the top of the canvas. The dock now reserves a 30px row. Verified headless: final-state and mid-circuit readouts and playhead, P(1) and Bloch ribbons, hover legend, and inspector-leaf absence (no exceptions, readouts and ribbon disappear).
