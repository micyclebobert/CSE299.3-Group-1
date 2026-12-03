Title: Fix file naming conventions and missing primary exports

Summary:
- Renamed 17 kebab-case source files to PascalCase/camelCase (debugger-breakpoints.js→DebuggerBreakpoints.js, debugger-playback.js→DebuggerPlayback.js, app-controller-*.js→AppController*.js, browser-ui-*.js→BrowserUI*.js). Old files kept as `export * from './NewName.js'` re-export wrappers.
- Renamed 4 kebab-case test/support files to camelCase (harness_helpers.js→harnessHelpers.js, python_env.js→pythonEnv.js, browser-probe.js→browserProbe.js, cdp-client.js→cdpClient.js). Old files kept as re-export wrappers.
- Created mirrored test files for all new source names (11 new .test.js files).
- Added missing primary exports matching base filename: basis.js→basis, param.js→param, measurement.js→measurement, gateSymbols.js→gateSymbols, analytic.js→analytic, limits.js→limits, stepTraceApply.js→stepTraceApply, stepTraceCompare.js→stepTraceCompare.
- Updated all import statements across src/ and test/ to use new file names.
- Fixed BrowserUIAI.js import path for aiExplainerView.js (was incorrectly changed to AIExplainerView.js).
- Lint: 235 files, 0 problems. Tests: 1296 pass, 0 fail, 22 Shor's skipped.
