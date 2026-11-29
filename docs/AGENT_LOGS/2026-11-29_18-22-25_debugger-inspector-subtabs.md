Title: Move debugger parts into the Inspector as a Debugger sub-tab alongside State and Bloch Spheres

Summary:
- Added a "Debugger" tab to the Inspector bottom-panel tab strip (index.html) alongside State and Bloch Spheres, with a matching #tab-debugger content panel.
- Created src/ui/inspectorDebuggerView.js (initInspectorDebuggerView) rendering the debugger transport (Step/Prev/Play-Pause/Run/Run to BP/Run to Prev BP), step readout, timeline scrubber, breakpoint list, and breakpoint predicates inside the Inspector content area; exposes renderDebugger().
- Wired renderDebugger into src/ui/inspectorTabsView.js (new activeTab === 'debugger' branch) and src/ui/browserApp.js.
- Removed the now-redundant standalone debugger toolbar from the panel-bottom in index.html and deleted src/ui/debuggerView.js and its wiring in browserApp.js.
- Replaced test/ui/debuggerView.test.js with test/ui/inspectorDebuggerView.test.js; updated test/ui/browserApp.test.js expected DOM ids and test/browser/real-browser-integration.test.js SELECTORS to match the new DOM.
- All 1161 tests pass (0 failures); lint reports only pre-existing over-400-line files (browserApp.js was 482 lines at HEAD, now 454).
