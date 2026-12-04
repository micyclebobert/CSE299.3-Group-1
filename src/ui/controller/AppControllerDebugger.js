// =============================================================================
// src/ui/controller/AppControllerDebugger.js
// -----------------------------------------------------------------------------
// Debugger control methods mixed into AppController.
// =============================================================================

import { makeStepColumnMap, stepToBoundary, resolveBoundary, columnToStep, appliedColumn, stepLabel } from './_stepColumnMap.js';

export const AppControllerDebugger = {
  // True when the optional debugger leaf was injected.
  hasDebugger() { return Boolean(this._Debugger); },

  simulate() {
    if (!this._stepTrace) return;
    this._batched(() => {
      if (this._debugger) {
        this._debugger.reset();
        while (this._debugger.getCurrentStep() < this._debugger.getTotalSteps()) {
          this._debugger.next();
        }
      } else {
        while (this._stepTrace.step < this._stepTrace.scheduleLength) this._stepTrace.next();
      }
    });
    this.notify();
    this._status(`Simulated ${this._stepTrace.scheduleLength} virtual column(s).`);
  },
  reset() {
    if (!this._debugger) return;
    this._debugger.reset();
    this.notify();
    this._status(`Rewound to |0...\u232a, ${this.describeStep(0)}.`);
  },
  step() {
    this.stepDebugger();
  },
  stepDebugger() {
    if (!this._debugger) return;
    this._debugger.next();
    this.notify();
  },
  stepPrevious() {
    if (!this._debugger) return;
    const prev = this._debugger.getCurrentStep() - 1;
    if (prev < 0) return;
    this._debugger.seek(prev);
    this.notify();
  },
  playPause() {
    if (!this._debugger) return;
    if (this._playInterval) {
      clearInterval(this._playInterval);
      this._playInterval = null;
      this._status('Paused.');
      this.notify();
      return;
    }
    const stepMs = 400;
    this._playInterval = setInterval(() => {
      if (this._debugger.isAtEnd()) {
        clearInterval(this._playInterval);
        this._playInterval = null;
        this._status('Playback reached end.');
        this.notify();
        return;
      }
      this._lastHit = null;
      this._debugger.next();
      if (this._reportPause()) {
        clearInterval(this._playInterval);
        this._playInterval = null;
      }
      this.notify();
    }, stepMs);
    this._status('Playing...');
    this.notify();
  },
  // Runs to the next breakpoint, or to the end when none is set (F5 / "continue").
  runToBreakpoint() {
    if (!this._debugger) return;
    this._lastHit = null;
    this._batched(() => this._debugger.runToBreakpoint());
    this._reportPause();
    this.notify();
  },
  runToPreviousBreakpoint() {
    if (!this._debugger) return;
    this._debugger.runToPreviousBreakpoint();
    this.notify();
  },
  seekDebugger(col) {
    if (!this._debugger) return;
    this._debugger.seek(col);
    this.notify();
  },
  _validBreakpointCol(col) {
    return Number.isInteger(col) && col >= 0 && col <= this.getTimelineMax();
  },
  addBreakpoint(col) {
    if (!this._debugger || !this._validBreakpointCol(col)) { this._status(`Invalid breakpoint step ${col}.`); return false; }
    this._bpModel().disabledSteps.delete(col);
    try { return this._debugger.addColumnBreakpoint(col); } catch (err) { this._status(`Invalid breakpoint step ${col}: ${err.message}`); return false; }
  },
  removeBreakpoint(col) {
    if (!this._debugger || !this._validBreakpointCol(col)) { this._status(`Invalid breakpoint step ${col}.`); return false; }
    return this._debugger.removeColumnBreakpoint(col);
  },
  toggleBreakpoint(col) {
    if (!this._debugger || !this._validBreakpointCol(col)) { this._status(`Invalid breakpoint step ${col}.`); return false; }
    this._bpModel().disabledSteps.delete(col);
    try { return this._debugger.toggleColumnBreakpoint(col); } catch (err) { this._status(`Invalid breakpoint step ${col}: ${err.message}`); return false; }
  },
  // Breakpoints are step indices; the ruler works in editor columns. A column's breakpoint sits on the
  // first step that executes it, and toggling removes every step breakpoint of that column.
  toggleColumnBreakpoint(column) {
    const map = this._columnOfStep ?? [];
    const steps = [];
    map.forEach((c, step) => { if (c === column) steps.push(step); });
    if (steps.length === 0) { this._status(`Column ${column + 1} has no gates to break on.`); return false; }
    const active = steps.filter((step) => this.hasBreakpoint(step));
    if (active.length > 0) {
      for (const step of active) this.removeBreakpoint(step);
      this._status(`Breakpoint removed from column ${column + 1}.`);
      return false;
    }
    const added = this.addBreakpoint(steps[0]);
    if (added) this._status(`Breakpoint set before column ${column + 1}.`);
    return added;
  },
  getBreakpoints() { return this._debugger?.getColumnBreakpoints() ?? []; },
  getBreakpointsWithStatus() {
    const step = this.getDebuggerStep();
    return this.getBreakpoints().map((col) => ({ column: col, active: col === step }));
  },
  hasBreakpoint(col) { return this._debugger?.hasColumnBreakpoint(col) ?? false; },
  addStepBreakpoint(step) {
    if (!this._debugger || !this._validBreakpointCol(step)) { this._status(`Invalid breakpoint step ${step}.`); return false; }
    try { return this._debugger.addStepBreakpoint(step); } catch (err) { this._status(`Invalid breakpoint step ${step}: ${err.message}`); return false; }
  },
  removeStepBreakpoint(step) {
    if (!this._debugger || !this._validBreakpointCol(step)) { this._status(`Invalid breakpoint step ${step}.`); return false; }
    return this._debugger.removeStepBreakpoint(step);
  },
  toggleStepBreakpoint(step) {
    if (!this._debugger || !this._validBreakpointCol(step)) { this._status(`Invalid breakpoint step ${step}.`); return false; }
    try { return this._debugger.toggleStepBreakpoint(step); } catch (err) { this._status(`Invalid breakpoint step ${step}: ${err.message}`); return false; }
  },
  getStepBreakpoints() { return this._debugger?.getStepBreakpoints() ?? []; },
  hasStepBreakpoint(step) { return this._debugger?.hasStepBreakpoint(step) ?? false; },

  getDebuggerStep() { return this._debuggerUI?.getCurrentStep() ?? 0; },
  getDebuggerTotal() { return this._debuggerUI?.getTotalSteps() ?? 0; },
  isDebuggerAtStart() { return this._debuggerUI?.isAtStart() ?? true; },
  isDebuggerAtEnd() { return this._debuggerUI?.isAtEnd() ?? true; },
  // Breakpoints are step indices; the editor draws them on the column that step executes next.
  getBreakpointColumns() {
    const map = this._columnOfStep;
    const out = [];
    for (const step of this.getBreakpoints()) {
      const column = map ? map[step] : step;
      if (Number.isInteger(column) && !out.includes(column)) out.push(column);
    }
    return out;
  },
  // Step <-> column mapping lives in stepColumnMap.js; these are the controller-facing wrappers.
  getStepMap() { return this._stepMap ?? makeStepColumnMap([], this._currentCircuit ? this._currentCircuit.columns.length : 0); },
  // Number of top-level columns fully executed at the current step (0..columns).
  // Column the user last sought by clicking, honoured only while the step is unchanged (empty columns).
  _preferredColumn() {
    const pref = this._boundaryPref;
    if (!pref) return undefined;
    if (pref.step !== this.getCurrentStep()) { this._boundaryPref = null; return undefined; }
    return pref.count;
  },
  getPlayheadBoundary() { return resolveBoundary(this.getStepMap(), this.getCurrentStep(), this._preferredColumn()).column; },
  getStepBoundary(step = this.getCurrentStep()) {
    return step === this.getCurrentStep() ? resolveBoundary(this.getStepMap(), step, this._preferredColumn()) : stepToBoundary(this.getStepMap(), step);
  },
  // Plain-text "where am I" for any step (default: the current one), e.g. "after column 3 (step 3/5)".
  describeStep(step = this.getCurrentStep(), opts = {}) {
    const preferred = step === this.getCurrentStep() ? this._preferredColumn() : undefined;
    return stepLabel(this.getStepMap(), step, { ...opts, preferred });
  },
  // Step count whose state is "after column": every step belonging to columns 0..column has run.
  stepAfterColumn(column) { return columnToStep(this.getStepMap(), column + 1); },
  seekAfterColumn(column) {
    if (!this._stepTrace || !Number.isInteger(column) || column < 0) return false;
    this.seek(this.stepAfterColumn(column));
    this._boundaryPref = { count: column + 1, step: this.getCurrentStep() };
    this.notify();
    return true;
  },
  // Ruler hover column (shows the ghost breakpoint dot); null when the pointer is elsewhere.
  setRulerHover(column) { this._rulerHover = Number.isInteger(column) ? column : null; },
  getRulerHover() { return this._rulerHover ?? null; },
  // Debugger/ruler/ribbon overlay state shared by notify() and draw().
  playheadPayload() {
    return { playheadBoundary: this.getPlayheadBoundary(), playheadLabel: this.getPlayheadLabel(), rulerHover: this.getRulerHover(), ribbon: this.getRibbon() };
  },
  // Ruler highlight: last fully applied column (-1 = none), consistent with the playhead.
  getCurrentVirtualColumn() { return appliedColumn(this.getStepMap(), this.getCurrentStep(), this._preferredColumn()); },
  getPlayheadLabel() { return this.describeStep(this.getCurrentStep(), { short: true }); },
  seek(col) {
    if (!this._stepTrace) return;
    this._stepTrace.seek(col);
    this._boundaryPref = null;
    this.notify();
  },
  getCurrentStep() { return this._stepTrace ? this._stepTrace.step : 0; },
  getTotalSteps() { return this._stepTrace ? this._stepTrace.scheduleLength : 0; },
  getTimelineMax() { return this.getTotalSteps(); },
  isAtStart() { return this._stepTrace ? this._stepTrace.step === 0 : true; },
  isAtEnd() { return this._stepTrace ? this._stepTrace.step >= this._stepTrace.scheduleLength : true; },
};
