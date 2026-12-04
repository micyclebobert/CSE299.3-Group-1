// =============================================================================
// src/ui/learn/exampleCard.js
// -----------------------------------------------------------------------------
// One gallery card (title, one-line description, qubit count, tag chips) plus
// the pure text filter shared by the Examples side-bar view and Welcome tab.
// =============================================================================

export function matchesExample(example, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return true;
  return [example.title, example.description, ...example.tags].some((t) => String(t).toLowerCase().includes(q));
}

export function exampleCard(doc, example, onOpen) {
  const card = doc.createElement('button');
  card.className = 'example-card';
  card.dataset.example = example.id;
  card.title = `Open "${example.title}"`;
  const add = (cls, text) => {
    const el = doc.createElement('span');
    el.className = cls;
    el.textContent = text;
    card.appendChild(el);
    return el;
  };
  add('example-title', example.title);
  add('example-desc', example.description);
  const meta = doc.createElement('span');
  meta.className = 'example-meta';
  const qubits = doc.createElement('span');
  qubits.className = 'example-qubits';
  qubits.textContent = `${example.numQubits} qubit${example.numQubits === 1 ? '' : 's'}`;
  meta.appendChild(qubits);
  for (const tag of example.tags) {
    const chip = doc.createElement('span');
    chip.className = 'example-tag';
    chip.textContent = tag;
    meta.appendChild(chip);
  }
  card.appendChild(meta);
  card.addEventListener('click', () => { onOpen(example); });
  return card;
}
