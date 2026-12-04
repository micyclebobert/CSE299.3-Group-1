// =============================================================================
// src/editor/rewireGate.js
// -----------------------------------------------------------------------------
// Builds the replacement for a gate that keeps the old gate's wiring: the same
// target, the same extra rows (target2 and controls, in order) and control
// polarity. Returns null when the new gate needs a different number of extra
// rows or a kept row is already in use, so the caller can re-pick rows.
// =============================================================================

import { Gate } from '../circuit/GateColumn.js';

export function rewireGate(old, entry, usedRows) {
  const controlCount = Number.isInteger(entry.controls) ? entry.controls : 0;
  const needsTarget2 = entry.target2 === true || Number.isInteger(entry.target2);
  const extras = [
    ...(Number.isInteger(old.target2) ? [{ row: old.target2, on: true }] : []),
    ...old.controls.map((c) => ({ row: c.row, on: c.on })),
  ];
  if (extras.length !== controlCount + (needsTarget2 ? 1 : 0)) return null;
  if ([old.target, ...extras.map((e) => e.row)].some((r) => usedRows.has(r))) return null;
  const controls = extras.slice(needsTarget2 ? 1 : 0).map((e, i) => ({ row: e.row, on: e.on && !(Array.isArray(entry.controlOn) && entry.controlOn[i] === false) }));
  const thetaRad = entry.parameterized ? (old.thetaRad ?? entry.defaultTheta) : undefined;
  return new Gate({
    name: entry.name,
    target: old.target,
    controls,
    target2: needsTarget2 ? extras[0].row : undefined,
    ...(thetaRad !== undefined ? { thetaRad } : {}),
  });
}
