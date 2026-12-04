Title: Architecture fixes - boot injection, debugger gating, UI lint layering, browser test, scaffolding cleanup

Summary:
- browserApp(deps) no longer imports main.js; main.js exports browserDeps() and index.html passes it to browserApp. browserApp sets data-app-ready on <html> once booted.
- Debugger-only UI moved into ui/shell/debugSetup.js (null without the leaf). debug.* commands, view.tab.breakpoints, the Run & Debug view, column breakpoint/seek commands and menu entries, ruler breakpoint strip and the status bar step/trace items are gated on app.hasDebugger(). Tests added.
- scripts/lint.js: new ui-layering rule (ui/canvas/editor/state may not import main.js, algorithms/ or examples/; examples/ only imported by main.js). editor/gatePalette.js now hand-builds QFT2/Grover2 (identical circuits) instead of importing algorithms/.
- Real-browser test polls readyState and the app-ready signal with a deadline.
- Deleted scripts/probe*.mjs, scripts/browser-operate-prompt.md and the kebab shims test/browser/browser-probe.js and cdp-client.js.
