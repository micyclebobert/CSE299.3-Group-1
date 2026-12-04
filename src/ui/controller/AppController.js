import { encode as urlEncode, decode as urlDecode } from '../../circuit/URLCodec.js';
import { classifyStatus } from '../panel/OutputLog.js';
import { sizeAdvisory, MAX_EPHEMERAL_QUBITS } from '../../sim/_limits.js';
import { AppControllerPlacement } from './AppControllerPlacement.js';
import { AppControllerGates } from './AppControllerGates.js';
import { AppControllerStructure } from './AppControllerStructure.js';
import { AppControllerDebugger } from './AppControllerDebugger.js';
import { AppControllerBreakpoints } from './AppControllerBreakpoints.js';
import { AppControllerTransport } from './AppControllerTransport.js';
import { AppControllerRibbon } from './AppControllerRibbon.js';
import { AppControllerInspector } from './AppControllerInspector.js';
import { AppControllerShots } from './AppControllerShots.js';
import { AppControllerTrace } from './AppControllerTrace.js';
import { AppControllerDetails } from './AppControllerDetails.js';
import { AppControllerSelection } from './AppControllerSelection.js';
import { Toast } from '../shell/Toast.js';
import { decoratePaletteButton } from '../sidebar/_paletteButton.js';
export class AppController {
  // Properties prefixed with `_` are private and must not be accessed directly
  // from browser views or tests. Use the public getters below instead.
  constructor({
    history, interaction, catalog, theme, Inspector,
    Debugger, DebuggerUI,
    AIBuilderUI, IOAnalyzerUI,
    canvasEl, paletteEl, inspectorEl, codeEl, statusEl, cache, gateInfo,
  }) {
    this._gateInfo = gateInfo || null;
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
    this._toast = statusEl ? Toast(statusEl, { onDismiss: (text) => { for (const cb of this._toastDismissCbs ?? []) cb(text); } }) : null;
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
    this._cursor = null; this._pastePreview = false;
    this._multi = null; this._anchor = null; this._clipboard = null; this._rubberBand = null;
    this._renderPalette();
    this._bindPalette();
    this._bindCanvas();
    this._bindResize();
    this.resetCircuit(2);
  }
  // Each hook accepts any number of listeners; registering one never replaces another.
  onRender(cb) { this._renderCbs.push(cb); }
  // Injected gate metadata table (name -> info) from _main.js; null when not injected.
  get gateInfo() { return this._gateInfo; }
  get gateDescriptions() {
    if (!this._gateInfo) return undefined;
    const out = {};
    for (const [name, info] of Object.entries(this._gateInfo)) out[name] = info.summary;
    return out;
  }
  onInspector(cb) { this._inspectorCbs.push(cb); }
  onCode(cb) { this._codeCbs.push(cb); }
  // Any number of listeners for selection/circuit changes (Gate Properties, undo buttons).
  onChange(cb) { this._changeCbs.push(cb); }
  // Zoom is a pure render scale; pointer coordinates map back to unscaled "world" pixels.
  get viewScale() { return this._viewScale; }
  setViewScale(scale) { this._viewScale = Number.isFinite(scale) && scale > 0 ? scale : 1; }
  canvasToWorld(x, y) { return { x: x / this._viewScale, y: y / this._viewScale }; }
  setHoverCell(cell) { this._hoverCell = cell; }
  getHoverCell() { return this._hoverCell; }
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
      conflictCells: this._conflictCells ?? [],
      ...this.selectionPayload(),
      ...this.playheadPayload(),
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
  // advisory: message for the Output log (null in the dense range); size: { tier, label, detail } for the status bar.
  getQubitLimitStatus(numQubits) {
    const maxQubits = MAX_EPHEMERAL_QUBITS;
    const allowed = Number.isInteger(numQubits) && numQubits >= 1 && numQubits <= maxQubits;
    const size = allowed ? sizeAdvisory(numQubits) : null;
    return { allowed, advisory: size ? size.message : null, size, maxQubits };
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
  _bumpDocumentEpoch() {
    this._documentEpoch = this.documentEpoch + 1;
    this._resetDocumentState();
  }
  // A new document starts without the previous one's breakpoints, selection or highlighted basis state.
  _resetDocumentState() {
    this.clearAllBreakpoints();
    this._selectedColumn = null; this._selectedRow = null; this._multi = null; this._anchor = null;
    this._highlights = null; this._hoverCell = null; this._cursor = null; this._pastePreview = false;
    this._highlightBasis = null;
    this._pauseInfo = null;
    this.notify();
  }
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
  // The armed gate is also drawn as a ghost inside the keyboard cursor cell, so repaint when one is shown.
  setSelectedEntry(entry) { this._selectedEntry = entry; if (this._cursor) this.draw(); }
  // The armed palette entry and the selected canvas gate are independent.
  clearArmedEntry() { this._selectedEntry = null; this._armSticky = false; if (this._cursor) this.draw(); this._emitChange(); }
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
        decoratePaletteButton(btn, entry);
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
    const level = classifyStatus(msg);
    for (const cb of this._statusCbs ?? []) cb(msg, level);
    // With an Output log attached only errors toast; everything else lives in the log.
    if (!this._toast || (this._statusCbs?.length && level !== 'error')) return;
    this._toast.show(msg);
  }
  // True while an error toast is on screen (the status bar then leaves that text to the toast).
  get toastActive() { return Boolean(this._toast && this._toast.active); }
  onToastDismiss(cb) { (this._toastDismissCbs ??= []).push(cb); }
  onStatus(cb) { (this._statusCbs ??= []).push(cb); }
  setStatus(msg) { this._status(msg); }
}
Object.assign(AppController.prototype, AppControllerPlacement, AppControllerGates, AppControllerStructure, AppControllerDebugger, AppControllerBreakpoints, AppControllerTransport, AppControllerInspector, AppControllerShots, AppControllerSelection, AppControllerTrace, AppControllerRibbon, AppControllerDetails);
