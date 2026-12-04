Title: Guard control edits on fixed-control-count gates

Summary:
Verified real CDP mouse/keyboard input on the live page (palette click-place, palette drag, move drag, rubber band + Ctrl+C/V, context-menu Delete, Alt+click control, theta slider, ruler seek, Ctrl+Shift+P Add Qubit Row, Ctrl+Z): all work.
Found that Alt+click (and the Details controls editor / control drag) on CNOT, CZ, Toffoli, Cu1 or SWAP could add or remove a control, making stepTraceApply throw "CNOT requires exactly one control". AppControllerPlacement._editControls now refuses any edit that changes the control count on those gates (status message, conflict result 'fixed-control-count'); flipping to anti-control and moving a control still work. Regression test added to test/ui/controller/AppControllerControls.test.js.
