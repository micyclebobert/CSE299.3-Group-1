import { launchBrowser, probeBrowser } from '/home/cat/Stuff/Projects/Quantum/CSE299.3-Group-1/test/browser/browser-probe.js';
import { CdpClient } from '/home/cat/Stuff/Projects/Quantum/CSE299.3-Group-1/test/browser/cdp-client.js';

const probe = probeBrowser();
if (!probe.found) { console.log('NO_BROWSER'); process.exit(0); }
const harness = await launchBrowser(probe.binary, 'index.html', 9444);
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
  await cdp.send('Network.enable');
  cdp.on('Runtime.consoleAPICalled', (p) => { console.log('CONSOLE', p.type, JSON.stringify(p.args || []).slice(0, 1500)); });
  cdp.on('Runtime.exceptionThrown', (p) => console.log('EXCEPTION', JSON.stringify(p).slice(0, 2500)));
  cdp.on('Runtime.uncaughtException', (p) => console.log('UNCAUGHT', JSON.stringify(p).slice(0, 1500)));
  cdp.on('Network.responseReceived', (p) => { const r = p.response || {}; console.log('NETRESP', (r.url || '').slice(0, 120), r.status, r.mimeType || ''); });
  cdp.on('Network.loadingFailed', (p) => { const d = p.errorText || {}; console.log('NETFAIL', (p.requestId || '') , JSON.stringify(d)); });
  const waitLocation = async () => { const deadline = Date.now() + 25000; while (Date.now() < deadline) { const res = await cdp.evaluate('location.href'); const v = res.result && res.result.value; if (typeof v === 'string' && v.startsWith('http://127.0.0.1')) return v; await new Promise((r) => setTimeout(r, 200)); } return null; };
  const url = await waitLocation();
  console.log('URL', url);
  await new Promise((r) => setTimeout(r, 8000));

  const dyn = await cdp.evaluate(`(async () => {
    const out = {};
    try { const m = await import('/src/ui/shell/browserApp.js'); out.importerOk = true; out.keys = Object.keys(m).join(','); } catch (e) { out.importerErr = String(e && e.message || e); }
    try { const m2 = await import('/src/main.js'); out.mainOk = true; out.mainKeys = Object.keys(m2).join(','); } catch (e) { out.mainErr = String(e && e.message || e); }
    return out;
  })()`);
  console.log('DYN', JSON.stringify(dyn));
  await new Promise((r) => setTimeout(r, 3000));
  const st = await cdp.evaluate(`({ ghost: !!document.getElementById('drag-ghost'), pal: (document.getElementById('gate-palette')||{textContent:'NO'}).textContent.slice(0,60) })`);
  console.log('ST', JSON.stringify(st));
  await harness.kill();
} finally {
  if (cdp) cdp.close();
  try { await harness.kill(); } catch (e) {}
}
process.exit(0);
