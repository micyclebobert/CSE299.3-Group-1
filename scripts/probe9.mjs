import { launchBrowser, probeBrowser } from '/home/cat/Stuff/Projects/Quantum/CSE299.3-Group-1/test/browser/browser-probe.js';
import { CdpClient } from '/home/cat/Stuff/Projects/Quantum/CSE299.3-Group-1/test/browser/cdp-client.js';

const probe = probeBrowser();
if (!probe.found) { console.log('NO_BROWSER'); process.exit(0); }
const harness = await launchBrowser(probe.binary, 'index.html', 9666);
let cdp = null;
try {
  const versionInfo = await (async () => { const deadline = Date.now() + 30000; const poll = () => fetch(`http://127.0.0.1:${harness.port}/json/version`).then(async (r) => { if (!r.ok) throw new Error('http ' + r.status); return r.json(); }).catch((err) => { if (Date.now() >= deadline) throw err; return new Promise((res) => setTimeout(res, 250)).then(poll); }); return poll(); })();
  const listRes = await fetch(`http://127.0.0.1:${harness.port}/json/list`);
  const targets = await listRes.json();
  const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
  cdp = new CdpClient(pageTarget.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.enable('Runtime');
  await cdp.enable('DOM');
  await cdp.enable('Page');
  cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error') console.log('CONSOLE_ERR', JSON.stringify(p.args || []).slice(0, 800)); });
  cdp.on('Runtime.exceptionThrown', (p) => console.log('EXCEPTION', JSON.stringify(p).slice(0, 900)));
  cdp.on('Runtime.uncaughtException', (p) => console.log('UNCAUGHT', JSON.stringify(p).slice(0, 900)));
  const waitLocation = async () => { const deadline = Date.now() + 25000; while (Date.now() < deadline) { const res = await cdp.evaluate('location.href'); const v = res.result && res.result.value; if (typeof v === 'string' && v.startsWith('http://127.0.0.1')) return v; await new Promise((r) => setTimeout(r, 200)); } return null; };
  const url = await waitLocation();
  console.log('URL', url);
  await new Promise((r) => setTimeout(r, 8000));
  const rect = await cdp.evaluate(`(function () { const c = document.getElementById('circuit'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, top: r.top, left: r.left, bottom: r.bottom, right: r.right }; })()`);
  console.log('RECT', JSON.stringify(rect));

  const ghostBefore = await cdp.evaluate(`() => !!document.getElementById('drag-ghost')`);
  console.log('GHOST_BEFORE', JSON.stringify(ghostBefore));

  const down = await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, button: 'left', clickCount: 1 });
  console.log('MOUSE_DOWN', JSON.stringify(down));
  await new Promise((r) => setTimeout(r, 700));
  const mid = await cdp.evaluate(`() => { const g = document.getElementById('drag-ghost'); if (!g) return null; const r = g.getBoundingClientRect(); const cs = getComputedStyle(g); return { x: r.x, y: r.y, w: r.width, h: r.height, display: cs.display, opacity: cs.opacity, cls: g.className }; }`);
  console.log('GHOST_MID', JSON.stringify(mid));
  const move = await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: rect.left + rect.width / 2 + 40, y: rect.top + rect.height / 2 + 20 });
  console.log('MOUSE_MOVE', JSON.stringify(move));
  await new Promise((r) => setTimeout(r, 700));
  const mid2 = await cdp.evaluate(`() => { const g = document.getElementById('drag-ghost'); if (!g) return null; const r = g.getBoundingClientRect(); const cs = getComputedStyle(g); return { x: r.x, y: r.y, w: r.width, h: r.height, display: cs.display, opacity: cs.opacity }; }`);
  console.log('GHOST_MID2', JSON.stringify(mid2));
  const up = await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.left + rect.width / 2 + 40, y: rect.top + rect.height / 2 + 20, button: 'left', clickCount: 1 });
  console.log('MOUSE_UP', JSON.stringify(up));
  await new Promise((r) => setTimeout(r, 700));
  const ghostAfter = await cdp.evaluate(`() => !!document.getElementById('drag-ghost')`);
  console.log('GHOST_AFTER', JSON.stringify(ghostAfter));
  await harness.kill();
} finally {
  if (cdp) cdp.close();
  try { await harness.kill(); } catch (e) {}
}
process.exit(0);
