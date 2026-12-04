import { getActiveTheme } from '../style/theme.js';
import { StateVector } from '../../core/StateVector.js';
import { sampleHistogram } from '../../measurement/_measurement.js';

const MAX_BARS = 256;
const DENSE_LIMIT = 4096;
const MIN_BAR_W = 12;
const BAR_GAP = 6;
const CSS_H = 190;
const MAX_BAR_W = 48;

export function initInspectorHistogramView(app, containerEl) {
  const histEl = document.createElement('div');
  histEl.style.overflowX = 'auto';
  histEl.style.width = '100%';
  histEl.style.marginTop = '8px';
  containerEl.appendChild(histEl);

  let boundary = null;
  let sampleCache = null;
  const epochOf = (a) => (typeof a.getSampleEpoch === 'function' ? a.getSampleEpoch() : 0);

  function setBoundary(boundary_) {
    boundary = boundary_;
  }

  function sampleFrom(state, shots) {
    const sv = new StateVector(state.numQubits());
    const size = state.size();
    const re = sv.getRawRe();
    const im = sv.getRawIm();
    for (let i = 0; i < size; i += 1) {
      re[i] = state.getRe(i);
      im[i] = state.getIm(i);
    }
    return sampleHistogram(sv, shots);
  }

  function renderShots() {
    containerEl.appendChild(histEl);
    histEl.innerHTML = '';

    let shots;
    let hist;
    if (boundary && boundary.step !== undefined && typeof app.getStateAtStep === 'function') {
      shots = Number.isFinite(app.shots) ? Math.floor(app.shots) : 1024;
      // Cached per (circuit, step, shots, epoch): layout-driven re-renders must not resample
      // (and must not replay the circuit just to look up the state).
      const circuit = app.currentCircuit;
      if (sampleCache && sampleCache.circuit === circuit && sampleCache.step === boundary.step && sampleCache.shots === shots && sampleCache.epoch === epochOf(app)) {
        hist = sampleCache.hist;
      } else {
        const state = app.getStateAtStep(boundary.step);
        if (!state) {
          histEl.textContent = 'No state at selected step.';
          return;
        }
        hist = sampleFrom(state, shots);
        sampleCache = { circuit, step: boundary.step, shots, epoch: epochOf(app), hist };
      }
    } else {
      hist = app.sampleShots ? app.sampleShots() : null;
      shots = app.shots;
      if (!hist) {
        histEl.textContent = 'No shots sampled.';
        return;
      }
    }

    const numQubits = app.numQubits;
    const labels = Number.isInteger(numQubits) ? null : (app.ketLabels ? app.ketLabels() : []);
    const size = labels ? labels.length : 2 ** numQubits;
    const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    const cssW = histEl.clientWidth > 0 ? histEl.clientWidth : 400;
    const labelOf = (i) => (labels ? (labels[i] || `|${i}>`) : '|' + i.toString(2).padStart(numQubits, '0') + '>');

    // Small registers show every outcome (including zero counts); large ones only the sampled
    // outcomes, so the view never walks 2^n entries.
    const entries = [];
    let maxCount = 0;
    if (size <= DENSE_LIMIT) {
      for (let i = 0; i < size; i += 1) entries.push({ index: i, count: hist.get(i) ?? 0, label: labelOf(i) });
    } else {
      for (const [i, count] of hist) entries.push({ index: i, count, label: labelOf(i) });
    }
    for (const e of entries) if (e.count > maxCount) maxCount = e.count;

    let shown = entries;
    let truncated = false;
    if (entries.length > MAX_BARS) {
      shown = entries
        .slice()
        .sort((a, b) => b.count - a.count || a.index - b.index)
        .slice(0, MAX_BARS)
        .sort((a, b) => a.index - b.index);
      truncated = true;
    } else {
      shown = entries.slice().sort((a, b) => a.index - b.index);
    }

    const n = Math.max(shown.length, 1);
    const barW = Math.min(MAX_BAR_W, Math.max(MIN_BAR_W, Math.floor((cssW + BAR_GAP) / n) - BAR_GAP));
    const totalW = n * (barW + BAR_GAP) - BAR_GAP;
    const drawW = Math.max(cssW, totalW);

    const canvas = document.createElement('canvas');
    canvas.width = drawW * dpr;
    canvas.height = CSS_H * dpr;
    canvas.style.display = 'block';
    canvas.style.margin = '2px auto';
    canvas.style.width = drawW + 'px';
    canvas.style.height = CSS_H + 'px';
    const hint = `Histogram of sampled outcomes: bar height = how many of the ${shots} shots gave each outcome, labelled |q_{n-1}…q_0⟩ with q0 the rightmost bit. Sampling does not collapse the state`;
    canvas.title = hint;
    canvas.setAttribute('aria-label', hint);
    histEl.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const ch = CSS_H - 64;
    const cy0 = CSS_H - 26;
    let x = Math.max(0, Math.floor((drawW - totalW) / 2));
    const drawBar = (count, label) => {
      const h = maxCount > 0 ? (count / maxCount) * ch : 0;
      ctx.fillStyle = getActiveTheme().accent;
      ctx.fillRect(x, cy0 - h, barW, h);
      ctx.fillStyle = getActiveTheme().textMuted;
      ctx.font = '10px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(label, x + barW / 2, cy0 + 13);
      ctx.fillText(`${count}`, x + barW / 2, cy0 - h - 6);
      x += barW + BAR_GAP;
    };
    for (const e of shown) {
      drawBar(e.count, e.label);
    }
    ctx.fillStyle = getActiveTheme().textMuted;
    ctx.font = '11px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(`Shot histogram (${shots} shots)`, drawW / 2, 18);

    if (truncated) {
      const cap = document.createElement('div');
      cap.style.fontSize = '11px';
      cap.style.color = getActiveTheme().warning;
      cap.style.textAlign = 'center';
      cap.style.marginTop = '4px';
      cap.textContent = `Showing top ${MAX_BARS} of ${size} outcomes by count; ${entries.length - MAX_BARS} additional outcomes not shown.`;
      histEl.appendChild(cap);
    }
  }

  return { renderShots, setBoundary };
}

