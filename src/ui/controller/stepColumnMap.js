// =============================================================================
// src/ui/controller/stepColumnMap.js
// -----------------------------------------------------------------------------
// The ONE mapping between debugger steps and top-level editor columns, used by
// every user-facing "where am I" label (playhead, ruler, debug bar, status bar,
// breakpoints, Output messages, Find step, Insights scope, Details).
//
// A step is the number of schedule entries (virtual columns) already run
// (0..total). A subcircuit box spans several steps; an empty column spans none.
// `map` is { columnOfStep, columns }: columnOfStep[s] is the top-level column
// that step s executes next; columns is the top-level column count. Pure.
// =============================================================================

export function makeStepColumnMap(columnOfStep, columns) {
  return Object.freeze({ columnOfStep: Object.freeze([...(columnOfStep ?? [])]), columns: columns ?? 0 });
}

// -> { column, insideColumn? }. `column` = top-level columns fully applied (0..columns).
// insideColumn (0-based editor column, 1-based innerStep, innerSteps) only when
// the step sits strictly inside a multi-step column (a subcircuit box).
export function stepToBoundary(map, step) {
  const cols = map.columnOfStep;
  if (!Number.isInteger(step) || step <= 0) return { column: 0 };
  if (step >= cols.length) return { column: map.columns };
  const next = cols[step];
  const prev = cols[step - 1];
  // At a column edge the step maps to the smallest consistent count, so columnToStep and
  // stepToBoundary round-trip; an empty column shares its step with the column before it.
  if (next !== prev) return { column: prev + 1 };
  const first = cols.indexOf(next);
  const innerSteps = cols.lastIndexOf(next) - first + 1;
  return { column: next, insideColumn: { column: next, innerStep: step - first, innerSteps } };
}

// Like stepToBoundary, but honours the column the user clicked: an empty column shares its step
// with earlier columns, so when `preferred` (columns applied) maps to exactly `step` it wins.
export function resolveBoundary(map, step, preferred) {
  const base = stepToBoundary(map, step);
  if (base.insideColumn || !Number.isInteger(preferred) || preferred < 0 || preferred > map.columns) return base;
  return columnToStep(map, preferred) === step ? { column: preferred } : base;
}

// Steps run once `count` top-level columns are fully applied (clamped to 0..columns).
export function columnToStep(map, count) {
  const cols = map.columnOfStep;
  if (!Number.isInteger(count) || count <= 0) return 0;
  if (count >= map.columns) return cols.length;
  let steps = 0;
  while (steps < cols.length && cols[steps] < count) steps += 1;
  return steps;
}

// Ruler highlight: the last fully applied column, or -1 for none (same rule as the playhead).
export function appliedColumn(map, step, preferred) {
  return resolveBoundary(map, step, preferred).column - 1;
}

// Plain-text label. { short: true } drops the "(step k/N)" tail (canvas playhead band).
export function stepLabel(map, step, { short = false, preferred } = {}) {
  const total = map.columnOfStep.length;
  const s = Number.isInteger(step) ? Math.max(0, Math.min(step, total)) : 0;
  const { column, insideColumn } = resolveBoundary(map, s, preferred);
  if (short) {
    if (insideColumn) return `in col ${insideColumn.column + 1} (${insideColumn.innerStep}/${insideColumn.innerSteps})`;
    return column === 0 ? 'start' : `after col ${column}`;
  }
  const where = insideColumn ? `inside column ${insideColumn.column + 1}` : column === 0 ? 'start' : `after column ${column}`;
  return `${where} (step ${s}/${total})`;
}

export const stepColumnMap = Object.freeze({
  makeStepColumnMap,
  stepToBoundary,
  resolveBoundary,
  columnToStep,
  appliedColumn,
  stepLabel,
});
