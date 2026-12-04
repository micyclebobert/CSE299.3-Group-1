import { getActiveTheme } from '../style/theme.js';

export const STATE_TOP_K = 16;
const CELL = 'padding:2px;';
const RIGHT = 'padding:2px;text-align:right';

export function entropyColor(sL) {
  const t = Math.min(1, Math.max(0, sL / 0.5));
  const r = Math.round(215 * t);
  const g = Math.round(230 - 44 * t);
  const b = Math.round(164 - 39 * t);
  return `rgb(${r},${g},${b})`;
}

export function fmt(v) {
  return v.toFixed(3);
}

// Top-k basis states by probability. Uses the controller's bounded query when present and falls
// back to scanning amplitudes()/ketLabels() (small circuits, mocks).
export function topEntries(app, k = STATE_TOP_K) {
  if (typeof app.topAmplitudes === 'function') {
    const top = app.topAmplitudes(k);
    if (top) return top;
  }
  const amps = typeof app.amplitudes === 'function' ? app.amplitudes() : [];
  const labels = typeof app.ketLabels === 'function' ? app.ketLabels() : [];
  const live = [];
  for (let i = 0; i < amps.length; i += 1) {
    if (amps[i].prob > 1e-12) live.push({ index: i, label: labels[i], re: amps[i].re, im: amps[i].im, prob: amps[i].prob });
  }
  live.sort((a, b) => b.prob - a.prob || a.index - b.index);
  return { entries: live.slice(0, k), total: live.length, size: amps.length };
}

function moreNote(top, cols) {
  const hidden = top.total - top.entries.length;
  return hidden > 0 ? `<tr><td colspan="${cols}" style="${CELL}color:${getActiveTheme().textMuted}">… ${hidden} more basis states not shown</td></tr>` : '';
}

export function stateVectorText(app) {
  const top = topEntries(app);
  const lines = top.entries.map((a) => {
    const phase = Math.atan2(a.im, a.re);
    return `${a.label}: ${a.re.toFixed(6)} ${a.im >= 0 ? '+' : '-'} ${Math.abs(a.im).toFixed(6)}i  (prob ${a.prob.toFixed(6)}, phase ${phase.toFixed(6)} rad)`;
  });
  if (top.total > top.entries.length) lines.push(`… ${top.total - top.entries.length} more basis states not shown`);
  return lines.join('\n');
}

function th(text, align) {
  return `<th style="text-align:${align};padding:2px;">${text}</th>`;
}

