import { launchBrowser, probeBrowser } from '/home/cat/Stuff/Projects/Quantum/CSE299.3-Group-1/test/browser/browser-probe.js';
import { CdpClient } from '/home/cat/Stuff/Projects/Quantum/CSE299.3-Group-1/test/browser/cdp-client.js';

const probe = probeBrowser();
if (!probe.found) { console.log('NO_BROWSER'); process.exit(0); }
const harness = await launchBrowser(probe.binary, 'index.html', 9555);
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
  cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error' || p.type === 'warning') console.log('CONSOLE', p.type, JSON.stringify(p.args || []).slice(0, 800)); });
  cdp.on('Runtime.exceptionThrown', (p) => console.log('EXCEPTION', JSON.stringify(p).slice(0, 900)));
  cdp.on('Runtime.uncaughtException', (p) => console.log('UNCAUGHT', JSON.stringify(p).slice(0, 900)));
  const waitLocation = async () => { const deadline = Date.now() + 25000; while (Date.now() < deadline) { const res = await cdp.evaluate('location.href'); const v = res.result && res.result.value; if (typeof v === 'string' && v.startsWith('http://127.0.0.1')) return v; await new Promise((r) => setTimeout(r, 200)); } return null; };
  const url = await waitLocation();
  console.log('URL', url);
  await new Promise((r) => setTimeout(r, 8000));
  const st = await cdp.evaluate(`(async () => {
    const pal = document.getElementById('gate-palette');
    const btns = pal ? pal.querySelectorAll('button[data-name]').length : -1;
    const canvas = document.getElementById('circuit');
    const cctx = canvas && canvas.getContext('2d');
    let canvasInfo = null;
    try { canvasInfo = { w: canvas.width, h: canvas.height, cw: canvas.clientWidth, ch: canvas.clientHeight }; } catch (e) { canvasInfo = 'ctx-err'; }
    const panels = {};
    for (const id of ['panel-left','panel-main','panel-right','panel-bottom']) { const el = document.getElementById(id); const r = el.getBoundingClientRect(); panels[id] = { x: r.x, y: r.y, w: r.width, h: r.height }; }
    const app = document.getElementById('app');
    return { palText: pal ? pal.textContent.slice(0, 60) : 'NOEL', btns, canvasInfo, panels, appStyle: app ? app.getAttribute('style') : 'NOEL', ghost: !!document.getElementById('drag-ghost') };
  })()`);
  console.log('ST', JSON.stringify(st));
  await harness.kill();
} finally {
  if (cdp) cdp.close();
  try { await harness.kill(); } catch (e) {}
}
process.exit(0);
