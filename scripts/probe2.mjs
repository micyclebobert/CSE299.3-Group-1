import { launchBrowser, probeBrowser } from '/home/cat/Stuff/Projects/Quantum/CSE299.3-Group-1/test/browser/browser-probe.js';
import { CdpClient } from '/home/cat/Stuff/Projects/Quantum/CSE299.3-Group-1/test/browser/cdp-client.js';

const probe = probeBrowser();
if (!probe.found) { console.log('NO_BROWSER'); process.exit(0); }
const harness = await launchBrowser(probe.binary, 'index.html', 9222);
let cdp = null;
try {
  const versionInfo = await (async () => {
    const deadline = Date.now() + 30000;
    const poll = () => fetch(`http://127.0.0.1:${harness.port}/json/version`).then(async (r) => { if (!r.ok) throw new Error('http ' + r.status); return r.json(); }).catch((err) => { if (Date.now() >= deadline) throw err; return new Promise((res) => setTimeout(res, 250)).then(poll); });
    return poll();
  })();
  const listRes = await fetch(`http://127.0.0.1:${harness.port}/json/list`);
  const targets = await listRes.json();
  const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
  cdp = new CdpClient(pageTarget.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.enable('Runtime');
  await cdp.enable('DOM');
  await cdp.enable('Page');
  cdp.on('Runtime.consoleAPICalled', (p) => console.log('CONSOLE', p.type, JSON.stringify(p.args || []).slice(0, 1500)));
  cdp.on('Runtime.exceptionThrown', (p) => console.log('EXCEPTION', JSON.stringify(p).slice(0, 2500)));
  cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error' || p.type === 'warning') console.log('CONSOLE_', p.type, JSON.stringify(p.args || []).slice(0, 1500)); });

  const waitLocation = async () => { const deadline = Date.now() + 20000; while (Date.now() < deadline) { const res = await cdp.evaluate('location.href'); const v = res.result && res.result.value; if (typeof v === 'string' && v.startsWith('http://127.0.0.1')) return v; await new Promise((r) => setTimeout(r, 200)); } return null; };
  await waitLocation();
  await new Promise((r) => setTimeout(r, 3000));

  const dump = await cdp.evaluate(`(() => {
    const g = (s) => { const el = document.querySelector(s); if (!el) return null; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return { x: r.x, y: r.y, w: r.width, h: r.height, display: cs.display, gridArea: cs.gridArea, gridRow: cs.gridRow, gridCol: cs.gridColumn, inlineGridRows: el.style.gridTemplateRows, inlineGridCols: el.style.gridTemplateColumns, inlineGridAreas: el.style.gridTemplateAreas }; };
    const pal = document.querySelector('#gate-palette');
    return {
      readyState: document.readyState,
      href: location.href,
      app: g('#app'),
      left: g('#panel-left'),
      main: g('#panel-main'),
      right: g('#panel-right'),
      bottom: g('#panel-bottom'),
      canvas: g('#circuit'),
      paletteText: pal ? pal.textContent.slice(0, 400) : null,
      paletteHTML: pal ? pal.innerHTML.slice(0, 1500) : null,
      buttons: [...document.querySelectorAll('#gate-palette button')].map((b) => ({ name: b.dataset.name, text: b.textContent, cls: b.className })),
      status: document.getElementById('status') ? document.getElementById('status').textContent : null,
      winKeys: Object.keys(window).filter((k) => /app|simqc|circuit/i.test(k)),
    };
  })()`);
  console.log('DUMP', JSON.stringify(dump, null, 1));

  await harness.kill();
} finally {
  if (cdp) cdp.close();
  await harness.kill();
}
process.exit(0);
