// =============================================================================
// src/ui/controller/AppControllerTransport.js
// -----------------------------------------------------------------------------
// Data and actions behind the floating debug bar: run to end, breakpoint-stop
// reporting, changed-step ticks and a single transport snapshot. Mixed into
// AppController.
// =============================================================================

export const AppControllerTransport = {
  runToEnd() {
    if (!this._stepTrace) return;
    this._lastHit = null;
    this.seek(this.getTotalSteps());
  },
  isPlaying() { return Boolean(this._playInterval); },
  hasActiveBreakpoints() {
    if (this.getBreakpoints().length > 0) return true;
    return this.getConditionalBreakpoints().some((bp) => bp.enabled);
  },
  // Steps whose state differs from the previous one. Memoised per trace (the scan is O(steps * 2^n)).
  getChangedSteps() {
    const trace = this._stepTrace;
    if (!trace) return [];
    // Snapshots fill in as the trace is visited, so the memo is keyed on how many exist.
    const filled = trace.filledSnapshots;
    if (this._changedCache?.trace !== trace || this._changedCache.filled !== filled) this._changedCache = { trace, filled, steps: trace.getChangedSteps() };
    return this._changedCache.steps;
  },
  // Reports (once) that playback stopped on a breakpoint at the current step. Returns whether it did.
  _reportPause() {
    const hit = this._lastHit;
    if (!hit || !this._stepTrace || hit.step !== this._stepTrace.step) return false;
    const where = this.describeStep(hit.step);
    const text = typeof hit.hit === 'number' ? `Paused: ${where}` : `Paused: ${this._hitLabel(hit.hit)}, ${where}`;
    this._pauseInfo = { step: hit.step, text };
    this._status(text);
    return true;
  },
  getPauseText() {
    const info = this._pauseInfo;
    return info && this._stepTrace && info.step === this._stepTrace.step ? info.text : null;
  },
  // Everything the debug bar draws, in one object.
  getTransportInfo() {
    return {
      available: Boolean(this._debugger),
      step: this.getCurrentStep(),
      total: this.getTotalSteps(),
      label: this.describeStep(),
      atStart: this.isAtStart(),
      atEnd: this.isAtEnd(),
      playing: this.isPlaying(),
      changed: this.getChangedSteps(),
      breakpoints: this.getBreakpoints(),
      paused: this.getPauseText(),
    };
  },
};
