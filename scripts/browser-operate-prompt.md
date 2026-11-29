# Browser-Operation Prompt for SimQC Real Browser (CDP)

Use this prompt when another agent must operate the SimQC app in a real
(headless Chromium) browser via the repo's own CDP harness.

## Environment

- Repo root: `/home/cat/Stuff/Projects/Quantum/CSE299.3-Group-1`
- Browser binary: `/home/cat/.local/share/distrobox/homes/dev/.local/bin/chromium`
  (Ungoogled Chromium, headless). The puppeteer MCP is NOT usable here
  (no Chrome 131 in its cache).
- Harness modules: `test/browser/browser-probe.js` (`launchBrowser`,
  `probeBrowser`, `startStaticServer`) and `test/browser/cdp-client.js`
  (`CdpClient`).
- Scripts now live in the project scripts folder:
  `/home/cat/Stuff/Projects/Quantum/CSE299.3-Group-1/scripts/` —
  `probe.mjs` … `probe9.mjs` and `browser-operate-prompt.md`.

## How to launch

```js
import { launchBrowser, probeBrowser } from '<repo>/test/browser/browser-probe.js';
import { CdpClient } from '<repo>/test/browser/cdp-client.js';

const probe = probeBrowser();
if (!probe.found) { /* bail: no browser */ }
const harness = await launchBrowser(probe.binary, 'index.html', <free_port>);
// harness.port = debugging port; harness.fileUrl = http://127.0.0.1:<httpPort>/index.html

const list = await (await fetch(`http://127.0.0.1:${harness.port}/json/list`)).json();
const page = list.find((t) => t.type === 'page') || list[0];
const cdp = new CdpClient(page.webSocketDebuggerUrl);
await cdp.connect();
await cdp.enable('Runtime');
await cdp.enable('DOM');
await cdp.enable('Page');
// optional: await cdp.enable('Network'); cdp.on('Network.responseReceived', ...); cdp.on('Network.loadingFailed', ...);
cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error') console.log('CONSOLE_ERR', JSON.stringify(p.args)); });
cdp.on('Runtime.exceptionThrown', (p) => console.log('EXCEPTION', JSON.stringify(p).slice(0, 900)));
cdp.on('Runtime.uncaughtException', (p) => console.log('UNCAUGHT', JSON.stringify(p).slice(0, 900)));

// Wait until location is an http://127.0.0.1 URL, then wait ~6-8s for init.
const waitLocation = async () => { /* poll cdp.evaluate('location.href') until starts with 'http://127.0.0.1' */ };
await waitLocation();
await new Promise((r) => setTimeout(r, 8000));
```

## Gotchas (do not rediscover)

1. The harness static server previously served everything as `text/html`.
   That was fixed (MIME map: `.js → text/javascript; charset=utf-8`, etc.).
   If module fetches fail with `Failed to fetch dynamically imported module`,
   the MIME fix is missing/regressed — fix
   `test/browser/browser-probe.js` `startStaticServer` before retrying.
2. `src/ui/browser-ui-tabs.js` `checkOverflow` must NOT call an undefined
   `removeMoreTab`; it should remove the `.tab-more` node via
   `strip.querySelector('.tab-more')?.remove()` and call `removeDropdown(strip)`.
3. Expected healthy post-init state:
   - `document.getElementById('gate-palette')` contains `button[data-name]`
     children (18 gates).
   - `#circuit` canvas has a 2d context and non-zero size.
   - No exceptions/uncaught errors after init.
   - `#drag-ghost` may exist during drag interactions.

## Operating guidance

- Evaluate via `await cdp.evaluate(expression)`; use
  `{ expression, returnByValue: true, awaitPromise: true }` semantics via the
  CdpClient helper. For async expressions, wrap in an async IIFE and `await`.
- Get canvas geometry:
  `document.getElementById('circuit').getBoundingClientRect()` → {x,y,w,h,top,left,right,bottom}.
- Palette buttons: `[...document.querySelectorAll('#gate-palette button[data-name]')]`.
- Input: try `await cdp.send('Input.dispatchMouseEvent', { type, x, y, button, clickCount })`.
  If CDP rejects params (`Invalid parameters ... double value expected`), fall back
  to dispatching synthetic events:
  `canvas.dispatchEvent(new PointerEvent('pointerdown', {bubbles:true, cancelable:true, pointerId:1, pointerType:'mouse', button:0, buttons:1, clientX, clientY, offsetX, offsetY}))` and similarly `pointermove`, `pointerup` on the canvas (and `click` on palette buttons).

## Current goal for the operating agent

Verify the drag-ghost interaction end-to-end in the real browser:

1. Select a gate from `#gate-palette button[data-name]`.
2. Dispatch canvas `pointerdown` → confirm `#drag-ghost` appears (phase =
   picked) and is positioned under the cursor.
3. Dispatch canvas `pointermove` (drag) → confirm ghost follows / updates.
4. Dispatch canvas `pointerup` → confirm placement (gate added; check
   `#code-view` value / status element).
5. Report exact behaviors and any exceptions.

## Reporting format

- List init health checks and results.
- List ghost lifecycle observations (appeared? position? disappeared?).
- List placement outcome.
- Capture any console errors / exceptions verbatim.
