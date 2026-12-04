// =============================================================================
// src/sim/StepTrace.js
// -----------------------------------------------------------------------------
// Tiered step trace over a flattened ExecutionColumn[] schedule.
//
//   Dense Mode (n <= 12):    clones working buffers into snapshots at every
//                            column boundary; O(1) scrubbing via seek().
//   Ephemeral Replay (n > 12): single mutable buffer pair; seek() fast-forwards
//                            from step 0 with zero heap allocations.
//
// API: reset(), next(), seek(targetCol), findStepWhere(predicate), verify(),
//      read-only currentState().
//
// Layering: imports core/ and circuit/ only. No DOM, no gates/ folder import
// (gates are resolved via the registry injected from circuit/).
// =============================================================================

import { applyColumn } from './_stepTraceApply.js';
import { toleranceFor, compareStates } from './_stepTraceCompare.js';
import { evaluate as evaluateLimits } from './_limits.js';

export class StepTrace {
  #schedule;
  #numQubits;
  #size;
  #mode;
  #re;
  #im;
  #step;
  #snapshots;
  #checkNorm;

  constructor(schedule, numQubits, options = {}) {
    if (!Array.isArray(schedule)) {
      throw new TypeError(
        `StepTrace expects an array of execution columns, got: ${typeof schedule}`,
      );
    }
    if (!Number.isInteger(numQubits) || numQubits < 1) {
      throw new TypeError(
        `StepTrace expects a positive integer numQubits, got: ${String(numQubits)}`,
      );
    }

    this.#checkNorm = options?.checkNorm === true;
    this.#schedule = schedule;
    this.#numQubits = numQubits;
    this.#size = 1 << numQubits;
    const policy = evaluateLimits(numQubits);
    this.#mode = policy.mode;
    this.#re = new Float64Array(this.#size);
    this.#im = new Float64Array(this.#size);
    this.#step = 0;

    if (this.#mode === 'dense') {
      this.#snapshots = new Array(schedule.length + 1);
    } else {
      this.#snapshots = null;
    }

    this.reset();
  }

