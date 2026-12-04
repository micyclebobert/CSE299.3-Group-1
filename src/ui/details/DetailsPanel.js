// =============================================================================
// src/ui/details/DetailsPanel.js
// -----------------------------------------------------------------------------
// The contextual right-hand "Details" panel. Picks a card from the selection
// (gate / column / row / summary), builds its pure model and hands it to a thin
// renderer. Follows the debugger step and skips redundant re-renders so a slider
// drag is never rebuilt underneath the user. DOM-only; no leaf imports.
// =============================================================================

import { detailsKind } from './detailsKind.js';
import { gateCardModel } from './_gateCard.js';
import { columnCardModel } from './_columnCard.js';
import { rowCardModel } from './_rowCard.js';
import { summaryCardModel } from './_summaryCard.js';
import { basisCardModel } from './_basisCard.js';
import { renderBasisCard } from './_basisCardView.js';
import { renderGateCard } from './_gateCardView.js';
import { renderColumnCard, renderRowCard, renderSummaryCard } from './_infoCardsView.js';
import { blochMotion } from '../panel/blochMotion.js';
import { prefersReducedMotion } from '../panel/_blochAnimator.js';
import { gateParameterBounds, hasFixedControlCount } from '../../editor/gateCatalog.js';

export function DetailsPanel(root, app, { doc = document, timers, getNote = () => '', raf, now, reducedMotion } = {}) {
  const view = { unit: 'rad', setUnit: (u) => { view.unit = u; } };
  let lastKey = null;
  let lastCircuit = null;
  let lastRow = null;
  let cancelAnim = null;

  const gateAt = (column, row) => {
    const columnObj = app.currentCircuit.columns[column];
    const gate = columnObj ? columnObj.gates.find((g) => (g.subcircuit !== undefined ? g.rows.includes(row) : g.target === row)) : null;
    return { columnObj, gate };
  };

  function gateActions(column, row) {
    const done = (r) => { if (!r || !r.conflict) refresh(true); return r; };
    return {
      setTheta: (rad) => done(app.setGateParameter(column, row, rad)),
      beginGesture: () => app.beginGesture(),
      endGesture: () => { app.endGesture(); refresh(true); },
      move: (from, to) => done(app.moveControl(column, row, from, to)),
      polarity: (r, on) => done(app.setControlPolarity(column, row, r, on)),
      add: (r, on) => done(app.addControlAt(column, row, r, on)),
      remove: (r) => done(app.removeControlAt(column, row, r)),
      target2: (r) => done(app.setGateTarget2(column, row, r)),
      replace: (name) => done(app.replaceGateWith(column, row, name)),
      editSubcircuit: () => { const { gate } = gateAt(column, row); if (gate) app.editSubcircuit(gate.subcircuit); },
    };
  }

  function build(kind, prev) {
    const circuit = app.currentCircuit;
    if (kind.kind === 'gate') {
      const { columnObj, gate } = gateAt(kind.column, kind.row);
      if (gate) {
        const info = app.gateInfo ? app.gateInfo[gate.name] ?? null : null;
        const model = gateCardModel(gate, {
          info, bounds: gateParameterBounds(gate.name), columnObj, numQubits: circuit.numQubits, column: kind.column, row: kind.row,
          replacements: app.replacementCandidates(kind.column, kind.row),
          // Same rule as the placement check: fixed-count gates (CNOT, CZ, Toffoli, Cu1, SWAP) cannot gain or lose a control.
          lockedControls: hasFixedControlCount(app.findEntry(gate.name)),
        });
        renderGateCard(root, model, { doc, actions: gateActions(kind.column, kind.row), info, state: view, timers });
        return;
      }
    }
    if (kind.kind === 'column' && kind.column < circuit.columns.length) {
      const beforeStep = kind.column === 0 ? 0 : app.stepAfterColumn(kind.column - 1);
      const afterStep = app.stepAfterColumn(kind.column);
      const model = columnCardModel({
        column: kind.column, columnObj: circuit.columns[kind.column], gateInfo: app.gateInfo,
        before: app.getStateAtStep(beforeStep), after: app.getStateAtStep(afterStep),
        range: `${app.describeStep(beforeStep)} \u2192 ${app.describeStep(afterStep)}`,
      });
      renderColumnCard(root, model, { doc });
      return;
    }
    if (kind.kind === 'row' && kind.row < circuit.numQubits) {
      const trail = app.hasInspector() && typeof app.blochTrail === 'function' ? app.blochTrail(kind.row) : [];
      const step = app.getCurrentStep();
      const reduced = typeof reducedMotion === 'boolean' ? reducedMotion : prefersReducedMotion();
      const same = prev && prev.circuit === circuit && prev.row === kind.row && prev.step !== step;
      const motion = same && !reduced && app.hasInspector() && typeof app.blochTrail === 'function'
        ? blochMotion({ fromStep: prev.step, toStep: step, trailAt: (s) => app.blochTrail(kind.row, s) }) : null;
      lastRow = { circuit, row: kind.row, step };
      cancelAnim = renderRowCard(root, rowCardModel(kind.row, app.hasInspector() ? app.readoutsAt() : null, trail), { doc, motion, raf, now });
      return;
    }
    const basis = app.getHighlightBasis ? app.getHighlightBasis() : null;
    if (kind.kind === 'summary' && basis !== null) {
      const state = app.hasInspector() ? app.getStateAtStep(app.getCurrentStep()) : null;
      renderBasisCard(root, basisCardModel(basis, state, circuit.numQubits), { doc, onClear: () => app.setHighlightBasis(null) });
      return;
    }
    const note = kind.kind === 'summary' ? kind.note : '';
    renderSummaryCard(root, summaryCardModel({
      circuit, note, lesson: kind.kind === 'summary' ? getNote() : '', step: app.getCurrentStep(), total: app.getTotalSteps(), stepLabel: app.describeStep(),
      state: app.hasInspector() ? app.getStateAtStep(app.getCurrentStep()) : null,
    }), { doc });
  }

  function refresh(force = false) {
    if (!app.currentCircuit) return;
    if (app.isGestureActive()) return;
    const kind = detailsKind(app.getSelection(), app.getSelectedCell());
    const key = JSON.stringify([kind, app.getCurrentStep(), app.numQubits, app.hasInspector(), app.getHighlightBasis ? app.getHighlightBasis() : null, getNote()]);
    if (!force && key === lastKey && app.currentCircuit === lastCircuit) return;
    lastKey = key;
    lastCircuit = app.currentCircuit;
    if (cancelAnim) cancelAnim();
    cancelAnim = null;
    const prev = lastRow;
    lastRow = null;
    root.textContent = '';
    build(kind, prev);
  }

  // Moves keyboard focus into the card (first control, else the panel itself).
  function focus() {
    const target = root.querySelector('input, select, button');
    if (target && target.focus) { target.focus(); return true; }
    if (root.focus) root.focus();
    return false;
  }

  app.onChange(() => refresh());
  app.onRender(() => refresh());
  refresh(true);
  return { refresh, focus, root };
}
