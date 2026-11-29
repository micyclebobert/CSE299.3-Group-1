Title: Fix real-browser integration test — cross-platform port conflict resolution

Summary:
The real-browser integration test was failing because a stale Chromium instance from a previous test run held port 9222 (the hardcoded CDP debugging port). When the current test launched Chromium on port 9222, it could not bind, but `waitForDebuggingPort` connected to the stale instance instead, which had `chrome-error://chromewebdata/` loaded from a previous failure-path test.

Fixes:
1. test/browser/browser-probe.js: Replaced Linux-only `pkill`-based `freePort()` with cross-platform port detection using Node's `net` module:
   - `isPortAvailable(port)` — checks if a TCP port is free on 127.0.0.1 (works on Linux, macOS, Windows).
   - `findAvailablePort(preferredPort)` — returns the preferred port if available, otherwise an OS-assigned free port.
   - `launchBrowser()` now uses `findAvailablePort()` and returns the actual port Chromium bound to.
2. test/browser/real-browser-integration.test.js: Updated to use `harness.port` (the actual port Chromium is using) instead of hardcoded `DEBUG_PORT` for `waitForDebuggingPort()` and `fetch()` calls.

Verification:
- Real browser test: 2 pass, 0 fail (including with a stale Chromium occupying port 9222).
- Full `npm test shortout`: 1140 pass, 0 fail, 22 skipped (Shor's), exit 0.
- Only `test/browser/browser-probe.js` and `test/browser/real-browser-integration.test.js` modified; no source files changed.
