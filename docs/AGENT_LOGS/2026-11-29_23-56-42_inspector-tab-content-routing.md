Title: Render Bloch and Debugger inspector tabs into their own panes

Summary:
The Inspector tab strip switches visibility of `#tab-state`, `#tab-bloch` and
`#tab-debugger`, but every inspector view rendered into `#inspector-content`
inside `#tab-state`. Switching to Bloch Spheres or Debugger therefore showed an
empty pane while the content was written into the hidden State pane.

`src/ui/inspectorTabsView.js` now resolves the active tab's content element
(`#tab-<active>`) and passes it to `renderBloch`/`renderDebugger`.
`src/ui/inspectorBlochView.js` and `src/ui/inspectorDebuggerView.js` accept an
optional target element (`renderBloch(targetEl = defaultEl)`,
`renderDebugger(targetEl = defaultEl)`) so they render into the active pane while
keeping their existing single-argument API for tests.

Verified in a fresh headless Chromium via the repo CDP harness: clicking Bloch
Spheres populates `#tab-bloch` (4 children, canvas present, display block) and
clicking Debugger populates `#tab-debugger` (toolbar, timeline, breakpoints,
predicates); returning to State restores the state readout. No console errors.