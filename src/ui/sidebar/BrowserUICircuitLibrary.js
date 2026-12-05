// =============================================================================
// src/ui/sidebar/BrowserUICircuitLibrary.js
// -----------------------------------------------------------------------------
// The Library. Two kinds of saved things: Circuits (documents: Save / Save As,
// open, rename, delete) and Subcircuits (named circuits published to the
// palette: Save as Subcircuit, insert, edit, delete, import/export JSON).
// Tracks which one the editor holds and prompts to save/discard unsaved work
// before New Circuit or opening another. DOM-only; imported by browserApp.js.
// =============================================================================

import { Serializer } from '../../circuit/Serializer.js';
import {
  libraryEntry, parseLibrary, filterValidItems, mergeImported, withItem, withoutItem,
  hasGates, normalizeName, USER_ENTRY_PREFIX,
  referencesTo, removeReferences, blockedWhileEditing, refreshFromLibraryWithReport,
} from '../../editor/subcircuitLibrary.js';
import { planSave, savedMessage, refreshNote } from './_libraryCascade.js';
import { findGate } from '../../editor/gateCatalog.js';
import { STORAGE_KEYS } from '../shell/_storageKeys.js';
import { circuitStore } from '../shell/circuitStore.js';
import { nameDialog } from './nameDialog.js';
import { downloadSubcircuits, pickSubcircuitFile } from './_subcircuitFiles.js';
import { bindPaletteActions } from './_paletteActions.js';

const LS_KEY = STORAGE_KEYS.subcircuits;

// onOpened(kind, parent) fires after the open document changes: kind 'child' for a subcircuit edit
// (parent = the document left behind: { name, docName, label, json, savedJson }) or 'replace' for any other whole-document swap.
// onRelabel() fires whenever the document name or dirty marker may have changed (e.g. after Save).
const qubitsOf = (json) => { try { return JSON.parse(json).numQubits ?? 0; } catch { return 0; } };

