// =============================================================================
// src/ui/browser-ui-circuit-library.js
// -----------------------------------------------------------------------------
// Named circuit documents saved as user subcircuits. Tracks which saved
// circuit the editor holds, prompts to save/discard unsaved work before New
// Circuit or opening another saved circuit, publishes saved circuits to the
// Subcircuits palette (double-click to edit, right-click to delete), and
// imports/exports the library as JSON. DOM-only; imported by browserApp.js.
// =============================================================================

import { Serializer } from '../circuit/Serializer.js';
import {
  libraryEntry, parseLibrary, serializeLibrary, withItem, withoutItem,
  hasGates, normalizeName, isUserEntryName, userEntryLabel,
} from '../editor/subcircuitLibrary.js';

const LS_KEY = 'simqc-subcircuits-v1';

export function initCircuitLibrary(app, { refresh = () => {}, clearSelection = () => {} } = {}) {
  const state = { items: readItems(), name: null, saved: null };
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
    const entries = [];
    for (const it of state.items) {
      try { entries.push(libraryEntry(it.name, Serializer.fromJson(it.circuit))); } catch { /* skip unreadable item */ }
    }
    app.setUserEntries(entries);
  }

  function isDirty() {
    const circuit = app.currentCircuit;
    if (!hasGates(circuit)) return false;
    return !state.saved || !circuit.isEqualTo(state.saved);
  }

  function updateLabel() {
    const el = document.getElementById('doc-name');
    if (el) el.textContent = `— ${state.name ?? 'Untitled'}${isDirty() ? ' •' : ''}`;
  }

  function nameTaken(name) {
    return name !== state.name && state.items.some((it) => it.name === name);
  }

  function saveAs(rawName) {
    const name = normalizeName(rawName);
    if (!name) { app.setStatus('Save failed: a name is required.'); return false; }
    if (!hasGates(app.currentCircuit)) { app.setStatus('Nothing to save: the circuit has no gates.'); return false; }
    const previous = state.items;
    state.items = withItem(state.items, name, app.serialize());
    if (!persist()) { state.items = previous; return false; }
    state.name = name;
    state.saved = app.currentCircuit;
    publish();
    updateLabel();
    app.setStatus(`Saved "${name}" to the Subcircuits palette.`);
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

  async function newCircuit() {
    if (!(await guardUnsaved('Starting a new circuit.'))) return;
    const r = app.newCircuit(app.numQubits || 2);
    if (r && r.conflict) return;
    state.name = null;
    state.saved = null;
    refresh();
    updateLabel();
    app.setStatus('New circuit. Saved circuits are in the Subcircuits palette (double-click to edit).');
  }

  async function save() {
    if (state.name && !nameTaken(state.name)) { saveAs(state.name); return; }
    const res = await askName({ title: 'Save circuit as subcircuit', message: 'Saved circuits appear in the Subcircuits palette.', name: state.name ?? '', allowDiscard: false });
    if (res.action === 'save') saveAs(res.name);
  }

  async function open(name) {
    const item = state.items.find((it) => it.name === name);
    if (!item) return;
    if (state.name === name && !isDirty()) { app.setStatus(`Already editing "${name}".`); return; }
    if (!(await guardUnsaved(`Opening "${name}".`))) return;
    const result = app.deserialize(item.circuit);
    if (!result.ok) return;
    state.name = name;
    state.saved = app.currentCircuit;
    clearSelection();
    refresh();
    updateLabel();
    app.setStatus(`Editing subcircuit "${name}". Save (Ctrl+S) to update it.`);
  }

  function remove(name) {
    if (!window.confirm(`Delete subcircuit "${name}"? This cannot be undone.`)) return;
    state.items = withoutItem(state.items, name);
    persist();
    if (state.name === name) { state.name = null; state.saved = null; }
    publish();
    updateLabel();
    app.setStatus(`Deleted subcircuit "${name}".`);
  }

  function exportLibrary() {
    if (state.items.length === 0) { app.setStatus('No saved subcircuits to export.'); return; }
    const blob = new Blob([serializeLibrary(state.items)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'simqc-subcircuits.json';
    a.click();
    URL.revokeObjectURL(a.href);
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
      if (btn && isUserEntryName(btn.dataset.name)) open(userEntryLabel(btn.dataset.name));
    });
    paletteEl.addEventListener('contextmenu', (ev) => {
      const btn = ev.target.closest('button[data-name]');
      if (!btn || !isUserEntryName(btn.dataset.name)) return;
      ev.preventDefault();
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
  if (typeof document.addEventListener === 'function') {
    document.addEventListener('keydown', (ev) => {
      if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && String(ev.key).toLowerCase() === 's') {
        ev.preventDefault();
        save();
      }
    });
  }

  publish();
  updateLabel();
  return { updateLabel, isDirty, newCircuit, save, open, remove };
}
