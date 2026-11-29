Title: Fix real-browser integration test failing on stale Chromium instance

Summary:
The real-browser integration test (`test/browser/real-browser-integration.test.js`) was failing because a stale Chromium instance from a previous test run held port 9222 (the hardcoded CDP debugging port). When the current test launched Chromium on port 9222, it could not bind, but `waitForDebuggingPort` connected to the stale instance instead. The stale instance had `chrome-error://chromewebdata/` loaded (left over from the failure-path test that navigates to `http://127.0.0.1:1/__nonexistent_simqc_page__.html`), causing `location.href` to be `chrome-error://chromewebdata/` instead of `http://127.0.0.1:...`, failing the assertion at line 128.

Fixes:
1. test/browser/browser-probe.js: Added `freePort(port)` function that kills any existing process using the CDP debugging port via `pkill -f "remote-debugging-port=${port}"` before launching Chromium, with a 500ms grace period for port release.
2. test/browser/browser-probe.js: Fixed a `ReferenceError: resolve is not defined` bug in `freePort()` where `resolve` was referenced out of scope inside a `.then()` callback.

Verification:
- Real browser test: 2 pass, 0 fail.
- Full `npm test shortout`: 1140 pass, 0 fail, 22 skipped (Shor's), exit 0.
- Only `test/browser/browser-probe.js` modified; no source files changed.
