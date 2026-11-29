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
  cdp.on('Runtime.consoleAPICalled', (p) => { if (['error', 'warning'].includes(p.type)) console.log('CONSOLE_', p.type, JSON.stringify(p.args || []).slice(0, 1500)); });
  cdp.on('Runtime.exceptionThrown', (p) => console.log('EXCEPTION', JSON.stringify(p).slice(0, 2500)));
  cdp.on('Runtime.uncaughtException', (p) => console.log('UNCAUGHT', JSON.stringify(p).slice(0, 2500)));
  cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'log') console.log('CONSOLE_LOG', JSON.stringify(p.args || []).slice(0, 800)); });

  const waitLocation = async () => { const deadline = Date.now() + 20000; while (Date.now() < deadline) { const res = await cdp.evaluate('location.href'); const v = res.result && res.result.value; if (typeof v === 'string' && v.startsWith('http://127.0.0.1')) return v; await new Promise((r) => setTimeout(r, 200)); } return null; };
  await waitLocation();
  for (let i = 0; i < 30; i += 1) { await new Promise((r) => setTimeout(r, 500)); const s = await cdp.evaluate(`(window.__simqcReady !== undefined) ? window.__simqcReady : null`); if (i === 0) console.log('TICK0', JSON.stringify(s)); }
  const dump = await cdp.evaluate(`(() => {
    const pal = document.querySelector('#gate-palette');
    const modules = [...document.querySelectorAll('script[type="module"]')].map((s) => ({ src: s.src, text: s.textContent.slice(0, 120) }));
    const res = performance.getEntriesByType('resource').map((r) => ({ name: r.name.slice(-60), state: r.initiatorType, dur: Math.round(r.duration) }));
    return {
      readyState: document.readyState,
      modules,
      palText: pal ? pal.textContent.slice(0, 200) : null,
      resCount: res.length,
      resSample: res.slice(-12),
      hasGhost: !!document.getElementById('drag-ghost'),
      appGrid: getComputedStyle(document.getElementById('app')).gridTemplateAreas,
    };
  })()`);
  console.log('DUMP2', JSON.stringify(dump));
  await harness.kill();
} finally {
  if (cdp) cdp.close();
  await harness.kill();
}
process.exit(0);
