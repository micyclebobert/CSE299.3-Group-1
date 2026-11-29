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
  cdp.on('Runtime.consoleAPICalled', (p) => { console.log('CONSOLE', p.type, JSON.stringify(p.args || []).slice(0, 1200)); });
  cdp.on('Runtime.exceptionThrown', (p) => console.log('EXCEPTION', JSON.stringify(p).slice(0, 2500)));
  cdp.on('Runtime.uncaughtException', (p) => console.log('UNCAUGHT', JSON.stringify(p).slice(0, 2500)));

  const waitLocation = async () => { const deadline = Date.now() + 20000; while (Date.now() < deadline) { const res = await cdp.evaluate('location.href'); const v = res.result && res.result.value; if (typeof v === 'string' && v.startsWith('http://127.0.0.1')) return v; await new Promise((r) => setTimeout(r, 200)); } return null; };
  await waitLocation();
  await new Promise((r) => setTimeout(r, 6000));

  for (let i = 0; i < 24; i += 1) {
    const s = await cdp.evaluate(`({ ghost: !!document.getElementById('drag-ghost'), pal: (document.querySelector('#gate-palette')||{textContent:'NO'}).textContent.slice(0,60), ready: document.readyState, inline: getComputedStyle(document.getElementById('app')).gridTemplateAreas })`);
    console.log('POLL', i, JSON.stringify(s));
    if (s.ghost) break;
    await new Promise((r) => setTimeout(r, 500));
  }

  const res = await cdp.evaluate(`(() => {
    const out = { resources: performance.getEntriesByType('resource').map((r) => ({ n: r.name.slice(0, 90), t: r.initiatorType, s: r.transferSize })), nav: performance.getEntriesByType('navigation').map((n) => ({ name: n.name, start: n.startTime, dur: n.duration })) };
    return out;
  })()`);
  console.log('RES', JSON.stringify(res));
  await harness.kill();
} finally {
  if (cdp) cdp.close();
  await harness.kill();
}
process.exit(0);
