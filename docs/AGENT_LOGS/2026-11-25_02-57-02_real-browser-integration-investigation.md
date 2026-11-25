Title: Group A real-browser integration investigation

Summary:

1) Browser availability finding: No Chromium/Chrome/Firefox/WebKit runtime is available in this environment. `test/browser/browser-probe.js` checks `command -v` for `chromium`, `chromium-browser`, `google-chrome-stable`, `google-chrome`, `firefox`, `firefox-esr`, then `fs.accessSync` on `/usr/bin/chromium`, `/usr/bin/chromium-browser`, `/usr/bin/google-chrome-stable`, `/usr/bin/google-chrome`, `/usr/bin/firefox`, `/usr/bin/firefox-esr`, `/opt/google/chrome/chrome`. All checks returned null, so `probeBrowser()` returns `found: false` with reason "no browser runtime available".

2) Documentation written: Documented in this agent log and added a concise "Group A real-browser integration" note to `docs/Plans/UI.md` under QA. The CDP probe (`test/browser/real-browser-integration.test.js`) skips gracefully via `t.skip(...)` when no browser binary is found, and also skips when Node lacks `WebSocket`/`fetch`. DOM-shim tests are supplemental evidence only, not browser acceptance. The real-browser test file was not modified (Group B handles size remediation separately).

3) DOM-shim coverage verification: `test/ui/browser-integration-comprehensive.test.js` (401 lines, DOM-shim based) covers: startup (render/inspector/code callbacks, resize/pointermove bindings), palette placement (H/CNOT, gap column, invalid-coordinate rejection, Toffoli conflict), canvas repaint, Inspector tabs (state/bloch switching, probabilities, ket labels, Bloch vector, render-on-notify), Debugger transport (step/run/reset/seek/at-start/at-end), timeline/breakpoints (max, add/toggle/remove/clear, preserved across edits, breakpoint-at-column-k semantics, invalid-column rejection), code import/export/share URL encode/decode round-trip, AI workflows (explainer handler, builder build flow, state boundary, cache hit/miss), I/O analysis (analyze handler, row selection, analysis result), URL routing (decodeURL success/failure including hash extraction), panel toggles (collapse/expand/layout rects), shots (validation and sampleShots counts), and public API (currentCircuit/shots/numQubits/timeline max/debugger step/total).

4) Test results: `npm test` passed — 1091 tests, 1068 passed, 0 failed, 23 skipped (22 expected Shor/algorithm skips + 1 real-browser probe skip). No files were modified in `src/` or `test/`.

5) Files created/modified: Created `docs/AGENT_LOGS/2026-11-25_02-57-02_real-browser-integration-investigation.md`; appended a documentation note to `docs/Plans/UI.md`.
