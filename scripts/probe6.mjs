import { launchBrowser, probeBrowser } from '/home/cat/Stuff/Projects/Quantum/CSE299.3-Group-1/test/browser/browser-probe.js';
import { CdpClient } from '/home/cat/Stuff/Projects/Quantum/CSE299.3-Group-1/test/browser/cdp-client.js';

const probe = probeBrowser();
if (!probe.found) { console.log('NO_BROWSER'); process.exit(0); }
const harness = await launchBrowser(probe.binary, 'index.html', 9333);
let cdp = null;
try {
  const versionInfo = await (async () => { const deadline = Date.now() + 30000; const poll = () => fetch(`http://127.0.0.1:${harness.port}/json/version`).then(async (r) => { if (!r.ok) throw new Error('http ' + r.status); return r.json(); }).catch((err) => { if (Date.now() >= deadline) throw err; return new Promise((res) => setTimeout(res, 250)).then(poll); }); return poll(); })();
  const listRes = await fetch(`http://127.0.0.1:${harness.port}/json/list`);
  const targets = await listRes.json();
  const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
  console.log('PAGE_URL', pageTarget.url);
  cdp = new CdpClient(pageTarget.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.enable('Runtime');
  await cdp.enable('DOM');
  await cdp.enable('Page');
  cdp.on('Runtime.consoleAPICalled', (p) => { console.log('CONSOLE', p.type, JSON.stringify(p.args || []).slice(0, 1500)); });
  cdp.on('Runtime.exceptionThrown', (p) => console.log('EXCEPTION', JSON.stringify(p).slice(0, 2500)));
  cdp.on('Runtime.uncaughtException', (p) => console.log('UNCAUGHT', JSON.stringify(p).slice(0, 1500)));
  const waitLocation = async () => { const deadline = Date.now() + 25000; while (Date.now() < deadline) { const res = await cdp.evaluate('location.href'); const v = res.result && res.result.value; if (typeof v === 'string' && v.startsWith('http://127.0.0.1')) return v; await new Promise((r) => setTimeout(r, 200)); } return null; };
  const url = await waitLocation();
  console.log('URL', url);
  await new Promise((r) => setTimeout(r, 6000));

  const info = await cdp.evaluate(`(async () => {
    const resources = performance.getEntriesByType('resource').map((r) => ({ n: r.name, t: r.initiatorType, s: r.transferSize }));
    const mres = await fetch('/src/ui/shell/browserApp.js').then((r) => r.text()).then((t) => 'FETCH_OK:' + t.length).catch((e) => 'FETCH_ERR:' + String(e));
    const modScripts = [...document.querySelectorAll('script[type="module"]')].map((s) => ({ src: s.src, text: s.textContent.slice(0, 300) }));
    const pal = document.getElementById('gate-palette');
    const app = document.getElementById('app');
    const ghost = document.getElementById('drag-ghost');
    return {
      resources,
      mres,
      modScripts,
      palText: pal ? pal.textContent.slice(0, 80) : 'NOEL',
      appInline: app ? app.getAttribute('style') : 'NOEL',
      ghostExists: !!ghost,
      readyState: document.readyState,
      scripts: [...document.querySelectorAll('script')].map((s) => ({ src: s.src, type: s.type }))
    };
  })()`);
  console.log('INFO', JSON.stringify(info, null, 1));
  await harness.kill();
} finally {
  if (cdp) cdp.close();
  try { await harness.kill(); } catch (e) {}
}
process.exit(0);
