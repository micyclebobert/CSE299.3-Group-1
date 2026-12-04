Title: Prefix main and debugger mixin modules with `_`

Summary:
Renamed `src/main.js`, `src/debugger/DebuggerPlayback.js`, `src/debugger/DebuggerBreakpoints.js` and their tests to `_` names, rewriting importers, `index.html`, `loadLeaf` paths, `scripts/lint.js` (MAIN_FILE and messages), package.json test globs and docs. Fixed one lint test spec. `npm run lint` and `npm test` pass (2196 pass, 0 fail, 9 skipped).
