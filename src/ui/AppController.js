import { encode as urlEncode, decode as urlDecode } from '../circuit/URLCodec.js';
import { evaluate as evaluateLimits, MAX_EPHEMERAL_QUBITS } from '../sim/limits.js';
import { appControllerPlacement } from './AppControllerPlacement.js';
import { appControllerGates } from './AppControllerGates.js';
import { appControllerStructure } from './AppControllerStructure.js';
import { appControllerDebugger } from './AppControllerDebugger.js';
import { appControllerInspector } from './AppControllerInspector.js';
import { appControllerShots } from './AppControllerShots.js';
export class AppController {
  // Properties prefixed with `_` are private and must not be accessed directly
  // from browser views or tests. Use the public getters below instead.
  constructor({
    history, interaction, catalog, theme, Inspector,
    Debugger, DebuggerUI,
    AIBuilderUI, IOAnalyzerUI,
    canvasEl, paletteEl, inspectorEl, codeEl, statusEl, cache,
  }) {
    this._history = history;
    this._interaction = interaction;
    this._catalog = catalog;
    this._userEntries = [];
    this._collapsedCategories = new Set();
    this._theme = theme;
    this._Inspector = Inspector;
    this._Debugger = Debugger || null;
    this._DebuggerUI = DebuggerUI || null;
    this._AIBuilderUI = AIBuilderUI || null;
    this._IOAnalyzerUI = IOAnalyzerUI || null;
    this._cache = cache || null;
    this._canvasEl = canvasEl;
    this._ctx = canvasEl.getContext('2d');
    this._paletteEl = paletteEl;
    this._inspectorEl = inspectorEl;
    this._codeEl = codeEl;
    this._statusEl = statusEl;
    this._currentCircuit = null;
    this._stepTrace = null;
    this._debugger = null;
    this._debuggerUI = null;
    this._inspector = null;
    this._aiBuilder = null;
    this._ioAnalyzer = null;
    this._shots = 1024;
    this._pointer = { x: 0, y: 0 };
    this._selectedEntry = null;
    this._selectedColumn = null;
    this._selectedRow = null;
    this._renderCbs = [];
    this._inspectorCbs = [];
    this._codeCbs = [];
    this._editSubcircuitCb = null;
    this._changeCbs = [];
    this._viewScale = 1;
    this._hoverCell = null;
    this._renderPalette();
    this._bindPalette();
    this._bindCanvas();
    this._bindResize();
    this.resetCircuit(2);
  }
  // Each hook accepts any number of listeners; registering one never replaces another.
  onRender(cb) { this._renderCbs.push(cb); }
  onInspector(cb) { this._inspectorCbs.push(cb); }
  onCode(cb) { this._codeCbs.push(cb); }
  // Any number of listeners for selection/circuit changes (Gate Properties, undo buttons).
  onChange(cb) { this._changeCbs.push(cb); }
  // Zoom is a pure render scale; pointer coordinates map back to unscaled "world" pixels.
  get viewScale() { return this._viewScale; }
  setViewScale(scale) { this._viewScale = Number.isFinite(scale) && scale > 0 ? scale : 1; }
  canvasToWorld(x, y) { return { x: x / this._viewScale, y: y / this._viewScale }; }
  setHoverCell(cell) { this._hoverCell = cell; }
  _emitChange() { for (const cb of this._changeCbs) cb(); }
  // The library registers a handler so Gate Properties can open a box's definition.
  onEditSubcircuit(cb) { this._editSubcircuitCb = cb; }
  editSubcircuit(name) {
    if (this._editSubcircuitCb) this._editSubcircuitCb(name);
    else this._status(`Editing subcircuits is unavailable.`);
  }
  // Run fn with notifications suppressed, then notify once (simulate / run-to-breakpoint).
  _batched(fn) {
    this._batchDepth = (this._batchDepth || 0) + 1;
    try { return fn(); } finally { this._batchDepth -= 1; }
  }
  notify() {
    if (this._batchDepth > 0) return;
    const payload = {
      circuit: this._currentCircuit,
      purity: this._inspector ? this.purityGammas() : null,
      selectedCell: this.getSelectedCell(),
      currentVirtualColumn: this.getCurrentVirtualColumn(),
      breakpoints: this.getBreakpointColumns(),
      hoverCell: this._hoverCell,
      scale: this._viewScale,
      pointer: this._pointer ? { ...this._pointer } : { x: 0, y: 0 },
    };
    for (const cb of this._renderCbs) cb(payload);
    for (const cb of this._inspectorCbs) cb(payload);
    for (const cb of this._codeCbs) cb(payload);
    this._emitChange();
  }
  refreshDebuggerTimeline() {
    this.notify();
  }
  get currentCircuit() { return this._currentCircuit; }
  getStepTrace() {
    if (!this._stepTrace) return null;
    const trace = this._stepTrace;
    const state = trace.currentState;
    const numQubits = state.numQubits();
    const size = state.size();
    // Copied immutable snapshot: consumers cannot observe later trace steps
    // through this reference, and the underlying buffers are private copies.
    const re = new Float64Array(size);
    const im = new Float64Array(size);
    for (let i = 0; i < size; i += 1) {
      re[i] = state.getRe(i);
      im[i] = state.getIm(i);
    }
    return Object.freeze({
      step: trace.step,
      scheduleLength: trace.scheduleLength,
      numQubits: trace.numQubits,
      currentState: Object.freeze({
        numQubits() { return numQubits; },
        size() { return size; },
        getRe(i) { return re[i]; },
        getIm(i) { return im[i]; },
        probability(i) { const r = re[i], ii = im[i]; return r * r + ii * ii; },
        probabilities() {
          const out = new Float64Array(size);
          for (let i = 0; i < size; i += 1) { const r = re[i], ii = im[i]; out[i] = r * r + ii * ii; }
          return out;
        },
        normSquared() {
          let sum = 0.0;
          for (let i = 0; i < size; i += 1) { const r = re[i], ii = im[i]; sum += r * r + ii * ii; }
          return sum;
        },
      }),
    });
  }
  getStateBoundary() {
    if (!this._stepTrace) {
      return { step: 0, totalSteps: 0, numQubits: this.numQubits, probabilities: new Float64Array(0) };
    }
    const state = this._stepTrace.currentState;
    return {
      step: this._stepTrace.step,
      totalSteps: this._stepTrace.scheduleLength,
      numQubits: this._stepTrace.numQubits,
      probabilities: state.probabilities(),
    };
  }
  getStateAtStep(step) {
    if (!this._stepTrace) return null;
    if (!Number.isInteger(step) || step < 0) return null;
    const priorStep = this._stepTrace.step;
    try {
      this._stepTrace.seek(step);
      const state = this._stepTrace.currentState;
      const numQubits = state.numQubits();
      const size = state.size();
      const re = new Float64Array(size);
      const im = new Float64Array(size);
      for (let i = 0; i < size; i += 1) {
        re[i] = state.getRe(i);
        im[i] = state.getIm(i);
      }
      return {
        numQubits() { return numQubits; },
        size() { return size; },
        getRe(i) { return re[i]; },
        getIm(i) { return im[i]; },
        probability(i) { const r = re[i], ii = im[i]; return r * r + ii * ii; },
        probabilities() {
          const out = new Float64Array(size);
          for (let i = 0; i < size; i += 1) { const r = re[i], ii = im[i]; out[i] = r * r + ii * ii; }
          return out;
        },
        normSquared() {
          let sum = 0.0;
          for (let i = 0; i < size; i += 1) { const r = re[i], ii = im[i]; sum += r * r + ii * ii; }
          return sum;
        },
      };
    } finally {
      this._stepTrace.seek(priorStep);
    }
  }
  getQubitLimitStatus(numQubits) {
    const maxQubits = MAX_EPHEMERAL_QUBITS;
    const allowed = Number.isInteger(numQubits) && numQubits >= 1 && numQubits <= maxQubits;
    let advisory = null;
    if (allowed && numQubits >= 15 && numQubits <= maxQubits) {
      const policy = evaluateLimits(numQubits);
      advisory = policy.advisory;
    }
    return { allowed, advisory, maxQubits };
  }
  get numQubits() { return this._currentCircuit ? this._currentCircuit.numQubits : 0; }
  get shots() { return this._shots; }
  get catalog() { return this._catalog; }
  allEntries() { return [...this._catalog, ...this._userEntries]; }
  findEntry(name) { return this.allEntries().find((e) => e.name === name) ?? null; }
  setUserEntries(entries) { this._userEntries = [...entries]; this._renderPalette(); }
  get canUndo() { return this._history.canUndo(); }
  get canRedo() { return this._history.canRedo(); }
  // aiBuilder/ioAnalyzer/cache are feature instances with their own controlled APIs.
  get aiBuilder() { return this._aiBuilder; }
  get ioAnalyzer() { return this._ioAnalyzer; }
  get cache() { return this._cache; }
  get builderNumQubits() { return this._aiBuilder ? this._aiBuilder.numQubits : 0; }
  get debuggerUI() {
    if (!this._debuggerUI) return null;
    return {
      getCurrentStep: () => this._debuggerUI.getCurrentStep(),
      getTotalSteps: () => this._debuggerUI.getTotalSteps(),
      isAtStart: () => this._debuggerUI.isAtStart(),
      isAtEnd: () => this._debuggerUI.isAtEnd(),
    };
  }
  get debugger() {
    if (!this._debugger) return null;
    return {
      getCurrentStep: () => this._debugger.getCurrentStep(),
      getTotalSteps: () => this._debugger.getTotalSteps(),
      isAtStart: () => this._debugger.isAtStart(),
      isAtEnd: () => this._debugger.isAtEnd(),
      getMode: () => this._debugger.getMode(),
      getNumQubits: () => this._debugger.getNumQubits(),
      getTimelineSummary: () => this._debugger.getTimelineSummary(),
    };
  }
  setBuilderNumQubits(numQubits) {
    if (this._aiBuilder) this._aiBuilder.setNumQubits(numQubits);
  }
  // Bumped whenever a whole circuit replaces the document (import, new, AI apply).
  get documentEpoch() { return this._documentEpoch ?? 0; }
  _bumpDocumentEpoch() { this._documentEpoch = this.documentEpoch + 1; }
  historyReaches(circuit) { return this._history.reaches(circuit); }
  // Makes the current circuit the undo baseline (used after the startup restore).
  resetHistory() { this._history.clear(); this._history.push(this._currentCircuit); }
  undo() {
    const prev = this._history.undo();
    if (prev) {
      this._setCircuit(prev, { record: false });
      this._status('Undo.');
    }
    return prev;
  }
  redo() {
    const next = this._history.redo();
    if (next) {
      this._setCircuit(next, { record: false });
      this._status('Redo.');
    }
    return next;
  }
  getPointer() { return this._pointer; }
  setPointer(x, y) { this._pointer = { x, y }; }
  getSelectedEntry() { return this._selectedEntry; }
  setSelectedEntry(entry) { this._selectedEntry = entry; }
  // The armed palette entry and the selected canvas gate are independent.
  clearArmedEntry() { this._selectedEntry = null; this._emitChange(); }
  clearSelection() { this._selectedEntry = null; this._selectedColumn = null; this._selectedRow = null; this.draw(); this._emitChange(); }
  // Drops the cell selection when its gate no longer exists (undo, import, delete elsewhere).
  _validateSelection() {
    if (this._selectedColumn === null || this._selectedRow === null) return;
    const hit = this._interaction.getSelectedGate(this._currentCircuit, this._selectedColumn, this._selectedRow);
    if (hit.conflict) { this._selectedColumn = null; this._selectedRow = null; }
  }
  getSelectedCell() { return this._selectedColumn === null || this._selectedRow === null ? null : { column: this._selectedColumn, row: this._selectedRow }; }
  _renderPalette() {
    this._paletteEl.textContent = '';
    const byCat = new Map();
    for (const entry of this.allEntries()) {
      if (!byCat.has(entry.category)) byCat.set(entry.category, []);
      byCat.get(entry.category).push(entry);
    }
    for (const [category, entries] of byCat) {
      const group = document.createElement('div');
      group.className = 'palette-group';

      const collapsed = this._collapsedCategories.has(category);
      const h = document.createElement('div');
      h.className = 'panel-title palette-group-header';
      if (typeof h.setAttribute === 'function') {
        h.setAttribute('role', 'button');
        h.setAttribute('tabindex', '0');
        h.setAttribute('aria-expanded', String(!collapsed));
      }
      h.dataset.category = category;
      const label = document.createElement('span');
      label.textContent = category;
      const chevron = document.createElement('span');
      chevron.className = 'palette-chevron';
      chevron.textContent = collapsed ? '\u25b8' : '\u25be';
      h.appendChild(label);
      h.appendChild(chevron);
      h.addEventListener('click', (ev) => {
        if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
        this._toggleCategory(category);
      });
      h.addEventListener('keydown', (ev) => {
        if (ev.key !== 'Enter' && ev.key !== ' ') return;
        if (typeof ev.preventDefault === 'function') ev.preventDefault();
        this._toggleCategory(category);
      });
      group.appendChild(h);

      const row = document.createElement('div');
      row.className = 'palette-group-body';
      row.style.display = collapsed ? 'none' : 'grid';
      row.style.gridTemplateColumns = 'repeat(2, minmax(0, 1fr))';
      row.style.gap = '6px';
      for (const entry of entries) {
        const btn = document.createElement('button');
        btn.textContent = entry.label;
        btn.title = `${entry.category} \u2022 arity ${entry.arity}${
          entry.parameterized ? ` \u2022 \u03b8=${entry.defaultTheta.toFixed(2)}rad` : ''
        }`;
        btn.dataset.name = entry.name;
        if (this._selectedEntry && this._selectedEntry.name === entry.name && btn.classList) btn.classList.add('selected');
        if (entry.builtin) btn.title = `${entry.label} \u2022 ${entry.arity} rows \u2022 built-in, double-click to edit a copy`;
        if (entry.disabled) {
          btn.disabled = true;
          btn.title = `${entry.label} \u2022 unavailable: it would contain the subcircuit being edited`;
        }
        if (entry.user) btn.title = `${entry.label} \u2022 ${entry.arity} rows \u2022 double-click to edit, right-click or Delete key to delete`;
        row.appendChild(btn);
      }
      group.appendChild(row);
      this._paletteEl.appendChild(group);
    }
  }
  _toggleCategory(category) {
    if (this._collapsedCategories.has(category)) {
      this._collapsedCategories.delete(category);
    } else {
      this._collapsedCategories.add(category);
    }
    this._renderPalette();
  }
  _bindPalette() {
    this._paletteEl.addEventListener('click', (ev) => {
      const btn = ev.target.closest('button[data-name]');
      if (!btn) return;
      const name = btn.dataset.name;
      const entry = this.findEntry(name);
      if (!entry) return;
      this._selectedEntry = entry;
    });
  }
  _bindCanvas() {
    if (!this._canvasEl) return;
    const move = (ev) => this.setPointer(ev.offsetX ?? 0, ev.offsetY ?? 0);
    this._canvasEl.addEventListener('pointermove', move);
    this._canvasEl.addEventListener('mousemove', move);
  }
  _bindResize() {
    window.addEventListener('resize', () => this.draw());
    this.draw();
  }
  encodeURL() {
    return urlEncode(this.serialize());
  }
  decodeURL(urlSafeBase64) {
    try {
      const json = urlDecode(urlSafeBase64);
      const result = this.deserialize(json);
      return { ok: result.ok, error: result.error };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }
  _status(msg) {
    if (!this._statusEl) return;
    this._statusEl.textContent = msg;
    // Messages fade after a few seconds so they never keep covering the inspector.
    if (typeof setTimeout !== 'function') return;
    if (this._statusTimer) clearTimeout(this._statusTimer);
    this._statusTimer = setTimeout(() => {
      this._statusTimer = null;
      if (this._statusEl && this._statusEl.textContent === msg) this._statusEl.textContent = '';
    }, 6000);
    if (this._statusTimer && typeof this._statusTimer.unref === 'function') this._statusTimer.unref();
  }
  setStatus(msg) { this._status(msg); }
}
Object.assign(AppController.prototype, appControllerPlacement, appControllerGates, appControllerStructure, appControllerDebugger, appControllerInspector, appControllerShots);
