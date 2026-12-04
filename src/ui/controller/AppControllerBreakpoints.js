// =============================================================================
// src/ui/controller/AppControllerBreakpoints.js
// -----------------------------------------------------------------------------
// Unified breakpoints mixed into AppController: column breakpoints (owned by
// the debugger; disabled ones are parked here) plus conditional breakpoints
// built from the analysis Condition model. A Condition is adapted into the
// debugger's predicate signature (re, im, step) here; ids are generated, labels
// come from Condition.label. The model survives debugger rebuilds.
// =============================================================================

import { Condition } from '../analysis/Condition.js';

const stepId = (step) => `step:${step}`;

export const AppControllerBreakpoints = {
  _bpModel() {
    if (!this._bpState) this._bpState = { conditionals: [], disabledSteps: new Set(), nextId: 1, overflowSteps: new Set() };
    return this._bpState;
  },
  _conditionPredicate(condition) {
    const n = this.numQubits;
    return (re, im, step) => Condition.evaluate(condition, re, im, n, step);
  },
  _registerConditional(entry) {
    if (!this._debugger) return;
    this._debugger.addPredicateBreakpoint(entry.id, this._conditionPredicate(entry.condition));
    if (!entry.enabled) this._debugger.setPredicateBreakpointEnabled(entry.id, false);
  },
  // Re-registers the model on a rebuilt debugger; entries that no longer fit the circuit are dropped.
  _restoreConditionalBreakpoints() {
    const model = this._bpModel();
    const n = this.numQubits;
    model.conditionals = model.conditionals.filter((e) => Condition.parse(e.condition, n) !== null);
    for (const e of model.conditionals) this._registerConditional(e);
    const max = this.getTimelineMax();
    for (const step of [...model.disabledSteps]) if (step > max) model.disabledSteps.delete(step);
  },
  // Carries step breakpoints over a debugger rebuild without status noise. Steps beyond the new timeline wait
  // in the model and re-arm when a later edit (or undo) makes them valid again.
  _carryBreakpoints(previous) {
    const model = this._bpModel();
    const waiting = new Set([...previous, ...(model.overflowSteps ?? [])]);
    model.overflowSteps = new Set();
    for (const step of waiting) {
      if (!this._validBreakpointCol(step)) { model.overflowSteps.add(step); continue; }
      try { this._debugger.addColumnBreakpoint(step); } catch { model.overflowSteps.add(step); }
    }
  },
  addConditionalBreakpoint(condition, { enabled = true } = {}) {
    if (!this._debugger) { this._status('Debugger not available.'); return null; }
    const clean = Condition.parse(condition, this.numQubits);
    if (!clean) { this._status('Invalid breakpoint condition.'); return null; }
    const model = this._bpModel();
    const entry = { id: `cbp${model.nextId++}`, condition: clean, enabled };
    model.conditionals.push(entry);
    this._registerConditional(entry);
    this.notify();
    return entry.id;
  },
  getConditionalBreakpoints() {
    const n = this.numQubits;
    return this._bpModel().conditionals.map((e) => ({ id: e.id, condition: e.condition, enabled: e.enabled, label: Condition.label(e.condition, n) }));
  },
  _findConditional(id) { return this._bpModel().conditionals.find((e) => e.id === id) ?? null; },
  // Label for whatever the debugger reported as a hit: a step number or a conditional id.
  _hitLabel(hit) {
    if (typeof hit !== 'number') return this._findConditional(hit) ? Condition.label(this._findConditional(hit).condition, this.numQubits) : String(hit);
    return this._columnLabel(hit);
  },
  _columnLabel(step) {
    const column = this._columnOfStep?.[step];
    return Number.isInteger(column) ? `before column ${column + 1}` : 'end of circuit';
  },
  // Unified list: column breakpoints (enabled and parked) then conditional ones.
  getBreakpointList() {
    const model = this._bpModel();
    const steps = [...new Set([...this.getBreakpoints(), ...model.disabledSteps])].sort((a, b) => a - b);
    const columns = steps.map((step) => ({ id: stepId(step), kind: 'column', step, label: `Column breakpoint: ${this._columnLabel(step)} (step ${step})`, enabled: !model.disabledSteps.has(step) }));
    return [...columns, ...this.getConditionalBreakpoints().map((e) => ({ id: e.id, kind: 'conditional', label: e.label, enabled: e.enabled }))];
  },
  setBreakpointEnabled(id, enabled) {
    const model = this._bpModel();
    const entry = this._findConditional(id);
    if (entry) {
      entry.enabled = Boolean(enabled);
      this._debugger?.setPredicateBreakpointEnabled(id, entry.enabled);
    } else if (id.startsWith('step:')) {
      const step = Number(id.slice(5));
      if (enabled) { model.disabledSteps.delete(step); this.addBreakpoint(step); } else { this._debugger?.removeColumnBreakpoint(step); model.disabledSteps.add(step); }
    } else return false;
    this.notify();
    return true;
  },
  setAllBreakpointsEnabled(enabled) {
    for (const bp of this.getBreakpointList()) if (bp.enabled !== Boolean(enabled)) this.setBreakpointEnabled(bp.id, enabled);
  },
  removeBreakpointById(id) {
    const model = this._bpModel();
    if (this._findConditional(id)) {
      model.conditionals = model.conditionals.filter((e) => e.id !== id);
      this._debugger?.removePredicateBreakpoint(id);
    } else if (id.startsWith('step:')) {
      const step = Number(id.slice(5));
      model.disabledSteps.delete(step);
      this._debugger?.removeColumnBreakpoint(step);
    } else return false;
    this.notify();
    return true;
  },
  clearAllBreakpoints() {
    const model = this._bpModel();
    model.conditionals = [];
    model.disabledSteps.clear();
    model.overflowSteps = new Set();
    this._debugger?.clearAllBreakpoints();
  },
  // Click-to-seek: a column breakpoint seeks to its step; a conditional one to the first step where it holds.
  seekToBreakpoint(id) {
    if (!this._stepTrace) return false;
    if (id.startsWith('step:')) { this.seekDebugger(Number(id.slice(5))); return true; }
    const entry = this._findConditional(id);
    if (!entry) return false;
    const previous = this._stepTrace.step;
    const predicate = this._conditionPredicate(entry.condition);
    const found = this._stepTrace.findStepWhere((re, im, step) => predicate(re, im, step));
    if (found < 0) this._status(`Condition never holds: ${Condition.label(entry.condition, this.numQubits)}`);
    this.seekDebugger(found >= 0 ? found : previous);
    return found >= 0;
  },
  exportBreakpointState() {
    const model = this._bpModel();
    return {
      steps: this.getBreakpointList().filter((b) => b.kind === 'column').map((b) => ({ step: b.step, enabled: b.enabled })),
      conditions: model.conditionals.map((e) => ({ condition: Condition.serialize(e.condition), enabled: e.enabled })),
    };
  },
  importBreakpointState(data) {
    if (!data || !this._debugger) return;
    this.clearAllBreakpoints();
    for (const s of data.steps ?? []) {
      if (!this._validBreakpointCol(s.step)) continue;
      if (s.enabled === false) this._bpModel().disabledSteps.add(s.step); else this.addBreakpoint(s.step);
    }
    for (const c of data.conditions ?? []) this.addConditionalBreakpoint(c.condition, { enabled: c.enabled !== false });
    this.notify();
  },
};
