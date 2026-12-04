// =============================================================================
// src/ui/details/ControlsEditor.js
// -----------------------------------------------------------------------------
// Controls editor for a selected gate: each control / anti-control gets a row
// dropdown, a type toggle and a remove button; plus "Add control" and the
// second-target chooser for SWAP-like gates. Edits call injected actions.
// =============================================================================

import { el, add, button, section, rowSelect } from './_detailsDom.js';

// actions: { move(from,to), polarity(row,on), add(row,on), remove(row), target2(row) }
export function ControlsEditor({ doc, model, actions }) {
  const root = section(doc, 'Controls');
  if (model.target2) {
    const line = el(doc, 'div', 'details-inline');
    add(line, el(doc, 'span', 'small', 'Second target'), rowSelect(doc, model.target2.options, model.target2.row, actions.target2, 'Second target row'));
    add(root, line);
  }
  if (model.controls.length === 0) add(root, el(doc, 'div', 'small details-none', 'No controls. The gate always acts.'));
  for (const c of model.controls) {
    const line = el(doc, 'div', 'details-inline details-control');
    const kind = button(doc, c.on ? 'Control' : 'Anti', () => actions.polarity(c.row, !c.on), {
      className: 'details-toggle', title: c.on ? 'Acts when this row is |1⟩. Click for an anti-control (acts on |0⟩).' : 'Acts when this row is |0⟩. Click for a control (acts on |1⟩).',
    });
    add(line, rowSelect(doc, c.options, c.row, (to) => actions.move(c.row, to), `Control row ${c.row}`), kind);
    if (c.removable) {
      const remove = button(doc, '×', () => actions.remove(c.row), { className: 'details-remove', title: `Remove the ${c.on ? 'control' : 'anti-control'} on row ${c.row}` });
      remove.setAttribute('aria-label', `Remove control on row ${c.row}`);
      add(line, remove);
    }
    add(root, line);
  }
  if (model.addableRows.length > 0) {
    const line = el(doc, 'div', 'details-inline');
    const select = rowSelect(doc, model.addableRows, model.addableRows[0], () => {}, 'Row for new control');
    const pick = () => Number.parseInt(select.value, 10);
    add(line, select, button(doc, 'Add control', () => actions.add(pick(), true), { className: 'details-add' }),
      button(doc, 'Add anti-control', () => actions.add(pick(), false), { className: 'details-add' }));
    add(root, line);
  }
  return root;
}
