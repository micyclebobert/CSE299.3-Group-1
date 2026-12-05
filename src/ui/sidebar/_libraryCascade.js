// =============================================================================
// src/ui/sidebar/_libraryCascade.js
// -----------------------------------------------------------------------------
// The steps of "Save subcircuit" that touch other documents: warn about a row
// count change, then resolve the layout effect on every library item and parent
// document that uses the saved subcircuit. Nothing is written here; the library
// writes the returned items/parents in one go. No DOM beyond the injected hooks.
// =============================================================================

import { rowCountChange, removeReferences } from '../../editor/subcircuitLibrary.js';
import { resolveDefinitionChange, summarize } from '../../editor/_definitionChange.js';

// -> { items, parents, report, change } or null when the user (or a missing chooser) cancelled.
export async function planSave({ name, circuit, items, parents, choose, confirm, setStatus }) {
  let next = items;
  const change = rowCountChange(next, name, circuit.numQubits);
  if (change.users.length > 0) {
    const list = change.users.join(', ');
    const ok = confirm(`"${name}" changes from ${change.from} to ${change.to} rows. It will be removed from these subcircuits: ${list}. You will need to place it again in each of them.\n\nOK = save and remove, Cancel = keep everything as it is.`);
    if (!ok) { setStatus('Save cancelled; nothing was written.'); return null; }
    next = removeReferences(next, name);
  }
  const result = await resolveDefinitionChange({ items: next, parents, name, circuit, choose: choose ?? (async () => null) });
  if (result === null) {
    setStatus(choose ? 'Save cancelled; nothing was written.'
      : `Save cancelled: changing "${name}" conflicts with other circuits and no conflict chooser is available. Resolve it by hand.`);
    return null;
  }
  return { ...result, change };
}

export function savedMessage(name, change, report) {
  const note = summarize(report);
  const base = change.users.length > 0
    ? `Saved "${name}" (${change.to} rows). Removed it from: ${change.users.join(', ')}.`
    : `Saved "${name}" to the Subcircuits palette.`;
  return note ? `${base} ${note}` : base;
}

// What a library refresh changed in a document, as a status suffix ('' when nothing; never silent).
export function refreshNote(r) {
  const parts = [];
  if (r.removedBoxes > 0) parts.push(`Removed ${r.removedBoxes} subcircuit box(es) whose row count changed or that no longer fit. Place the subcircuit again where it is needed.`);
  const adjusted = summarize(r.repairs);
  if (adjusted) parts.push(adjusted);
  return parts.length > 0 ? ' ' + parts.join(' ') : '';
}
