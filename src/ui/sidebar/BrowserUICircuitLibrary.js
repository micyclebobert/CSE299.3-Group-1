// =============================================================================
// src/ui/sidebar/BrowserUICircuitLibrary.js
// -----------------------------------------------------------------------------
// Named circuit documents saved as user subcircuits. Tracks which saved
// circuit the editor holds, prompts to save/discard unsaved work before New
// Circuit or opening another saved circuit, publishes saved circuits to the
// Subcircuits palette (double-click to edit, right-click to delete), and
// imports/exports the library as JSON. DOM-only; imported by browserApp.js.
// =============================================================================

import { Serializer } from '../../circuit/Serializer.js';
import {
  libraryEntry, parseLibrary, serializeLibrary, withItem, withoutItem,
  hasGates, normalizeName, isUserEntryName, userEntryLabel,
  rowCountChange, referencesTo, removeReferences, blockedWhileEditing, refreshFromLibrary,
} from '../../editor/subcircuitLibrary.js';
import { findGate } from '../../editor/gatePalette.js';

const LS_KEY = 'simqc-subcircuits-v1';

// onOpened(kind, parent) fires after the open document changes: kind 'child' for a subcircuit edit
// (parent = { name, json } of the document left behind) or 'replace' for any other whole-document swap.
// onRelabel() fires whenever the document name or dirty marker may have changed (e.g. after Save).
export function BrowserUICircuitLibrary(app, { refresh = () => {}, clearSelection = () => {}, onOpened = () => {}, onRelabel = () => {} } = {}) {
  const state = { items: readItems(), name: null, label: null, saved: null, epoch: 0 };
  const dialog = document.getElementById('save-dialog');

  function readItems() {
    try { return parseLibrary(localStorage.getItem(LS_KEY)); } catch { return []; }
  }

  function persist() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(state.items));
      return true;
    } catch (err) {
      app.setStatus('Saving subcircuits failed: ' + err.message);
      return false;
    }
  }

  function publish() {
    detachIfStale();
    const entries = [];
    // While editing S, S and anything that contains S are greyed out (no cycles).
    const blocked = new Set(blockedWhileEditing(state.items, state.name));
    for (const it of state.items) {
      try {
        const entry = libraryEntry(it.name, Serializer.fromJson(it.circuit));
        entries.push(blocked.has(it.name) ? Object.freeze({ ...entry, disabled: true }) : entry);
      } catch { /* skip unreadable item */ }
    }
    app.setUserEntries(entries);
  }

  // The open document stays attached to its library name only while the editor still
  // holds it: no whole-circuit replacement (import, hash, AI apply) and not undone past it.
  function attach(name, saved) {
    state.name = name;
    state.label = null;
    state.saved = saved;
    state.epoch = app.documentEpoch ?? 0;
  }

  function detachIfStale() {
    if (state.name === null) return;
    const replaced = (app.documentEpoch ?? 0) !== state.epoch;
    const undoneAway = typeof app.historyReaches === 'function' && state.saved && !app.historyReaches(state.saved);
    if (replaced || undoneAway) { state.name = null; state.saved = null; }
  }

  function isDirty() {
    detachIfStale();
    const circuit = app.currentCircuit;
    if (!hasGates(circuit)) return false;
    return !state.saved || !circuit.isEqualTo(state.saved);
  }

  function updateLabel() {
    detachIfStale();
    const el = document.getElementById('doc-name');
    if (el) el.textContent = `— ${state.name ?? state.label ?? 'Untitled'}${isDirty() ? ' •' : ''}`;
    onRelabel();
  }

  function nameTaken(name) {
    return name !== state.name && state.items.some((it) => it.name === name);
  }

  function saveAs(rawName) {
    const name = normalizeName(rawName);
    if (!name) { app.setStatus('Save failed: a name is required.'); return false; }
    if (!hasGates(app.currentCircuit)) { app.setStatus('Nothing to save: the circuit has no gates.'); return false; }
    if (findGate(name)) { app.setStatus(`Save failed: "${name}" is a built-in gate or subcircuit name.`); return false; }
    const circuit = app.currentCircuit;
    if (circuit.subcircuits[name]) { app.setStatus(`Save failed: this circuit contains "${name}", so it cannot also be "${name}".`); return false; }
    const previous = state.items;
    let next = state.items;
    const change = rowCountChange(next, name, circuit.numQubits);
    if (change.users.length > 0) {
      const list = change.users.join(', ');
      const ok = window.confirm(`"${name}" changes from ${change.from} to ${change.to} rows. It will be removed from these subcircuits: ${list}. You will need to place it again in each of them.\n\nOK = save and remove, Cancel = keep everything as it is.`);
      if (!ok) { app.setStatus('Save cancelled; nothing was written.'); return false; }
      next = removeReferences(next, name);
    }
    state.items = withItem(next, name, app.serialize());
    if (!persist()) { state.items = previous; return false; }
    attach(name, app.currentCircuit);
    publish();
    updateLabel();
    app.setStatus(change.users.length > 0
      ? `Saved "${name}" (${change.to} rows). Removed it from: ${change.users.join(', ')}.`
      : `Saved "${name}" to the Subcircuits palette.`);
    return true;
  }

  function askName({ title, message, name, allowDiscard }) {
    if (!dialog || typeof dialog.showModal !== 'function') {
      if (allowDiscard && !window.confirm(`${message}\n\nOK = save, Cancel = discard.`)) return Promise.resolve({ action: 'discard' });
      const typed = window.prompt(title + ' — name:', name);
      return Promise.resolve(typed === null ? { action: 'cancel' } : { action: 'save', name: typed });
    }
    const nameEl = document.getElementById('save-dialog-name');
    const errorEl = document.getElementById('save-dialog-error');
    document.getElementById('save-dialog-title').textContent = title;
    document.getElementById('save-dialog-message').textContent = message;
    document.getElementById('save-dialog-discard').style.display = allowDiscard ? '' : 'none';
    nameEl.value = name;
    errorEl.textContent = '';
    dialog.returnValue = '';
    dialog.showModal();
    nameEl.focus();
    nameEl.select();
    return new Promise((resolve) => {
      dialog.addEventListener('close', () => {
        const action = dialog.returnValue === 'save' || dialog.returnValue === 'discard' ? dialog.returnValue : 'cancel';
        resolve({ action, name: nameEl.value });
      }, { once: true });
    });
  }

  if (dialog && typeof dialog.querySelector === 'function') {
    dialog.querySelector('form').addEventListener('submit', (ev) => {
      if (!ev.submitter || ev.submitter.value !== 'save') return;
      const name = normalizeName(document.getElementById('save-dialog-name').value);
      const errorEl = document.getElementById('save-dialog-error');
      if (!name) { ev.preventDefault(); errorEl.textContent = 'Enter a name.'; return; }
      if (nameTaken(name) && !window.confirm(`A subcircuit named "${name}" exists. Overwrite it?`)) ev.preventDefault();
    });
  }

  async function guardUnsaved(reason) {
    if (!isDirty()) return true;
    const res = await askName({
      title: 'Save current circuit?',
      message: `${reason} The current circuit has unsaved changes. Save it as a subcircuit or discard them.`,
      name: state.name ?? '',
      allowDiscard: true,
    });
    if (res.action === 'cancel') return false;
    if (res.action === 'discard') return true;
    return saveAs(res.name);
  }

  async function newCircuit(qubits = app.numQubits || 2) {
    if (!(await guardUnsaved('Starting a new circuit.'))) return;
    const r = app.newCircuit(qubits);
    if (r && r.conflict) return;
    attach(null, null);
    publish();
    refresh();
    updateLabel();
    onOpened('replace', null);
    app.setStatus('New circuit. Saved circuits are in the Subcircuits palette (double-click to edit).');
  }

  async function save() {
    detachIfStale();
    if (state.name && !nameTaken(state.name)) { saveAs(state.name); return; }
    const res = await askName({ title: 'Save circuit as subcircuit', message: 'Saved circuits appear in the Subcircuits palette.', name: state.name ?? '', allowDiscard: false });
    if (res.action === 'save') saveAs(res.name);
  }

  async function open(name, { child = true } = {}) {
    const item = state.items.find((it) => it.name === name);
    const embedded = app.currentCircuit && app.currentCircuit.subcircuits[name];
    if (!item && !embedded) return;
    if (state.name === name && !isDirty()) { app.setStatus(`Already editing "${name}".`); return; }
    // Capture before the unsaved-work guard, which may replace the circuit.
    const source = item ? Serializer.fromJson(item.circuit) : embedded;
    if (!(await guardUnsaved(`Opening "${name}".`))) return;
    const parent = { name: state.name, json: app.serialize() };
    const result = app.deserialize(Serializer.toJson(refreshFromLibrary(source, state.items)));
    if (!result.ok) return;
    attach(name, app.currentCircuit);
    clearSelection();
    publish();
    refresh();
    updateLabel();
    onOpened(child ? 'child' : 'replace', child ? parent : null);
    app.setStatus(item
      ? `Editing subcircuit "${name}". Save (Ctrl+S) to update it.`
      : `Editing the embedded copy of "${name}". Save (Ctrl+S) to add it to the library.`);
  }

  // Built-ins are read-only: double-clicking opens an editable, unsaved copy.
  async function openBuiltin(entry) {
    if (!(await guardUnsaved(`Opening a copy of "${entry.label}".`))) return;
    const result = app.deserialize(Serializer.toJson(entry.circuit));
    if (!result.ok) return;
    attach(null, null);
    clearSelection();
    publish();
    refresh();
    updateLabel();
    onOpened('replace', null);
    app.setStatus(`Editing a copy of built-in "${entry.label}". Save (Ctrl+S) under a new name to keep it.`);
  }

  // An example opens as an unsaved, named-by-title document; untouched, it is not "dirty".
  async function openExample(example) {
    if (!(await guardUnsaved(`Opening the "${example.title}" example.`))) return false;
    const result = app.deserialize(Serializer.toJson(example.circuit));
    if (!result.ok) return false;
    attach(null, app.currentCircuit);
    state.label = example.title;
    clearSelection();
    publish();
    refresh();
    updateLabel();
    onOpened('replace', null);
    app.setStatus(`Opened example "${example.title}". Edits stay unsaved until you save (Ctrl+S).`);
    return true;
  }

  // Puts a parent document (captured when a subcircuit edit began) back in the editor.
  function restore(parent) {
    const circuit = refreshFromLibrary(Serializer.fromJson(parent.json), state.items);
    const result = app.deserialize(Serializer.toJson(circuit));
    if (!result.ok) return false;
    const item = parent.name === null ? null : state.items.find((it) => it.name === parent.name);
    // The baseline is the stored item with the same library refresh applied, so a child edit alone is not "dirty".
    attach(item ? parent.name : null, item ? refreshFromLibrary(Serializer.fromJson(item.circuit), state.items) : null);
    clearSelection();
    publish();
    refresh();
    updateLabel();
    return true;
  }

  function documentInfo() {
    detachIfStale();
    return { name: state.name ?? state.label ?? 'Untitled', dirty: isDirty() };
  }

  function remove(name) {
    const users = referencesTo(state.items, name);
    const warning = users.length > 0 ? `\n\nIt will be removed from these subcircuits: ${users.join(', ')}.` : '';
    if (!window.confirm(`Delete subcircuit "${name}"? This cannot be undone.${warning}`)) return;
    state.items = withoutItem(removeReferences(state.items, name), name);
    persist();
    if (state.name === name) { state.name = null; state.saved = null; }
    publish();
    updateLabel();
    app.setStatus(users.length > 0 ? `Deleted subcircuit "${name}" and removed it from: ${users.join(', ')}.` : `Deleted subcircuit "${name}".`);
  }

  function exportLibrary() {
    if (state.items.length === 0) { app.setStatus('No saved subcircuits to export.'); return; }
    const blob = new Blob([serializeLibrary(state.items)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'simqc-subcircuits.json';
    a.click();
    const url = a.href;
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function importLibrary(file) {
    try {
      const incoming = parseLibrary(await file.text());
      for (const it of incoming) state.items = withItem(state.items, it.name, it.circuit);
      persist();
      publish();
      updateLabel();
      app.setStatus(`Imported ${incoming.length} subcircuit(s).`);
    } catch (err) {
      app.setStatus('Subcircuit import failed: ' + err.message);
    }
  }

  const paletteEl = document.getElementById('gate-palette');
  if (paletteEl) {
    paletteEl.addEventListener('dblclick', (ev) => {
      const btn = ev.target.closest('button[data-name]');
      if (!btn) return;
      if (isUserEntryName(btn.dataset.name)) { open(userEntryLabel(btn.dataset.name)); return; }
      const entry = app.findEntry(btn.dataset.name);
      if (entry && entry.builtin) openBuiltin(entry);
    });
    paletteEl.addEventListener('contextmenu', (ev) => {
      const btn = ev.target.closest('button[data-name]');
      if (!btn || !isUserEntryName(btn.dataset.name)) return;
      ev.preventDefault();
      remove(userEntryLabel(btn.dataset.name));
    });
    // Keyboard equivalent of right-click: Delete on a focused user subcircuit button.
    paletteEl.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Delete') return;
      const btn = ev.target.closest && ev.target.closest('button[data-name]');
      if (!btn || !isUserEntryName(btn.dataset.name)) return;
      ev.preventDefault();
      ev.stopPropagation();
      remove(userEntryLabel(btn.dataset.name));
    });
  }

  const bind = (id, handler) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', handler);
  };
  bind('btn-new-circuit', () => { newCircuit(); });
  bind('btn-save-circuit', () => { save(); });
  bind('btn-subcircuits-export', exportLibrary);
  bind('btn-subcircuits-import', () => { const el = document.getElementById('subcircuits-file'); if (el) el.click(); });
  const fileEl = document.getElementById('subcircuits-file');
  if (fileEl) {
    fileEl.addEventListener('change', () => {
      if (fileEl.files && fileEl.files[0]) importLibrary(fileEl.files[0]);
      fileEl.value = '';
    });
  }
  // Ctrl+S is the circuit.save command (see ui/commands/registerAppCommands.js).
  if (typeof app.onEditSubcircuit === 'function') app.onEditSubcircuit((name) => { open(name); });
  publish();
  updateLabel();
  return {
    updateLabel, isDirty, newCircuit, save, open, openBuiltin, openExample, restore, documentInfo, guardUnsaved, remove,
    listItems: () => state.items.map((it) => it.name),
  };
}
