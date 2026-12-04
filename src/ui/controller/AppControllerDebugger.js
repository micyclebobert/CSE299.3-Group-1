// =============================================================================
// src/ui/controller/AppControllerDebugger.js
// -----------------------------------------------------------------------------
// Debugger control methods mixed into AppController.
// =============================================================================

export const AppControllerDebugger = {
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
    this._status('Rewound to |0...\u232a at step 0.');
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
      return;
    }
    const stepMs = 400;
    this._playInterval = setInterval(() => {
      if (this._debugger.isAtEnd()) {
        clearInterval(this._playInterval);
        this._playInterval = null;
        this._status('Playback reached end.');
        return;
      }
      this._debugger.next();
      const hit = this._debugger.getBreakpointManager().checkBreakpoints(this._debugger.getCurrentStep());
      if (hit !== null) {
        clearInterval(this._playInterval);
        this._playInterval = null;
        this._status(`Paused at breakpoint (step ${this._debugger.getCurrentStep()}).`);
      }
      this.notify();
    }, stepMs);
    this._status('Playing...');
  },
  runToBreakpoint() {
    if (!this._debugger) return;
    this._batched(() => this._debugger.runToBreakpoint());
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
    try { return this._debugger.addColumnBreakpoint(col); } catch (err) { this._status(`Invalid breakpoint step ${col}: ${err.message}`); return false; }
  },
  removeBreakpoint(col) {
    if (!this._debugger || !this._validBreakpointCol(col)) { this._status(`Invalid breakpoint step ${col}.`); return false; }
    return this._debugger.removeColumnBreakpoint(col);
  },
  toggleBreakpoint(col) {
    if (!this._debugger || !this._validBreakpointCol(col)) { this._status(`Invalid breakpoint step ${col}.`); return false; }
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
      return false;
    }
    return this.addBreakpoint(steps[0]);
  },
  clearAllBreakpoints() { if (this._debugger) this._debugger.clearAllBreakpoints(); },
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

  // ------------------------------------------------------------------
  // Predicate breakpoints (V-10)
  // ------------------------------------------------------------------
  addPredicateBreakpoint(id, predicate) {
    if (!this._debugger) { this._status('Debugger not available.'); return false; }
    try { return this._debugger.addPredicateBreakpoint(id, predicate); } catch (err) { this._status(`Predicate breakpoint error: ${err.message}`); return false; }
  },
  removePredicateBreakpoint(id) {
    if (!this._debugger) { this._status('Debugger not available.'); return false; }
    return this._debugger.removePredicateBreakpoint(id);
  },
  togglePredicateBreakpoint(id) {
    if (!this._debugger) { this._status('Debugger not available.'); return false; }
    const enabled = this._debugger.isPredicateBreakpointEnabled(id);
    return this._debugger.setPredicateBreakpointEnabled(id, !enabled);
  },
  setPredicateBreakpointEnabled(id, enabled) {
    if (!this._debugger) { this._status('Debugger not available.'); return false; }
    return this._debugger.setPredicateBreakpointEnabled(id, Boolean(enabled));
  },
  isPredicateBreakpointEnabled(id) {
    return this._debugger?.isPredicateBreakpointEnabled(id) ?? false;
  },
  getPredicateBreakpointIds() {
    return this._debugger?.getPredicateBreakpointIds() ?? [];
  },
  clearPredicateBreakpoints() {
    if (this._debugger) this._debugger.clearPredicateBreakpoints();
  },
  getDebuggerStep() { return this._debuggerUI?.getCurrentStep() ?? 0; },
  getDebuggerTotal() { return this._debuggerUI?.getTotalSteps() ?? 0; },
  isDebuggerAtStart() { return this._debuggerUI?.isAtStart() ?? true; },
  isDebuggerAtEnd() { return this._debuggerUI?.isAtEnd() ?? true; },
  // Editor column the playhead sits at: the debugger steps through virtual
  // columns, but a subcircuit box (or an empty column) makes those differ from
  // top-level columns, so map the next-to-run step back through instruction.column.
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
  getCurrentVirtualColumn() {
    if (!this._stepTrace) return 0;
    const step = this._stepTrace.step;
    const map = this._columnOfStep;
    if (!map || step >= map.length) return this._currentCircuit ? this._currentCircuit.columns.length : step;
    return map[step];
  },
  seek(col) {
    if (!this._stepTrace) return;
    this._stepTrace.seek(col);
    this.notify();
  },
  getCurrentStep() { return this._stepTrace ? this._stepTrace.step : 0; },
  getTotalSteps() { return this._stepTrace ? this._stepTrace.scheduleLength : 0; },
  getTimelineMax() { return this.getTotalSteps(); },
  isAtStart() { return this._stepTrace ? this._stepTrace.step === 0 : true; },
  isAtEnd() { return this._stepTrace ? this._stepTrace.step >= this._stepTrace.scheduleLength : true; },
};
