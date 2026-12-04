// =============================================================================
// src/ui/panel/_inspectorStateView.js
// -----------------------------------------------------------------------------
// State tab: one amplitude table (ket, magnitude bar, phase disc + text, amplitude,
// probability) with hide-~0 / sort / ket filter / exact-vs-decimal controls and a
// bit-order legend. Clicking a row picks that basis state (marked on the canvas rows
// and shown in Details). The reduced density matrices live under "Advanced".
// Controls persist in this closure (UI state), the table is rebuilt on every render.
// =============================================================================

import { bitOrderHint } from '../shell/statusBarItems.js';
import { markTerm } from '../learn/glossary.js';
import { collectEntries, stateRows, amplitudeText, phaseText, probabilityText, phaseHue, ZERO_EPS } from './_stateTable.js';

// Generated from the row count (abbreviated for large n), e.g. "|q2 q1 q0⟩ — q0 is the top row".
function bitOrderLegend(numQubits) { return `${bitOrderHint(numQubits)} — q0 is the top row`; }

export function initInspectorStateView(app, container, { doc = typeof document === 'undefined' ? null : document } = {}) {
  const ui = { hideZero: true, sort: 'index', filter: '', exact: true };
  let tableEl = null;
  let advancedEl = null;
  let bitChip = null;

  const el = (tag, className, text) => {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function control(label, node) {
    const wrap = el('label', 'state-control');
    wrap.appendChild(node);
    wrap.appendChild(el('span', '', label));
    return wrap;
  }

  function buildControls() {
    const bar = el('div', 'state-controls');
    const hide = el('input');
    hide.type = 'checkbox';
    hide.checked = ui.hideZero;
    hide.addEventListener('change', () => { ui.hideZero = hide.checked; renderTable(); });
    const hideWrap = control('Hide ~0 amplitudes', hide);
    hideWrap.title = 'Hide basis states whose probability is at most 1e-9';
    bar.appendChild(hideWrap);
    const sort = el('select');
    for (const [value, label] of [['index', 'Sort by index'], ['prob', 'Sort by probability']]) {
      const opt = el('option', '', label);
      opt.value = value;
      sort.appendChild(opt);
    }
    sort.setAttribute('aria-label', 'Sort order');
    sort.title = 'List basis states by index or from most to least probable';
    sort.addEventListener('change', () => { ui.sort = sort.value; renderTable(); });
    bar.appendChild(sort);
    const search = el('input', 'state-search');
    search.type = 'search';
    search.placeholder = 'Filter kets, e.g. 101';
    search.setAttribute('aria-label', 'Filter basis states by ket');
    search.title = 'Show only kets whose bits contain this pattern; 10 matches |101> and |010>. Non-binary characters are ignored';
    search.addEventListener('input', () => { ui.filter = search.value; renderTable(); });
    bar.appendChild(search);
    const mode = el('button', '', 'Exact');
    mode.type = 'button';
    mode.title = 'Switch between exact values (1/√2, π/4) and decimals';
    mode.addEventListener('click', () => { ui.exact = !ui.exact; mode.textContent = ui.exact ? 'Exact' : 'Decimals'; renderTable(); });
    bar.appendChild(mode);
    bitChip = el('span', 'chip', bitOrderLegend(app.numQubits));
    bitChip.title = 'Ket bit order: q0 (the top row) is the rightmost bit';
    bar.appendChild(bitChip);
    return bar;
  }

  function buildRow(e) {
    const picked = app.getHighlightBasis ? app.getHighlightBasis() === e.index : false;
    const row = el('div', picked ? 'state-row selected' : 'state-row');
    row.setAttribute('role', 'button');
    row.title = picked ? 'Click to clear the marked basis state' : 'Click to mark this basis state on the canvas rows and show it in Details';
    row.setAttribute('tabindex', '0');
    row.dataset.index = String(e.index);
    const pick = () => {
      if (!app.setHighlightBasis) return;
      app.setHighlightBasis(picked ? null : e.index);
      renderTable();
    };
    row.addEventListener('click', pick);
    row.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pick(); } });
    row.appendChild(el('span', 'state-ket', e.label));
    const track = el('span', 'state-bar');
    const fill = el('span', 'state-bar-fill');
    fill.style.width = `${(Math.sqrt(Math.min(1, e.prob)) * 100).toFixed(1)}%`;
    track.title = `Magnitude |α| = ${Math.sqrt(Math.max(0, e.prob)).toFixed(4)}`;
    track.appendChild(fill);
    row.appendChild(track);
    const phase = el('span', 'state-phase');
    const disc = el('span', 'phase-disc');
    if (e.prob > ZERO_EPS) disc.style.backgroundColor = `hsl(${phaseHue(e.re, e.im).toFixed(0)} 70% 55%)`;
    disc.title = 'Disc colour = phase angle of the amplitude (hue 0-360 degrees)';
    phase.appendChild(disc);
    phase.appendChild(el('span', '', phaseText(e, ui.exact)));
    row.appendChild(phase);
    row.appendChild(el('span', 'state-amp', amplitudeText(e, ui.exact)));
    row.appendChild(el('span', 'state-prob', probabilityText(e.prob)));
    return row;
  }

  function renderTable() {
    if (!tableEl) return;
    tableEl.textContent = '';
    const head = el('div', 'state-row state-head');
    const headCell = (label) => { const c = el('span', '', label); c.title = 'Bar length = magnitude |α| = √probability'; return c; };
    const terms = { Ket: 'bit-order', Phase: 'phase', Amplitude: 'amplitude', 'Prob.': 'probability' };
    for (const label of ['Ket', 'Magnitude', 'Phase', 'Amplitude', 'Prob.']) head.appendChild(terms[label] ? markTerm(el('span', '', label), terms[label]) : headCell(label));
    tableEl.appendChild(head);
    if (bitChip) bitChip.textContent = bitOrderLegend(app.numQubits);
    const { entries, truncated, total } = collectEntries(app);
    const rows = stateRows(entries, ui);
    for (const e of rows) tableEl.appendChild(buildRow(e));
    const hasSource = typeof app.amplitudes === 'function' || typeof app.topAmplitudes === 'function';
    if (!hasSource) tableEl.appendChild(el('div', 'state-note', 'State readouts unavailable (inspector module not loaded).'));
    else if (rows.length === 0) tableEl.appendChild(el('div', 'state-note', 'No basis states match the current filter.'));
    if (truncated) tableEl.appendChild(el('div', 'state-note', `Showing the ${entries.length} most likely of ${total} populated basis states.`));
  }

  function renderAdvanced() {
    advancedEl.textContent = '';
    const summary = el('summary', '', 'Advanced: reduced density matrices');
    summary.title = 'The state of each row on its own, with the other rows traced out';
    advancedEl.appendChild(summary);
    const n = app.numQubits;
    if (typeof app.heavyReadoutsEnabled === 'function' && !app.heavyReadoutsEnabled()) {
      const note = el('div', 'state-note', `Reduced density matrices are off for ${n} qubits (slow). `);
      const btn = el('button', '', 'Compute now');
      btn.type = 'button';
      btn.title = 'Compute the reduced density matrices now; this can be slow for many rows';
      btn.addEventListener('click', () => app.enableHeavyReadouts());
      note.appendChild(btn);
      advancedEl.appendChild(note);
      return;
    }
    const grid = el('div', 'state-rho');
    const tips = { Row: 'Row index (q0 is the top row)', 'ρ00': 'Probability this row reads 0', 'ρ11': 'Probability this row reads 1', 'Re ρ01': 'Real part of the off-diagonal coherence', 'Im ρ01': 'Imaginary part of the off-diagonal coherence' };
    for (const label of Object.keys(tips)) { const h = el('span', 'state-head', label); h.title = tips[label]; grid.appendChild(h); }
    for (let q = 0; q < n; q += 1) {
      const dm = app.densityMatrix(q);
      for (const v of [`q${q}`, dm.rho00.toFixed(4), dm.rho11.toFixed(4), dm.re01.toFixed(4), dm.im01.toFixed(4)]) grid.appendChild(el('span', '', v));
    }
    advancedEl.appendChild(grid);
  }

  function renderState() {
    // Rebuilt only when the container was wiped meanwhile (e.g. by a "No state yet" message).
    if (!tableEl || tableEl.parentNode === null) {
      container.textContent = '';
      container.appendChild(buildControls());
      tableEl = el('div', 'state-table');
      container.appendChild(tableEl);
      advancedEl = el('details', 'section state-advanced');
      container.appendChild(advancedEl);
    }
    renderTable();
    renderAdvanced();
  }

  return { renderState };
}

