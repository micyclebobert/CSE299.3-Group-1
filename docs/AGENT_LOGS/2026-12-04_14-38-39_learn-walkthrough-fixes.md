Title: Learn group: walkthrough correctness, coach card and Welcome tab fixes

Summary:
- walkthroughDefs.js rewritten to match real interaction: Entanglement steps use single-click CNOT with an auto-chosen control (tolerant check: CNOT between q0/q1 in either direction after the H) and a "select both qubits" first step; Phase kickback accepts CZ or Cu1 with theta = pi (no S/T/CP dead end); Interference simplified to H, Z, H placed in order. Steps gained `show(app, ui)`, `final`, `observe`.
- walkthroughContext.js reads the state at the current debugger step; `final` steps jump the playhead to the end on entry and the card says so.
- Walkthrough engine no longer auto-advances: notify() records `passed`; Next needs it; skipStep() skips.
- WalkthroughView: Show me / Next / Skip / Exit, draggable header, minimise, placement via new coachPlacement.js that avoids the target and the bottom panel.
- WelcomeView: single qubit chooser, plain wording, no tag chips on cards, overflow fixes in learn.css. Share links, import and examples switch to the document tab; share status names the qubit/column counts.
- New tests: coachPlacement, walkthroughFlows (drives a real AppController through all four walkthroughs); updated the other learn tests.
