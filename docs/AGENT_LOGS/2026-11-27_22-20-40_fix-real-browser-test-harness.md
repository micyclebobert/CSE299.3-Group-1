Title: Fix real-browser integration test harness bugs

Summary:
Ran the real browser integration test (`test/browser/real-browser-integration.test.js`) against a live headless Chromium and fixed bugs in the test harness so `npm test` passes end to end.

Fixes:
1. test/browser/cdp-client.js: `resolver(msg)` called the `{resolve, reject}` object as a function, throwing "resolver is not a function". Changed to `resolver.resolve(msg)`.
2. test/browser/real-browser-integration.test.js:
   - `cdp.evaluate(...)` returns `{result:{type,value}}`; code read `res.value` instead of `res.result.value`.
   - `about:blank` reports `readyState === 'complete'` immediately, so DOM assertions ran before `index.html` loaded. Added a poll loop waiting for `location.href` to start with `http://127.0.0.1`.
   - SELECTORS referenced `#bp-column`, which does not exist in index.html (the breakpoint input is `#bp-step`).
   - Failure path navigated to `file:///__nonexistent...`, which does not surface an error once served over HTTP. Changed to an unreachable `http://127.0.0.1:1/...` URL and detect failure via console errors or a `chrome-error` location.
3. test/browser/browser-probe.js: Chromium blocks `file://` navigation head-first (page landed on `chrome-error://chromewebdata/`). Added `startStaticServer()` to serve the repo over `http://127.0.0.1:PORT/index.html`; `launchBrowser` is now async and navigates to the HTTP URL. Made `kill()` forceful (SIGKILL + destroy stderr pipe + `closeAllConnections` + fire-and-forget `server.close`) so `node --test`/`npm test` exits cleanly instead of hanging.

Verification:
- Real browser test: 2 pass, 0 fail.
- Full `npm test shortout`: 1140 pass, 0 fail, 22 skipped (Shor's, skipped by default), exit 0.
- Only `test/browser/*` files changed; no source files modified.
