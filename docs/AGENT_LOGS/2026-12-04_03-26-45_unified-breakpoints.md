Title: Unified breakpoints (column + conditional) in the Run & Debug view

Summary:
- New mixin `AppControllerBreakpoints`: conditional breakpoints built from the analysis `Condition` model (auto ids `cbpN`, label from `Condition.label`), adapted into the debugger predicate signature `(re, im, step)`. Disabled column breakpoints are parked in the app model; the model survives debugger rebuilds and drops conditions that no longer fit the row count. Unified list, enable/disable (single and all), remove, remove all, click-to-seek (column -> its step, conditional -> first step where it holds), export/import of state.
- New `BreakpointsView` (side bar, Run & Debug) replaces `RunDebugView`: VS Code style list with checkboxes, label, remove, "Add conditional…", "Disable all"/"Enable all", "Remove all", and a hosted shared `ConditionBuilder` (new `applyLabel` option).
- Removed the bottom Breakpoints tab, `inspectorDebuggerView`, `BrowserUIDebuggerPredicates` (free-text ids) and their tests; the free-text predicate controller API is gone. `view.tab.breakpoints` reveals the side-bar view. New commands: `debug.addConditionalBreakpoint` (also in the column/ruler context menu), `debug.disableAllBreakpoints`, `debug.enableAllBreakpoints`.
- Pause reporting now reads "Paused: <label> at step N" in the debug bar and Output (column hits: "before column K").
- Persistence: `breakpointStore` (FNV-1a hash of canonical circuit JSON as key, newest 20 circuits kept) and `breakpointPersistence` (restore on startup, sync on render).
- Tests added/updated for all of the above.
