Title: P0-4 secondary: breakpoint terminology column→step

Summary:
Added step-oriented breakpoint aliases across the debugger stack so the user-facing contract uses "step" while keeping legacy "column" methods for backward compatibility.

Changes:
- src/debugger/BreakpointManager.js: added addStepBreakpoint, removeStepBreakpoint, toggleStepBreakpoint, hasStepBreakpoint, getStepBreakpoints, clearStepBreakpoints, each delegating to the corresponding column method.
- src/debugger/debugger-breakpoints.js: added clearStepBreakpoints (other step aliases already existed).
- src/ui/app-controller-debugger.js: added addStepBreakpoint, removeStepBreakpoint, toggleStepBreakpoint, getStepBreakpoints, hasStepBreakpoint delegating to the debugger; kept existing column methods.
- index.html: renamed id="bp-column" to id="bp-step" and label text "Breakpoint column:" -> "Breakpoint step:".
- src/ui/debuggerView.js: updated document.getElementById('bp-column') -> document.getElementById('bp-step').
- test/ui/debuggerView.test.js: updated reference to bp-step for consistency.

Verification:
- node scripts/run-tests.js "test/debugger/*.test.js" "test/ui/app-controller-debugger.test.js": 151 tests, 151 pass, 0 fail.