export function BrowserUICircuitLibrary(app, { refresh = () => {}, clearSelection = () => {}, onOpened = () => {}, onRelabel = () => {} } = {}) {
  const state = { items: readItems(), name: null, label: null, docName: null, saved: null, epoch: 0, parents: () => [], choose: null };
  const dialog = nameDialog();
  const circuits = circuitStore(typeof localStorage === 'undefined' ? null : localStorage);
  const listeners = [];
  const notifyLibrary = () => { for (const cb of listeners) cb(); };

  function readItems() {
    try { return filterValidItems(parseLibrary(localStorage.getItem(LS_KEY))); } catch { return []; }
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
    notifyLibrary();
  }

  // The open document stays attached to its library name only while the editor still
  // holds it: no whole-circuit replacement (import, hash, AI apply) and not undone past it.
  function attach(name, saved) {
    state.name = name;
    state.label = null;
    state.docName = null;
    state.saved = saved;
    state.epoch = app.documentEpoch ?? 0;
  }

  function detachIfStale() {
    if (state.name === null && state.docName === null) return;
    const replaced = (app.documentEpoch ?? 0) !== state.epoch;
    const undoneAway = typeof app.historyReaches === 'function' && state.saved && !app.historyReaches(state.saved);
    if (replaced || undoneAway) { state.name = null; state.docName = null; state.label = null; state.saved = null; }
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

  async function saveAs(rawName) {
    const name = normalizeName(rawName);
    if (!name) { app.setStatus('Save failed: a name is required.'); return false; }
    if (!hasGates(app.currentCircuit)) { app.setStatus('Nothing to save: the circuit has no gates.'); return false; }
    if (findGate(name)) { app.setStatus(`Save failed: "${name}" is a built-in gate or subcircuit name.`); return false; }
    const circuit = app.currentCircuit;
    if (circuit.subcircuits[name]) { app.setStatus(`Save failed: this circuit contains "${name}", so it cannot also be "${name}".`); return false; }
    const previous = state.items;
    const plan = await planSave({ name, circuit, items: previous, parents: state.parents(), choose: state.choose, confirm: (m) => window.confirm(m), setStatus: (m) => app.setStatus(m) });
    if (plan === null) return false;
    state.items = withItem(plan.items, name, app.serialize());
    if (!persist()) { state.items = previous; return false; }
    for (const p of plan.parents) state.parents()[p.index].json = p.json;
    attach(name, app.currentCircuit);
    publish();
    updateLabel();
    app.setStatus(savedMessage(name, plan.change, plan.report));
    return true;
  }

  // Group into Subcircuit: why `name` cannot become a new Library subcircuit ('' when it can).
  function groupNameProblem(rawName) {
    const name = normalizeName(rawName);
    if (!name) return 'a name is required.';
    if (findGate(name)) return `"${name}" is a built-in gate or subcircuit name.`;
    if (state.items.some((it) => it.name === name) || state.name === name) return `a subcircuit named "${name}" is already in the Library.`;
    return '';
  }

  // Publishes the definition a Group just embedded in the open circuit, so it is listed and placeable.
  function publishGroup(rawName) {
    const name = normalizeName(rawName);
    const definition = app.currentCircuit && app.currentCircuit.subcircuits[name];
    if (!definition) return false;
    const previous = state.items;
    state.items = withItem(state.items, name, Serializer.toJson(definition));
    if (!persist()) { state.items = previous; return false; }
    publish();
    updateLabel();
    app.setStatus(`Grouped into subcircuit "${name}" and added it to the Library. Double-click the box to edit it.`);
    return true;
  }

  const askName = (opts) => dialog.ask({ ...opts, exists: opts.exists ?? ((n) => (nameTaken(n) ? 'subcircuit' : '')) });

  async function guardUnsaved(reason) {
    if (!isDirty()) return true;
    const res = await askName({
      title: 'Save current circuit?',
      message: `${reason} The current circuit has unsaved changes. Save it to the Library or discard them.`,
      name: state.name ?? state.docName ?? '',
      allowDiscard: true,
      exists: state.name ? undefined : circuitExists,
    });
    if (res.action === 'cancel') return false;
    if (res.action === 'discard') return true;
    return state.name ? saveAs(res.name) : saveCircuitNamed(res.name);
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
    app.setStatus('New circuit. Saved circuits are in the Library side bar.');
  }

  // File: Save as Subcircuit — publishes the open circuit to the Subcircuits palette.
  async function saveSubcircuit() {
    detachIfStale();
    if (state.name && !nameTaken(state.name)) { await saveAs(state.name); return; }
    const res = await askName({ title: 'Save as subcircuit', message: 'Saved subcircuits appear in the Subcircuits palette.', name: state.name ?? '' });
    if (res.action === 'save') await saveAs(res.name);
  }

  const circuitExists = (n) => (n !== state.docName && circuits.has(n) ? 'saved circuit' : '');

  function saveCircuitNamed(rawName) {
    const name = normalizeName(rawName);
    if (!name) { app.setStatus('Save failed: a name is required.'); return false; }
    if (!hasGates(app.currentCircuit)) { app.setStatus('Nothing to save: the circuit has no gates.'); return false; }
    if (!circuits.save(name, app.serialize(), app.currentCircuit.numQubits)) { app.setStatus('Saving the circuit failed: browser storage is unavailable.'); return false; }
    attach(null, app.currentCircuit);
    state.docName = name;
    state.label = name;
    updateLabel();
    notifyLibrary();
    app.setStatus(`Saved circuit "${name}" to the Library.`);
    return true;
  }

  // File: Save Circuit — updates the saved document, or asks for a name the first time.
  async function save() {
    detachIfStale();
    if (state.name) { await saveAs(state.name); return; } // editing a subcircuit: Save updates it
    if (state.docName) { saveCircuitNamed(state.docName); return; }
    await saveCircuitAs();
  }

  // File: Save As… — always asks for a name.
  async function saveCircuitAs() {
    detachIfStale();
    const res = await dialog.ask({ title: 'Save circuit', message: 'Saved circuits are listed under Circuits in the Library.', name: state.docName ?? state.name ?? '', exists: circuitExists });
    if (res.action === 'save') saveCircuitNamed(res.name);
  }

  async function openCircuit(name) {
    const item = circuits.get(name);
    if (!item) { app.setStatus(`No saved circuit named "${name}".`); return false; }
    if (state.docName === name && !isDirty()) { app.setStatus(`Already editing "${name}".`); return true; }
    if (!(await guardUnsaved(`Opening "${name}".`))) return false;
    const result = app.deserialize(item.circuit);
    if (!result.ok) { app.setStatus(`Could not open "${name}": ${result.error}`); return false; }
    attach(null, app.currentCircuit);
    state.docName = name;
    state.label = name;
    clearSelection();
    publish();
    refresh();
    updateLabel();
    onOpened('replace', null);
    app.setStatus(`Opened circuit "${name}".`);
    return true;
  }

  async function renameCircuit(name) {
    if (!circuits.has(name)) return false;
    const res = await dialog.ask({ title: 'Rename circuit', message: `New name for "${name}".`, name, exists: (n) => (n !== name && circuits.has(n) ? 'saved circuit' : '') });
    const next = normalizeName(res.name ?? '');
    if (res.action !== 'save' || !next || next === name) return false;
    if (circuits.has(next)) circuits.remove(next);
    circuits.rename(name, next);
    if (state.docName === name) { state.docName = next; state.label = next; updateLabel(); }
    notifyLibrary();
    app.setStatus(`Renamed circuit "${name}" to "${next}".`);
    return true;
  }

  function deleteCircuit(name) {
    if (!circuits.has(name)) return false;
    if (!window.confirm(`Delete saved circuit "${name}"? This cannot be undone.`)) return false;
    circuits.remove(name);
    if (state.docName === name) { state.docName = null; state.label = null; state.saved = null; updateLabel(); }
    notifyLibrary();
    app.setStatus(`Deleted saved circuit "${name}".`);
    return true;
  }

  async function open(name, { child = true } = {}) {
    const item = state.items.find((it) => it.name === name);
    const embedded = app.currentCircuit && app.currentCircuit.subcircuits[name];
    if (!item && !embedded) return;
    if (state.name === name && !isDirty()) { app.setStatus(`Already editing "${name}".`); return; }
    // Capture before the unsaved-work guard, which may replace the circuit.
    const source = item ? Serializer.fromJson(item.circuit) : embedded;
    if (!(await guardUnsaved(`Opening "${name}".`))) return;
    // The parent keeps what it needs to come back as it was: saved name, title and saved baseline.
    const parent = { name: state.name, docName: state.docName, label: state.docName ?? state.label, json: app.serialize(), savedJson: state.saved ? Serializer.toJson(state.saved) : null };
    const refreshed = refreshFromLibraryWithReport(source, state.items);
    const result = app.deserialize(Serializer.toJson(refreshed.circuit));
    if (!result.ok) return;
    attach(name, app.currentCircuit);
    clearSelection();
    publish();
    refresh();
    updateLabel();
    onOpened(child ? 'child' : 'replace', child ? parent : null);
    const fixed = refreshNote(refreshed);
    app.setStatus((item
      ? `Editing subcircuit "${name}". Save (Ctrl+S) to update it.`
      : `Editing the embedded copy of "${name}". Save (Ctrl+S) to add it to the library.`) + fixed);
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
    const original = Serializer.fromJson(parent.json);
    const refreshed = refreshFromLibraryWithReport(original, state.items);
    const circuit = refreshed.circuit;
    const result = app.deserialize(Serializer.toJson(circuit));
    if (!result.ok) return false;
    const item = parent.name === null ? null : state.items.find((it) => it.name === parent.name);
    // The baseline is the stored item with the same library refresh applied, so a child edit alone is not "dirty".
    const baseJson = item ? item.circuit : parent.savedJson;
    attach(item ? parent.name : null, baseJson ? refreshFromLibraryWithReport(Serializer.fromJson(baseJson), state.items).circuit : null);
    if (!item) { state.docName = parent.docName ?? null; state.label = parent.label ?? null; }
    clearSelection();
    publish();
    refresh();
    updateLabel();
    const fixed = refreshNote(refreshed);
    if (fixed) app.setStatus(fixed.trim());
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
    downloadSubcircuits(state.items);
  }

  async function importLibrary(file) {
    try {
      const incoming = parseLibrary(await file.text());
      const merged = mergeImported(state.items, incoming);
      state.items = merged.items;
      persist();
      publish();
      updateLabel();
      const extra = (merged.skipped ? `, skipped ${merged.skipped} invalid` : '') + (merged.replaced ? `, replaced ${merged.replaced} existing` : '');
      app.setStatus(`Imported ${merged.imported} subcircuit(s)${extra}.`);
    } catch (err) {
      app.setStatus('Subcircuit import failed: ' + err.message);
    }
  }

  bindPaletteActions(document.getElementById('gate-palette'), app, { open, openBuiltin, remove });

  // Toolbar buttons are bound to commands by commandButtons.js (circuit.new, circuit.save).
  const insert = (name) => {
    const entry = app.findEntry(USER_ENTRY_PREFIX + name);
    if (!entry) { app.setStatus(`Subcircuit "${name}" is not available.`); return false; }
    app.setSelectedEntry(entry);
    app.setStatus(`Armed subcircuit "${name}". Click the canvas to place it.`);
    return true;
  };
  const importFile = () => { pickSubcircuitFile(importLibrary); };
  if (typeof app.onEditSubcircuit === 'function') app.onEditSubcircuit((name) => { open(name); });
  publish();
  updateLabel();
  return {
    updateLabel, isDirty, newCircuit, save, saveCircuitAs, saveSubcircuit, open, openBuiltin, openExample, restore, documentInfo, guardUnsaved, remove,
    openCircuit, renameCircuit, deleteCircuit, insert, exportLibrary, importFile,
    // Group-into-subcircuit and other callers reuse the in-app dialog; resolves a name or null.
    groupNameProblem, publishGroup,
    // browserApp wiring: the live parent stack, and the resolver that asks the user about conflicts.
    setParentsProvider: (fn) => { state.parents = typeof fn === 'function' ? fn : () => []; },
    setConflictChooser: (fn) => { state.choose = typeof fn === 'function' ? fn : null; },
    async promptName(title, message, name = '') {
      const res = await dialog.ask({ title, message, name });
      return res.action === 'save' ? res.name : null;
    },
    onChange: (cb) => { listeners.push(cb); },
    listItems: () => state.items.map((it) => it.name),
    listSubcircuits: () => state.items.map((it) => ({ name: it.name, qubits: qubitsOf(it.circuit) })),
    listCircuits: () => circuits.list().map(({ name, qubits, savedAt }) => ({ name, qubits, savedAt })),
    currentName: () => { detachIfStale(); return state.docName ?? state.name; },
  };
}
