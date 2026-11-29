import { launchBrowser, probeBrowser } from '/home/cat/Stuff/Projects/Quantum/CSE299.3-Group-1/test/browser/browser-probe.js';
import { CdpClient } from '/home/cat/Stuff/Projects/Quantum/CSE299.3-Group-1/test/browser/cdp-client.js';

const probe = probeBrowser();
console.log('PROBE', JSON.stringify(probe));

if (!probe.found) {
  console.log('NO_BROWSER');
  process.exit(0);
}

const harness = await launchBrowser(probe.binary, 'index.html', 9222);
let cdp = null;
try {
  const versionInfo = await (async () => {
    const deadline = Date.now() + 30000;
    const poll = () =>
      fetch(`http://127.0.0.1:${harness.port}/json/version`)
        .then(async (r) => { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
        .catch((err) => { if (Date.now() >= deadline) throw err; return new Promise((res) => setTimeout(res, 250)).then(poll); });
    return poll();
  })();
  console.log('VERSION', JSON.stringify(versionInfo));

  const listRes = await fetch(`http://127.0.0.1:${harness.port}/json/list`);
  const targets = await listRes.json();
  const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
  console.log('PAGE', JSON.stringify({ id: pageTarget.id, url: pageTarget.url, type: pageTarget.type }));

  cdp = new CdpClient(pageTarget.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.enable('Runtime');
  await cdp.enable('DOM');
  await cdp.enable('Page');
  cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error' || p.type === 'exception') console.log('CONSOLE_ERR', JSON.stringify(p).slice(0, 2000)); });
  cdp.on('Runtime.exceptionThrown', (p) => console.log('EXCEPTION', JSON.stringify(p).slice(0, 2000)));

  const waitLocation = async () => {
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      const res = await cdp.evaluate('location.href');
      const v = res.result && res.result.value;
      if (typeof v === 'string' && v.startsWith('http://127.0.0.1')) return v;
      await new Promise((r) => setTimeout(r, 200));
    }
    return null;
  };
  const loc = await waitLocation();
  console.log('LOCATION', loc);
  await new Promise((r) => setTimeout(r, 2500));

  const state = await cdp.evaluate(`(() => {
    const q = (s) => { const el = document.querySelector(s); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, display: getComputedStyle(el).display, visible: r.width > 0 && r.height > 0 }; };
    return {
      readyState: document.readyState,
      href: location.href,
      hasCanvas: !!document.querySelector('#circuit'),
      hasPalette: !!document.querySelector('#gate-palette'),
      paletteButtons: [...document.querySelectorAll('#gate-palette button[data-name]')].map((b) => b.dataset.name),
      canvas: q('#circuit'),
      app: q('#app'),
      left: q('#panel-left'),
      main: q('#panel-main'),
      right: q('#panel-right'),
      bottom: q('#panel-bottom'),
      codeView: q('#code-view'),
      status: q('#status'),
      resizeLeft: q('#resize-left-main'),
      resizeRight: q('#resize-main-right'),
      resizeBottom: q('#resize-main-bottom'),
      ghost: !!document.getElementById('drag-ghost'),
      drop: !!document.getElementById('drop-target'),
    };
  })()`);
  console.log('STATE', JSON.stringify(state));

  // helper: dispatch pointer events on canvas at client coords
  const fire = async (type, x, y, extra = {}) => {
    await cdp.evaluate(`((type, x, y, extra) => {
      const canvas = document.querySelector('#circuit');
      const r = canvas.getBoundingClientRect();
      const opts = { bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1, clientX: x, clientY: y, ...extra };
      const ev = new PointerEvent(type, opts);
      canvas.dispatchEvent(ev);
      return { type, x, y, offsetX: ev.offsetX, offsetY: ev.offsetY, rect: { left: r.left, top: r.top, w: r.width, h: r.height } };
    })(${JSON.stringify(type)}, ${x}, ${y}, ${JSON.stringify(extra)})`);
  };

  // click palette H button
  const paletteInfo = await cdp.evaluate(`(() => {
    const btn = [...document.querySelectorAll('#gate-palette button[data-name]')].find((b) => b.dataset.name === 'H');
    if (!btn) return null;
    const r = btn.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: btn.textContent, visible: r.width > 0 && r.height > 0 };
  })()`);
  console.log('PALETTE_H', JSON.stringify(paletteInfo));

  // real click via DOM
  const clicked = await cdp.evaluate(`(() => {
    const btn = [...document.querySelectorAll('#gate-palette button[data-name]')].find((b) => b.dataset.name === 'H');
    if (!btn) return { ok: false, reason: 'no button' };
    btn.click();
    return { ok: true, text: btn.textContent, selected: btn.classList.contains('selected') };
  })()`);
  console.log('PALETTE_CLICK', JSON.stringify(clicked));

  const canvasRect = await cdp.evaluate(`(() => { const r = document.querySelector('#circuit').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, left: r.left, top: r.top }; })()`);
  console.log('CANVAS_RECT', JSON.stringify(canvasRect));

  const fireInfo = await fire('pointerdown', canvasRect.left + 100, canvasRect.top + 100);
  console.log('POINTERDOWN', JSON.stringify(fireInfo));
  const moveInfo = await fire('pointermove', canvasRect.left + 100, canvasRect.top + 100);
  console.log('POINTERMOVE', JSON.stringify(moveInfo));
  const upInfo = await fire('pointerup', canvasRect.left + 100, canvasRect.top + 100);
  console.log('POINTERUP', JSON.stringify(upInfo));

  await new Promise((r) => setTimeout(r, 1500));

  const after = await cdp.evaluate(`(() => ({
    status: document.getElementById('status') ? document.getElementById('status').textContent : null,
    codeView: (document.getElementById('code-view') || {}).value,
    ghostDisplay: (document.getElementById('drag-ghost') || {}).style ? document.getElementById('drag-ghost').style.display : null,
    dropDisplay: (document.getElementById('drop-target') || {}).style ? document.getElementById('drop-target').style.display : null,
    paletteSelected: [...document.querySelectorAll('#gate-palette button[data-name]')].filter((b) => b.classList.contains('selected')).map((b) => b.dataset.name),
  }))()`);
  console.log('AFTER', JSON.stringify(after));

  await harness.kill();
} finally {
  if (cdp) cdp.close();
  await harness.kill();
}
process.exit(0);