  get mode() { return this.#mode; }
  get step() { return this.#step; }
  get numQubits() { return this.#numQubits; }
  get size() { return this.#size; }
  get scheduleLength() { return this.#schedule.length; }

  /**
   * Check if Dense Mode snapshots are available.
   * @returns {boolean}
   */
  hasSnapshots() {
    return this.#mode === 'dense' && this.#snapshots !== null;
  }

  /**
   * Number of snapshots computed so far (0 outside Dense Mode). Grows as the trace is visited.
   * @returns {number}
   */
  get filledSnapshots() {
    if (!this.hasSnapshots()) return 0;
    let count = 0;
    for (const snap of this.#snapshots) if (snap) count += 1;
    return count;
  }

  /**
   * Get a snapshot at a specific step (Dense Mode only).
   * Returns a copy of the snapshot data to avoid exposing internal buffers.
   * @param {number} step - Virtual column step
   * @returns {{ re: Float64Array, im: Float64Array } | null}
   */
  getSnapshot(step) {
    if (!this.hasSnapshots()) {
      return null;
    }
    if (!Number.isInteger(step) || step < 0 || step > this.#schedule.length) {
      return null;
    }
    const snap = this.#snapshots[step];
    if (!snap) {
      return null;
    }
    return {
      re: new Float64Array(snap.re),
      im: new Float64Array(snap.im),
    };
  }

  /**
   * Get all step indices where the state differs from the previous step.
   * Only available in Dense Mode.
   * @returns {number[]}
   */
  getChangedSteps() {
    if (!this.hasSnapshots()) {
      return [];
    }

    const changed = [];
    const snapshots = this.#snapshots;
    const size = this.#size;

    for (let s = 1; s < snapshots.length; s++) {
      const prev = snapshots[s - 1];
      const curr = snapshots[s];
      if (!prev || !curr) continue;

      let hasChange = false;
      for (let i = 0; i < size; i++) {
        if (prev.re[i] !== curr.re[i] || prev.im[i] !== curr.im[i]) {
          hasChange = true;
          break;
        }
      }
      if (hasChange) {
        changed.push(s);
      }
    }

    return changed;
  }

  /**
   * Zero working buffers in place, set |0...0>, reset step = 0.
   * In Dense Mode, cache the initial snapshot. No TypedArray reallocation.
   */
  reset() {
    const size = this.#size;
    const re = this.#re;
    const im = this.#im;
    for (let i = 0; i < size; i++) {
      re[i] = 0.0;
      im[i] = 0.0;
    }
    re[0] = 1.0;
    this.#step = 0;
    if (this.#snapshots !== null) {
      this.#snapshots[0] = {
        re: new Float64Array(re),
        im: new Float64Array(im),
      };
    }
  }

  /**
   * Apply the next ExecutionColumn in place, increment step.
   * In Dense Mode, cache the resulting snapshot.
   */
  next() {
    if (this.#step >= this.#schedule.length) {
      throw new Error(
        `StepTrace.next(): already at final step ${this.#step} (schedule length ${this.#schedule.length})`,
      );
    }
    applyColumn(this.#re, this.#im, this.#numQubits, this.#schedule[this.#step], this.#checkNorm);
    this.#step++;
    if (this.#snapshots !== null) {
      this.#snapshots[this.#step] = {
        re: new Float64Array(this.#re),
        im: new Float64Array(this.#im),
      };
    }
  }

  /**
   * Clamp targetCol to [0, scheduleLength].
   * Dense Mode: copy cached snapshot via Float64Array.set() — O(1).
   * Ephemeral Mode: reset() and loop next() in place — zero heap allocations.
   *
   * @param {number} targetCol
   */
  seek(targetCol) {
    if (!Number.isInteger(targetCol) || targetCol < 0) {
      throw new TypeError(
        `StepTrace.seek expects a non-negative integer targetCol, got: ${String(targetCol)}`,
      );
    }
    const clamped = Math.min(targetCol, this.#schedule.length);

    if (this.#mode === 'dense') {
      const snap = this.#snapshots[clamped];
      if (snap !== undefined) {
        this.#re.set(snap.re);
        this.#im.set(snap.im);
        this.#step = clamped;
      } else {
        // Snapshot not yet cached; replay forward from current step.
        while (this.#step < clamped) {
          this.next();
        }
      }
    } else {
      this.reset();
      while (this.#step < clamped) {
        this.next();
      }
    }
  }

  /**
   * Reset and step column by column, evaluating predicate(buffers, step) in
   * place with zero intermediate allocations. Returns the first step where
   * predicate returns true, or -1 if none.
   *
   * @param {(re: Float64Array, im: Float64Array, step: number) => boolean} predicate
   * @returns {number}
   */
  findStepWhere(predicate) {
    if (typeof predicate !== 'function') {
      throw new TypeError(
        `StepTrace.findStepWhere expects a function predicate, got: ${typeof predicate}`,
      );
    }
    this.reset();
    while (this.#step <= this.#schedule.length) {
      if (predicate(this.#re, this.#im, this.#step)) {
        return this.#step;
      }
      if (this.#step === this.#schedule.length) {
        break;
      }
      this.next();
    }
    return -1;
  }

  /**
   * Compare trace states against a curated analytic expectation.
   *
   * @param {(step: number, numQubits: number) => { re: Float64Array, im: Float64Array } | null} analyticExpectation
   *   Returns expected state at a given step, or null to skip that step.
   * @returns {{ ok: boolean, failures: { step: number, index: number, msg: string }[] }}
   */
  verify(analyticExpectation) {
    if (analyticExpectation !== null && typeof analyticExpectation !== 'function') {
      throw new TypeError(
        `StepTrace.verify expects a function or null, got: ${typeof analyticExpectation}`,
      );
    }
    const tol = toleranceFor(this.#numQubits);
    const failures = [];

    const checkStep = (step) => {
      const expected = analyticExpectation ? analyticExpectation(step, this.#numQubits) : null;
      if (!expected) return;
      let reActual, imActual;
      if (this.#mode === 'dense' && this.#snapshots) {
        const snap = this.#snapshots[step];
        reActual = snap.re;
        imActual = snap.im;
      } else {
        // Ephemeral mode: can only check the current state at current step.
        // Replay to this step if needed.
        this.seek(step);
        reActual = this.#re;
        imActual = this.#im;
      }
      const cmp = compareStates(reActual, imActual, expected.re, expected.im, tol);
      if (!cmp.ok) {
        failures.push({ step, index: cmp.index, msg: cmp.msg });
      }
    };

    if (this.#mode === 'dense') {
      // Exhaust the trace so every column-boundary snapshot is cached before
      // comparing against the analytic expectation at each step.
      const saved = this.#step;
      try {
        while (this.#step < this.#schedule.length) {
          this.next();
        }
        for (let s = 0; s <= this.#schedule.length; s++) {
          checkStep(s);
        }
      } finally {
        this.seek(saved);
      }
    } else {
      checkStep(this.#step);
    }

    return { ok: failures.length === 0, failures };
  }

  /**
   * Read-only accessor to the current state vector. The returned object
   * exposes only read methods; it does not expose the mutable buffers.
   *
   * @returns {{ numQubits(): number, size(): number, getRe(i): number, getIm(i): number, probability(i): number, probabilities(): Float64Array, normSquared(): number }}
   */
  get currentState() {
    const trace = this;
    return {
      numQubits() { return trace.#numQubits; },
      size() { return trace.#size; },
      getRe(i) { return trace.#re[i]; },
      getIm(i) { return trace.#im[i]; },
      probability(i) {
        const r = trace.#re[i];
        const im = trace.#im[i];
        return r * r + im * im;
      },
      probabilities() {
        const out = new Float64Array(trace.#size);
        for (let i = 0; i < trace.#size; i++) {
          const r = trace.#re[i];
          const im = trace.#im[i];
          out[i] = r * r + im * im;
        }
        return out;
      },
      normSquared() {
        let sum = 0.0;
        for (let i = 0; i < trace.#size; i++) {
          const r = trace.#re[i];
          const im = trace.#im[i];
          sum += r * r + im * im;
        }
        return sum;
      },
    };
  }

  /**
   * Primary export matching the base filename (StepTrace.js -> StepTrace).
   * Static facade for one-shot evaluation (mirrors Evaluator convention).
   */
  static evaluate(schedule, numQubits, options = {}) {
    const trace = new StepTrace(schedule, numQubits, options);
    while (trace.step < trace.scheduleLength) {
      trace.next();
    }
    return trace;
  }
}
