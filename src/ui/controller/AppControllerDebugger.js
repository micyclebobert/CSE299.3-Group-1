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
      return false;
    }
    return this.addBreakpoint(steps[0]);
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
  // Number of top-level columns fully executed at the current step (0..columns): the playhead sits in
  // the gap after that many columns. Steps inside a subcircuit box have not completed its column yet,
  // and at the final step every column (even trailing empty ones) counts as done.
  getPlayheadBoundary() {
    const trace = this._stepTrace;
    const map = this._columnOfStep;
    if (!trace || !map || !this._currentCircuit) return 0;
    const step = trace.step;
    if (step <= 0) return 0;
    if (step >= map.length) return this._currentCircuit.columns.length;
    return map[step] === map[step - 1] ? map[step] : map[step - 1] + 1;
  },
  // Step count whose state is "after column": every step belonging to columns 0..column has run.
  stepAfterColumn(column) {
    const map = this._columnOfStep ?? [];
    let steps = 0;
    while (steps < map.length && map[steps] <= column) steps += 1;
    return steps;
  },
  seekAfterColumn(column) {
    if (!this._stepTrace || !Number.isInteger(column) || column < 0) return false;
    this.seek(this.stepAfterColumn(column));
    return true;
  },
  // Ruler hover column (shows the ghost breakpoint dot); null when the pointer is elsewhere.
  setRulerHover(column) { this._rulerHover = Number.isInteger(column) ? column : null; },
  getRulerHover() { return this._rulerHover ?? null; },
  // Debugger/ruler/ribbon overlay state shared by notify() and draw().
  playheadPayload() {
    return { playheadBoundary: this.getPlayheadBoundary(), rulerHover: this.getRulerHover(), ribbon: this.getRibbon() };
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
