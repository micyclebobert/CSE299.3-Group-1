// =============================================================================
// src/ui/panel/ConditionBuilder.js
// -----------------------------------------------------------------------------
// Small form that builds an analysis Condition (basis probability, P(row = 1),
// entanglement, step). Shared by "Find step where…" and conditional
// breakpoints. DOM access goes through the injected doc; parsing is the pure
// parseConditionFields(). Nothing is evaluated here.
// =============================================================================

import { Condition } from '../analysis/Condition.js';
import { MAX_LINEAR_ENTROPY } from '../details/purityWords.js';

const KIND_LABELS = {
  basisProb: 'Probability of a basis state',
  qubitP1: 'Probability a row reads 1',
  entanglement: 'Row entanglement S_L (0 to 0.5)',
  step: 'Step number',
};

// fields: { kind, basis (binary text), row, op, value } -> { condition } | { error }.
export function parseConditionFields(fields, numQubits) {
  const n = Math.max(1, numQubits);
  if (fields.kind === 'step') {
    const step = String(fields.value).trim() === '' ? NaN : Number(fields.value);
    return Number.isInteger(step) && step >= 0 ? { condition: Condition.step(step) } : { error: 'Step must be a whole number, 0 or more.' };
  }
  const value = Number(fields.value);
  const max = fields.kind === 'entanglement' ? MAX_LINEAR_ENTROPY : 1;
  if (fields.value === '' || !Number.isFinite(value) || value < 0 || value > max) return { error: `Value must be a number between 0 and ${max}${max < 1 ? ' (linear entropy S_L: 0 = not entangled, 0.5 = maximally entangled)' : ''}.` };
  const op = fields.op === '<' ? '<' : '>';
  if (fields.kind === 'basisProb') {
    const text = String(fields.basis).trim().replace(/[|⟩>]/g, '');
    if (!/^[01]+$/.test(text) || text.length !== n) return { error: `Basis state needs exactly ${n} binary digit${n === 1 ? '' : 's'}, e.g. ${'1'.repeat(n)}.` };
    return { condition: Condition.basisProb(parseInt(text, 2), op, value) };
  }
  const row = Number(fields.row);
  if (!Number.isInteger(row) || row < 0 || row >= n) return { error: `Row must be between 0 and ${n - 1}.` };
  return { condition: fields.kind === 'qubitP1' ? Condition.qubitP1(row, op, value) : Condition.entanglement(row, op, value) };
}

export function ConditionBuilder({ doc = document, getNumQubits = () => 1, onSubmit = () => {}, onCancel = () => {}, applyLabel = 'Find', kinds = ['basisProb', 'qubitP1', 'entanglement'] } = {}) {
  const make = (tag, className, text) => {
    const e = doc.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const root = make('div', 'condition-builder');
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', 'Condition builder');
  const kind = make('select', 'condition-kind');
  kind.setAttribute('aria-label', 'Condition type');
  kind.title = 'What to test: a basis-state probability, the chance a row reads 1, row entanglement, or a step number';
  for (const k of kinds) { const o = make('option', '', KIND_LABELS[k]); o.value = k; kind.appendChild(o); }
  kind.value = kinds[0];
  const basis = make('input', 'condition-basis');
  basis.type = 'text';
  basis.setAttribute('aria-label', 'Basis state in binary');
  basis.title = 'Basis state as binary digits, highest row first (q0 is the rightmost digit), one digit per row';
  const row = make('input', 'condition-row');
  row.type = 'number';
  row.setAttribute('aria-label', 'Row');
  row.title = 'Row number; 0 is the top row';
  const op = make('select', 'condition-op');
  op.setAttribute('aria-label', 'Comparison');
  op.title = 'Whether the value must be above or below the threshold';
  for (const [v, t] of [['>', 'is above'], ['<', 'is below']]) { const o = make('option', '', t); o.value = v; op.appendChild(o); }
  op.value = '>';
  const value = make('input', 'condition-value');
  value.type = 'number';
  value.setAttribute('aria-label', 'Value');
  const error = make('div', 'condition-error');
  error.setAttribute('role', 'alert');
  const apply = make('button', 'condition-apply', applyLabel);
  apply.type = 'button';
  apply.title = 'Check the condition and continue';
  const cancel = make('button', 'condition-cancel', 'Cancel');
  cancel.type = 'button';
  cancel.title = 'Close this form without running';
  for (const e of [kind, basis, row, op, value, apply, cancel, error]) root.appendChild(e);

  const show = (el, on) => { el.style.display = on ? '' : 'none'; };
  function sync() {
    const k = kind.value;
    show(basis, k === 'basisProb');
    show(row, k === 'qubitP1' || k === 'entanglement');
    show(op, k !== 'step');
    value.title = k === 'step' ? 'Step number: 0 is the initial state, 1 is after the first column' : k === 'entanglement' ? 'Linear entropy S_L threshold, 0 (not entangled) to 0.5 (maximally entangled)' : 'Probability threshold from 0 to 1';
    value.setAttribute('aria-label', k === 'step' ? 'Step' : k === 'entanglement' ? 'Linear entropy S_L between 0 and 0.5' : 'Value between 0 and 1');
    value.min = '0';
    value.max = k === 'entanglement' ? String(MAX_LINEAR_ENTROPY) : k === 'step' ? '' : '1';
    value.step = k === 'step' ? '1' : '0.05';
  }
  function read() {
    const result = parseConditionFields({ kind: kind.value, basis: basis.value, row: row.value, op: op.value, value: value.value }, getNumQubits());
    error.textContent = result.error ?? '';
    return result.condition ?? null;
  }
  function reset(condition = null) {
    const n = getNumQubits();
    kind.value = condition && kinds.includes(condition.kind) ? condition.kind : kinds[0];
    basis.value = condition?.basis !== undefined ? condition.basis.toString(2).padStart(n, '0') : '1'.repeat(n);
    row.value = String(condition?.row ?? 0);
    op.value = condition?.op ?? '>';
    value.value = condition?.value !== undefined ? String(condition.value) : (kind.value === 'step' ? '0' : kind.value === 'entanglement' ? '0.25' : '0.5');
    error.textContent = '';
    sync();
  }
  kind.addEventListener('change', () => {
    sync();
    if (kind.value === 'step' && value.value === '0.5') value.value = '0';
    if (kind.value === 'entanglement' && Number(value.value) > MAX_LINEAR_ENTROPY) value.value = '0.25';
  });
  apply.addEventListener('click', () => { const c = read(); if (c) onSubmit(c); });
  cancel.addEventListener('click', () => { onCancel(); });
  reset();
  return { el: root, kind, basis, row, op, value, error, apply, cancel, read, reset };
}