export function initInspectorStateView(app, container) {
  function renderAmplitudes() {
    const top = topEntries(app);
    let html = `<table style="font-size:12px;width:100%;border-collapse:collapse;"><thead><tr>${th('State', 'left')}${th('Re', 'right')}${th('Im', 'right')}${th('Phase', 'right')}${th('Probability', 'right')}</tr></thead><tbody>`;
    for (const a of top.entries) {
      html += `<tr><td style="${CELL}color:${getActiveTheme().accent}">★${a.label}</td><td style="${RIGHT}">${a.re.toFixed(4)}</td><td style="${RIGHT}">${a.im.toFixed(4)}</td><td style="${RIGHT}">${Math.atan2(a.im, a.re).toFixed(3)}rad</td><td style="${RIGHT}">${a.prob.toFixed(4)}</td></tr>`;
    }
    html += moreNote(top, 5);
    return html + '</tbody></table>';
  }

  function renderProbabilities() {
    const top = topEntries(app);
    let html = `<table style="font-size:12px;width:100%;border-collapse:collapse;"><thead><tr>${th('State', 'left')}${th('Probability', 'right')}${th('Distribution', 'left')}</tr></thead><tbody>`;
    for (const a of top.entries) {
      const barW = Math.round(a.prob * 100);
      html += `<tr><td style="${CELL}color:${getActiveTheme().accent}">★${a.label}</td><td style="${RIGHT}">${(a.prob * 100).toFixed(2)}%</td><td style="${CELL}"><div style="background:${getActiveTheme().border};height:6px;width:100px;"><div style="background:${getActiveTheme().accent};height:6px;width:${barW}px;"></div></div></td></tr>`;
    }
    html += moreNote(top, 3);
    return html + '</tbody></table>';
  }

  function renderStateVectorText() {
    const text = stateVectorText(app);
    return `<pre style="font-size:11px;line-height:1.4;margin:8px 0;white-space:pre-wrap;word-break:break-all;color:${getActiveTheme().textMuted};background:${getActiveTheme().panel};padding:6px;border:1px solid ${getActiveTheme().border};border-radius:4px;overflow:auto;">${text.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</pre>`;
  }

  function renderStateVectorChart() {
    let html = '<div style="font-size:11px;color:' + getActiveTheme().textMuted + ';margin:10px 0 4px 0;">State vector · probability by basis state</div>';
    html += '<canvas id="simqc-state-vector-chart" style="display:block;margin:0 auto;width:100%;height:180px;background:' + getActiveTheme().panel + ';border:1px solid ' + getActiveTheme().border + ';border-radius:4px;"></canvas>';
    return html;
  }

  function drawStateVectorChart() {
    const canvasEl = container.querySelector ? container.querySelector('#simqc-state-vector-chart') : null;
    if (!canvasEl || !canvasEl.getContext) return;
    const top = topEntries(app);
    const ctx = canvasEl.getContext('2d');
    const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    const rect = canvasEl.getBoundingClientRect();
    const cssW = rect.width > 0 ? rect.width : 500;
    const cssH = rect.height > 0 ? rect.height : 180;
    canvasEl.width = cssW * dpr;
    canvasEl.height = cssH * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    const shown = top.entries;
    if (shown.length === 0) {
      ctx.fillStyle = getActiveTheme().textMuted;
      ctx.font = '12px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('No amplitudes to show', cssW / 2, cssH / 2);
      return;
    }
    const maxProb = shown[0].prob;
    const pad = 40;
    const slot = (cssW - pad * 2) / shown.length;
    const barW = Math.max(3, Math.min(48, slot - 6));
    const ch = cssH - 50;
    const cy0 = cssH - 30;
    ctx.font = '10px system-ui';
    ctx.textAlign = 'center';
    shown.forEach((e, i) => {
      const x = pad + i * slot + (slot - barW) / 2;
      const h = (e.prob / maxProb) * ch;
      ctx.fillStyle = getActiveTheme().accent;
      ctx.fillRect(x, cy0 - h, barW, h);
      ctx.fillStyle = getActiveTheme().textMuted;
      if (slot >= 34) {
        ctx.fillText(e.label, x + barW / 2, cy0 + 13, slot - 2);
        ctx.fillText((e.prob * 100).toFixed(1) + '%', x + barW / 2, cy0 - h - 6, slot - 2);
      }
    });
    if (top.total > shown.length) {
      ctx.fillStyle = getActiveTheme().textMuted;
      ctx.font = '11px system-ui';
      ctx.fillText(`Top ${shown.length} of ${top.total} populated states`, cssW / 2, 14);
    }
  }

  function renderDensityMatrix() {
    const n = app.numQubits;
    if (n === 0) return '';
    if (typeof app.heavyReadoutsEnabled === 'function' && !app.heavyReadoutsEnabled()) {
      return `<div style="font-size:11px;color:${getActiveTheme().warning};margin:10px 0 4px 0;">Reduced density matrices and entanglement readouts are off for ${n} qubits (slow). <button type="button" data-action="heavy-readouts">Compute now</button></div>`;
    }
    let html = '<div style="font-size:11px;color:' + getActiveTheme().textMuted + ';margin:10px 0 4px 0;">Reduced 2×2 density matrix ρ_q (per qubit row)</div>';
    html += `<table style="font-size:11px;width:100%;border-collapse:collapse;"><thead><tr>${th('Row', 'left')}${th('ρ00', 'right')}${th('ρ11', 'right')}${th('Re ρ01', 'right')}${th('Im ρ01', 'right')}</tr></thead><tbody>`;
    for (let q = 0; q < n; q += 1) {
      const dm = app.densityMatrix(q);
      html += `<tr><td style="${CELL}color:${getActiveTheme().accent}">q${q}</td><td style="${RIGHT}">${dm.rho00.toFixed(4)}</td><td style="${RIGHT}">${dm.rho11.toFixed(4)}</td><td style="${RIGHT}">${dm.re01.toFixed(4)}</td><td style="${RIGHT}">${dm.im01.toFixed(4)}</td></tr>`;
    }
    return html + '</tbody></table>';
  }

  function renderState() {
    container.innerHTML = renderAmplitudes() + renderProbabilities() + renderDensityMatrix() + renderStateVectorText() + renderStateVectorChart();
    drawStateVectorChart();
    const heavyBtn = container.querySelector ? container.querySelector('[data-action="heavy-readouts"]') : null;
    if (heavyBtn) heavyBtn.addEventListener('click', () => app.enableHeavyReadouts());
  }

  return { renderState, renderAmplitudes, renderProbabilities };
}

export { initInspectorStateView as inspectorStateView };
