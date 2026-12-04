// =============================================================================
// src/ui/shell/breakpointPersistence.js
// -----------------------------------------------------------------------------
// Glue between the app controller and the breakpoint store: restore() applies
// the saved breakpoints of the open circuit; sync() (call on every render)
// writes them back under the circuit's current key when anything changed, and
// reloads them when a whole new document replaced the old one. Keys created by
// edits to one document are replaced rather than accumulated.
// =============================================================================

import { circuitKey, createBreakpointStore } from './_breakpointStore.js';

export function breakpointPersistence(app, storage) {
  const store = createBreakpointStore(storage);
  let keyed = { circuit: null, key: '' };
  let last = '';
  let epoch = app.documentEpoch;
  let editKey = null;
  let busy = false;
  const currentKey = () => {
    if (keyed.circuit !== app.currentCircuit) keyed = { circuit: app.currentCircuit, key: circuitKey(app.serialize()) };
    return keyed.key;
  };
  function restore() {
    if (!app.currentCircuit) return false;
    busy = true;
    try {
      const data = store.load(currentKey());
      if (!data) return false;
      app.importBreakpointState(data);
      last = currentKey() + JSON.stringify(app.exportBreakpointState());
      return true;
    } catch {
      return false;
    } finally {
      busy = false;
    }
  }
  function sync() {
    if (!app.currentCircuit || busy) return false;
    if (app.documentEpoch !== epoch) {
      // The previous document's breakpoints were cleared by the controller; load the new one's.
      epoch = app.documentEpoch;
      editKey = null;
      last = '';
      if (restore()) return false;
      last = currentKey() + JSON.stringify(app.exportBreakpointState());
      return false;
    }
    const data = app.exportBreakpointState();
    const signature = currentKey() + JSON.stringify(data);
    if (signature === last) return false;
    const first = last === '' && data.steps.length + data.conditions.length === 0;
    last = signature;
    if (first) return false;
    const key = currentKey();
    if (editKey !== null && editKey !== key) store.remove(editKey);
    editKey = key;
    store.save(key, data);
    return true;
  }
  return { restore, sync };
}
