// =============================================================================
// src/ui/analysis/Scope.js
// -----------------------------------------------------------------------------
// What an analysis looks at: rows, an optional column range and the step. Built
// from the canvas Selection. step = number of columns applied (0 = initial
// state). Rows/columns are 0-based indices; describe() shows columns 1-based.
// "step" is the debugger position; stepText is the controller's describeStep(step) text
// ("after column 3 (step 3/5)") so every chip agrees with the debug bar.
// =============================================================================

const span = (list) => (list.length ? { from: Math.min(...list), to: Math.max(...list) } : null);

export const Scope = Object.freeze({
  // Empty selection -> all rows and no column restriction. Column-only selection -> all rows.
  fromSelection(selection, circuit, step = 0, totalSteps = circuit.columns.length, stepText = null) {
    const numQubits = circuit.numQubits;
    const numColumns = circuit.columns.length;
    const picked = selection ? [...selection.rows, ...selection.cells.map((c) => c.row)] : [];
    const rows = picked.length ? [...new Set(picked)].filter((r) => r < numQubits).sort((a, b) => a - b) : Array.from({ length: numQubits }, (_, i) => i);
    const cols = selection ? [...selection.columns, ...selection.cells.map((c) => c.column)].filter((c) => c < numColumns) : [];
    const clamped = Math.max(0, Math.min(Number.isInteger(step) ? step : 0, totalSteps));
    return Object.freeze({ rows: Object.freeze(rows), columnRange: span(cols), step: clamped, stepText, numQubits, numColumns });
  },

  // "rows q0–q1, columns 2–4, after step 3" / "whole circuit, after step 3"
  describe(scope) {
    const rows = scope.rows;
    const contiguous = rows.every((r, i) => i === 0 || r === rows[i - 1] + 1);
    let rowText = 'no rows';
    if (!scope.columnRange && rows.length === scope.numQubits) rowText = 'whole circuit';
    else if (rows.length === 1) rowText = `row q${rows[0]}`;
    else if (rows.length > 1) rowText = contiguous ? `rows q${rows[0]}–q${rows[rows.length - 1]}` : `rows ${rows.map((r) => `q${r}`).join(', ')}`;
    const parts = [rowText];
    if (scope.columnRange) {
      const { from, to } = scope.columnRange;
      parts.push(from === to ? `column ${from + 1}` : `columns ${from + 1}–${to + 1}`);
    }
    parts.push(scope.stepText ?? (scope.step === 0 ? 'at the initial state' : `after step ${scope.step}`));
    return parts.join(', ');
  },
});
