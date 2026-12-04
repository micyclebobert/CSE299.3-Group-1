// =============================================================================
// src/ui/details/_gateCardView.js
// -----------------------------------------------------------------------------
// Thin DOM renderer for the gate (and subcircuit box) Details card. Layout only:
// all text comes from gateCardModel; all edits go through the injected actions.
// =============================================================================

import { el, add, button, section } from './_detailsDom.js';
import { matrixCells } from './_gateCard.js';
import { ParameterEditor } from './ParameterEditor.js';
import { ControlsEditor } from './ControlsEditor.js';

function matrixView(doc, matrix) {
  if (!matrix) return null;
  if (matrix.kind === 'text') return el(doc, 'div', 'small', matrix.text);
  const grid = el(doc, 'div', 'details-matrix');
  grid.setAttribute('role', 'table');
  const bits = Math.max(1, Math.round(Math.log2(matrix.cells.length)));
  const ket = (i) => `|${i.toString(2).padStart(bits, '0')}⟩`;
  matrix.cells.forEach((row, r) => row.forEach((cell, c) => {
    const span = el(doc, 'span', 'details-cell', cell);
    span.title = `${cell}: amplitude of output ${ket(r)} (row) for input ${ket(c)} (column)`;
    add(grid, span);
  }));
  return grid;
}

function chip(doc, family) {
  const node = el(doc, 'span', `chip chip-${family}`, family);
  node.title = 'Gate family';
  return node;
}

// deps: { doc, actions, info, state: { unit, setUnit }, timers }
export function renderGateCard(root, model, deps) {
  const { doc, actions } = deps;
  const head = el(doc, 'div', 'details-head');
  add(head, el(doc, 'div', 'details-title', model.title), chip(doc, model.family));
  add(root, head, el(doc, 'div', 'small', model.location));

  if (model.kind === 'box') {
    const box = section(doc, 'Subcircuit');
    add(box, el(doc, 'div', '', `${model.name}: ${model.rowCount} rows`), button(doc, 'Edit subcircuit', actions.editSubcircuit, { className: 'details-edit', title: 'Open this subcircuit for editing in its own tab' }));
    add(root, box);
    return;
  }

  const about = section(doc, 'About');
  add(about, el(doc, 'p', 'details-text', model.summary));
  if (model.detail) add(about, el(doc, 'p', 'small', model.detail));
  add(root, about);

  if (model.onZero || model.onOne) {
    const effect = section(doc, 'What it does');
    if (model.onZero) add(effect, el(doc, 'div', 'details-mono', model.onZero));
    if (model.onOne) add(effect, el(doc, 'div', 'details-mono', model.onOne));
    if (model.bloch) add(effect, el(doc, 'div', 'small', model.bloch));
    add(root, effect);
  }

  const matrixSection = section(doc, 'Matrix');
  const holder = el(doc, 'div', 'details-matrix-holder');
  const paint = (theta) => {
    holder.textContent = '';
    const view = matrixView(doc, matrixCells(deps.info, theta));
    if (view) holder.appendChild(view);
  };
  paint(model.parameter ? model.parameter.thetaRad : undefined);
  add(matrixSection, holder);
  add(root, matrixSection);

  if (model.parameter) {
    const editor = ParameterEditor({
      doc, parameter: model.parameter, unit: deps.state.unit, onUnit: deps.state.setUnit, timers: deps.timers,
      apply: actions.setTheta, beginGesture: actions.beginGesture, endGesture: actions.endGesture, onTheta: paint,
    });
    add(root, editor.root);
  }

  add(root, ControlsEditor({ doc, model, actions }));

  if (model.replacements.length > 0) {
    const replace = section(doc, 'Replace with…');
    const select = el(doc, 'select', 'details-select');
    select.setAttribute('aria-label', 'Replace gate with');
    select.title = 'Swap this gate for the chosen one right away; undo with Ctrl+Z';
    const first = el(doc, 'option', '', 'Choose a gate…');
    first.value = '';
    select.appendChild(first);
    for (const r of model.replacements) { const o = el(doc, 'option', '', r.label); o.value = r.name; select.appendChild(o); }
    select.addEventListener('change', () => { if (select.value) actions.replace(select.value); });
    add(replace, select);
    add(root, replace);
  }
}

