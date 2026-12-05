// =============================================================================
// src/ui/sidebar/LibraryView.js
// -----------------------------------------------------------------------------
// The Library side-bar view: "Circuits" (saved documents: open, rename, delete;
// name, qubits, date) and "Subcircuits" (insert, edit, delete; import/export).
// Every button runs a registered command through run(id, { name }); the list
// re-renders whenever the library changes or the search box changes. DOM-only.
// =============================================================================

import { libraryFilter } from './libraryFilter.js';

const dateText = (ms) => (ms > 0 ? new Date(ms).toLocaleDateString() : '');
const plural = (n) => `${n} qubit${n === 1 ? '' : 's'}`;

export function LibraryView(root, library, { doc = document, run }) {
  const el = (tag, cls, text) => {
    const node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const button = (label, commandId, ctx, cls = 'library-action', title = '') => {
    const b = el('button', cls, label);
    if (title) b.title = title;
    b.type = 'button';
    b.dataset.action = commandId;
    b.setAttribute('aria-label', ctx && ctx.name ? `${label} ${ctx.name}` : label);
    b.addEventListener('click', () => { run(commandId, ctx ?? {}); });
    return b;
  };
  const section = (title, actions) => {
    const box = el('section', 'library-section');
    const head = el('div', 'library-heading');
    head.appendChild(el('span', 'library-title', title));
    for (const a of actions) head.appendChild(a);
    box.appendChild(head);
    const list = el('ul', 'library-list');
    box.appendChild(list);
    root.appendChild(box);
    return list;
  };
  const row = (list, item, openId, actions, nameTitle) => {
    const li = el('li', 'library-item');
    li.dataset.name = item.name;
    const main = button(item.name, openId, { name: item.name }, 'library-name', nameTitle);
    main.setAttribute('aria-label', `${actions[0][0]} ${item.name}`);
    li.appendChild(main);
    const meta = el('span', 'library-meta', [plural(item.qubits), dateText(item.savedAt)].filter(Boolean).join(' · '));
    meta.title = item.savedAt > 0 ? 'Number of qubits and the date it was last saved' : 'Number of qubits';
    li.appendChild(meta);
    for (const [label, id, title] of actions) li.appendChild(button(label, id, { name: item.name }, 'library-action', title));
    list.appendChild(li);
  };
  const empty = (list, text) => list.appendChild(el('li', 'small library-empty', text));

  const search = el('input', 'library-search');
  search.type = 'search';
  search.placeholder = 'Search circuits and subcircuits…';
  search.setAttribute('aria-label', 'Search circuits and subcircuits');
  search.title = 'Show only circuits and subcircuits whose name contains this text';
  search.addEventListener('input', () => { render(); });
  root.appendChild(search);

  const circuitsList = section('Circuits', [button('Save', 'circuit.save', {}, 'library-action', 'Save the open circuit (Ctrl+S); the first save asks for a name')]);
  const subList = section('Subcircuits', [button('Import', 'library.importSubcircuits', {}, 'library-action', 'Import subcircuits from a JSON file; a subcircuit with the same name is replaced'), button('Export', 'library.exportSubcircuits', {}, 'library-action', 'Download all subcircuits as simqc-subcircuits.json')]);
  root.appendChild(el('div', 'small library-note', 'Saved circuits and subcircuits stay in this browser (localStorage) and are never sent to a server.'));

  function render() {
    circuitsList.textContent = '';
    subList.textContent = '';
    const query = (search.value ?? '').trim();
    const circuits = library.listCircuits();
    const shownCircuits = libraryFilter(circuits, query);
    for (const c of shownCircuits) row(circuitsList, c, 'library.openCircuit', [['Open', 'library.openCircuit', 'Open this circuit; asks to save or discard unsaved changes first'], ['Rename', 'library.renameCircuit', 'Rename this saved circuit'], ['Delete', 'library.deleteCircuit', 'Delete this saved circuit after confirmation; cannot be undone']], 'Open this circuit; asks to save or discard unsaved changes first');
    if (circuits.length === 0) empty(circuitsList, 'No saved circuits. Press Ctrl+S to save the open one.');
    else if (shownCircuits.length === 0) empty(circuitsList, `No saved circuit matches "${query}".`);
    const subs = library.listSubcircuits();
    const shownSubs = libraryFilter(subs, query);
    for (const s of shownSubs) row(subList, { ...s, savedAt: 0 }, 'library.insertSubcircuit', [['Insert', 'library.insertSubcircuit', 'Arm this subcircuit, then click the canvas to place it'], ['Edit', 'library.editSubcircuit', 'Open this subcircuit for editing; Ctrl+S updates it'], ['Delete', 'library.deleteSubcircuit', 'Delete this subcircuit after confirmation, removing it from any subcircuit that uses it; cannot be undone']], 'Arm this subcircuit, then click the canvas to place it');
    if (subs.length === 0) empty(subList, 'No subcircuits. Use Save as Subcircuit or group a selection.');
    else if (shownSubs.length === 0) empty(subList, `No subcircuit matches "${query}".`);
  }

  library.onChange(render);
  render();
  return { render };
}
