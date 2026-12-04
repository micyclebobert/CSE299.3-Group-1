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

  const dyn = await cdp.evaluate(`(async () => {
    try {
      const m = await import('/src/ui/shell/browserApp.js');
      const keys = Object.keys(m);
      let callErr = null;
      try { m.browserApp(); } catch (e) { callErr = String(e && e.stack || e); }
      await new Promise((r) => setTimeout(r, 3000));
      return { ok: true, keys, callErr, ghost: !!document.getElementById('drag-ghost'), pal: (document.querySelector('#gate-palette')||{textContent:'NO'}).textContent.slice(0,60) };
    } catch (e) { return { ok: false, err: String(e && e.stack || e) }; }
  })()`);
  console.log('DYN', JSON.stringify(dyn));

  const dyn2 = await cdp.evaluate(`(async () => {
    try {
      const m = await import('/src/editor/Interaction.js');
      return { ok: true, keys: Object.keys(m) };
    } catch (e) { return { ok: false, err: String(e && e.stack || e) }; }
  })()`);
  console.log('DYN2', JSON.stringify(dyn2));
  await harness.kill();
} finally {
  if (cdp) cdp.close();
  await harness.kill();
}
process.exit(0);
