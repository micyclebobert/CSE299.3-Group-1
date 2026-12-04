// =============================================================================
// src/ui/sidebar/LibraryView.js
// -----------------------------------------------------------------------------
// The Library side-bar view: "Circuits" (saved documents: open, rename, delete;
// name, qubits, date) and "Subcircuits" (insert, edit, delete; import/export).
// Every button runs a registered command through run(id, { name }); the list
// re-renders whenever the library changes. DOM-only.
// =============================================================================

const dateText = (ms) => (ms > 0 ? new Date(ms).toLocaleDateString() : '');
const plural = (n) => `${n} qubit${n === 1 ? '' : 's'}`;

export function LibraryView(root, library, { doc = document, run }) {
  const el = (tag, cls, text) => {
    const node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const button = (label, commandId, ctx, cls = 'library-action') => {
    const b = el('button', cls, label);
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
  const row = (list, item, openId, actions) => {
    const li = el('li', 'library-item');
    li.dataset.name = item.name;
    const main = button(item.name, openId, { name: item.name }, 'library-name');
    main.setAttribute('aria-label', `${actions[0][0]} ${item.name}`);
    li.appendChild(main);
    li.appendChild(el('span', 'library-meta', [plural(item.qubits), dateText(item.savedAt)].filter(Boolean).join(' · ')));
    for (const [label, id] of actions) li.appendChild(button(label, id, { name: item.name }));
    list.appendChild(li);
  };
  const empty = (list, text) => list.appendChild(el('li', 'small library-empty', text));

  const circuitsList = section('Circuits', [button('Save', 'circuit.save', {})]);
  const subList = section('Subcircuits', [button('Import', 'library.importSubcircuits', {}), button('Export', 'library.exportSubcircuits', {})]);
  root.appendChild(el('div', 'small library-note', 'Saved circuits and subcircuits stay in this browser (localStorage) and are never sent to a server.'));

  function render() {
    circuitsList.textContent = '';
    subList.textContent = '';
    const circuits = library.listCircuits();
    for (const c of circuits) row(circuitsList, c, 'library.openCircuit', [['Open', 'library.openCircuit'], ['Rename', 'library.renameCircuit'], ['Delete', 'library.deleteCircuit']]);
    if (circuits.length === 0) empty(circuitsList, 'No saved circuits. Press Ctrl+S to save the open one.');
    const subs = library.listSubcircuits();
    for (const s of subs) row(subList, { ...s, savedAt: 0 }, 'library.insertSubcircuit', [['Insert', 'library.insertSubcircuit'], ['Edit', 'library.editSubcircuit'], ['Delete', 'library.deleteSubcircuit']]);
    if (subs.length === 0) empty(subList, 'No subcircuits. Use Save as Subcircuit or group a selection.');
  }

  library.onChange(render);
  render();
  return { render };
}
