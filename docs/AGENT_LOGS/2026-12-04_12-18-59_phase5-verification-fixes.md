Title: Phase 5 browser verification fixes (scope chip wording, debug slider ticks)

Summary:
Verified Insights (Explain, Influence, Find step, Verify, AI offline chip), conditional/column breakpoints, run-to-breakpoint pause messages and the Run & Debug list in a real browser; all worked.
Fixes: (1) debug-bar scrubber had default 6px input padding so the thumb travel did not match the tick marks (thumb sat ~8px left of the last tick); padding set to 0, ticks inset 7.5px and centred. (2) Scope chip now always shows the step ("whole circuit, after step k" instead of "Whole circuit" / "rows q0-q2"), so it matches the debug bar's "step k / N"; Scope.fromSelection clamps the step to the total step count (new optional totalSteps) instead of the column count. Convention: "step" = debugger position (k of N); "column" = canvas column; analyses that mention both say "step k, after column c".
