import { theme } from './theme.js';
import { entropyColor, fmt } from './inspectorStateView.js';

export function initInspectorBlochView(app, defaultEl) {
  let blochSubtab = 'register';
  function renderBloch(targetEl = defaultEl) {
    const inspectorEl = targetEl;
    const n = app.numQubits;
    // A removed row can leave the selected subtab pointing past the end.
    if (blochSubtab !== 'register' && Number(blochSubtab) >= n) blochSubtab = 'register';
    inspectorEl.innerHTML = '';

    const head = document.createElement('div');
    head.style.display = 'flex';
    head.style.alignItems = 'center';
    head.style.gap = '10px';
    head.style.marginBottom = '4px';

    const title = document.createElement('div');
    title.style.fontSize = '12px';
    title.style.lineHeight = '1.5';
    title.style.fontWeight = 'bold';
    title.textContent = 'Bloch Sphere';
    head.appendChild(title);

    const strip = document.createElement('div');
    strip.style.margin = '0';
    strip.style.display = 'flex';
    strip.style.gap = '6px';
    strip.style.flexWrap = 'wrap';
    const makeSub = (label, qKey, active) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.dataset.q = qKey;
      if (active) { b.classList.add('active'); }
      b.style.fontSize = '11px';
      b.style.padding = '2px 8px';
      return b;
    };
    strip.appendChild(makeSub('Register', 'register', blochSubtab === 'register'));
    for (let q = 0; q < n; q += 1) {
      strip.appendChild(makeSub(`Qubit ${q}`, String(q), blochSubtab === String(q)));
    }
    head.appendChild(strip);
    inspectorEl.appendChild(head);

    const container = document.createElement('div');
    container.style.textAlign = 'center';
    container.style.margin = '8px auto';
    const canvas = document.createElement('canvas');
    const SIZE = 260;
    const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    canvas.width = SIZE * dpr;
    canvas.height = SIZE * dpr;
    canvas.style.width = SIZE + 'px';
    canvas.style.height = SIZE + 'px';
    canvas.style.display = 'block';
    canvas.style.margin = '0 auto';
    container.appendChild(canvas);
    inspectorEl.appendChild(container);

    const readout = document.createElement('div');
    readout.style.fontSize = '11px';
    readout.style.color = 'var(--simqc-text-muted)';
    readout.style.marginTop = '6px';
    readout.style.textAlign = 'center';
    inspectorEl.appendChild(readout);

    function drawSphere(cx, cy, R, v, sL, drawArrow) {
      const ctx = canvas.getContext('2d');
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, 2 * Math.PI);
      ctx.strokeStyle = theme.borderStrong;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, cy, R, R * 0.35, 0, 0, 2 * Math.PI);
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - R, cy);
      ctx.lineTo(cx + R, cy);
      ctx.moveTo(cx, cy - R);
      ctx.lineTo(cx, cy + R);
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = theme.textMuted;
      ctx.font = '10px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('+x', cx + R + 10, cy + 4);
      ctx.fillText('+z', cx - 10, cy - R - 6);
      ctx.fillText('\u2212z', cx - 12, cy + R + 14);
      // Orthographic view tilted so +y points toward the viewer (down on screen).
      const yd = R * depthScale;
      ctx.beginPath();
      ctx.moveTo(cx, cy - yd);
      ctx.lineTo(cx, cy + yd);
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.stroke();
      ctx.fillStyle = theme.textMuted;
      ctx.fillText('+y', cx + 12, cy + yd + 10);
      ctx.fillText('\u2212y', cx + 12, cy - yd - 4);

      const len = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
      if (drawArrow && len > 0.02) {
        const { tx, ty } = projectBloch(v, cx, cy, R);
        const projectedLen = Math.sqrt((tx - cx) ** 2 + (ty - cy) ** 2);
        const color = entropyColor(sL);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(tx, ty);
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.stroke();
        const headLen = 12;
        const dx = projectedLen > 0 ? (tx - cx) / projectedLen : 0;
        const dy = projectedLen > 0 ? (ty - cy) / projectedLen : 0;
        const px = -dy;
        const py = dx;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx - headLen * dx + headLen * 0.5 * px, ty - headLen * dy + headLen * 0.5 * py);
        ctx.lineTo(tx - headLen * dx - headLen * 0.5 * px, ty - headLen * dy - headLen * 0.5 * py);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(tx, ty, 4, 0, 2 * Math.PI);
        ctx.fillStyle = color;
        ctx.fill();
      } else if (drawArrow) {
        const color = entropyColor(sL);
        ctx.beginPath();
        ctx.arc(cx, cy, 6, 0, 2 * Math.PI);
        ctx.fillStyle = color;
        ctx.fill();
      }
      return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
    }

    function draw() {
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const w = SIZE;
      const h = SIZE;
      const cx = w / 2;
      const cy = h / 2;
      const R = Math.min(cx, cy) * 0.78;
      ctx.clearRect(0, 0, w, h);

      if (blochSubtab === 'register') {
        ctx.fillStyle = theme.foreground;
        ctx.font = '11px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText(`Register Overview \u2014 ${n} qubit row(s)`, cx, 16);
        // Grid of per-qubit cells so every row fits however many there are.
        const cols = Math.max(1, Math.min(n, 4));
        const rows = Math.ceil(n / cols);
        const cw = w / cols;
        const ch = Math.min(56, (h - 28) / Math.max(rows, 1));
        for (let q = 0; q < n; q += 1) {
          const v = app.bloch(q);
          const sL = app.linearEntropy(q);
          const gamma = typeof app.purityGamma === 'function' ? app.purityGamma(q) : 1 - sL;
          const len = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
          const x = (q % cols) * cw + cw / 2;
          const y = 28 + Math.floor(q / cols) * ch;
          ctx.beginPath();
          ctx.arc(x, y + 8, 6, 0, 2 * Math.PI);
          ctx.fillStyle = entropyColor(sL);
          ctx.fill();
          ctx.fillStyle = theme.textMuted;
          ctx.font = '10px system-ui';
          ctx.fillText(`q${q}  |r|=${fmt(len)}`, x, y + 26, cw - 4);
          ctx.fillStyle = theme.foreground;
          ctx.fillText(`S_L=${fmt(sL)} \u03b3=${fmt(gamma)}`, x, y + 38, cw - 4);
        }
        readout.textContent = 'Register: colored dot = linear entropy (green pure \u2192 yellow entangled). |r|=1 surface, |r|=0 origin.';
      } else {
        const q = Number(blochSubtab);
        const v = app.bloch(q);
        const sL = app.linearEntropy(q);
        const len = drawSphere(cx, cy, R, v, sL, true);
        readout.textContent = `Qubit ${q}: r = (${fmt(v.x)}, ${fmt(v.y)}, ${fmt(v.z)}), |r| = ${fmt(len)}, S_L = ${fmt(sL)} (${len > 0.99 ? 'pure' : len < 0.05 ? 'maximally entangled' : 'partially entangled'})`;
      }
    }

    strip.addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-q]');
      if (!b) return;
      strip.querySelectorAll('button').forEach((bb) => bb.classList.remove('active'));
      b.classList.add('active');
      blochSubtab = b.dataset.q;
      draw();
    });

    draw();
  }
  return { renderBloch };
}

const depthScale = 0.35;

export function projectBloch(v, cx, cy, R) {
  // Orthographic projection consistent with the equator ellipse (radii R and R*depthScale):
  // every unit vector lands inside the sphere outline.
  const tx = cx + v.x * R;
  const ty = cy - v.z * R * Math.sqrt(1 - depthScale * depthScale) + v.y * R * depthScale;
  return { tx, ty };
}

export { initInspectorBlochView as inspectorBlochView };
