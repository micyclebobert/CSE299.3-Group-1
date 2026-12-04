// =============================================================================
// src/ui/learn/exampleCard.js
// -----------------------------------------------------------------------------
// One gallery card (title, one-line description, qubit count or n selector, tag
// chips) plus the pure helpers shared by the Examples side-bar view and the
// Welcome tab: the text filter and the variant lookup for sized examples.
// =============================================================================

export function matchesExample(example, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return true;
  return [example.title, example.description, ...example.tags].some((t) => String(t).toLowerCase().includes(q));
}

// The example with the qubit count `numQubits` substituted in (its own fields
// when it has no such size). Returns a new object; the catalog is not mutated.
export function withSize(example, numQubits) {
  const size = (example.sizes ?? []).find((s) => s.numQubits === numQubits);
  return size ? { ...example, ...size } : example;
}

// The card is a div: the open button and the n selector are siblings, because
// interactive controls may not nest inside a button.
export function exampleCard(doc, example, onOpen, { compact = false } = {}) {
  const card = doc.createElement('div');
  card.className = 'example-card';
  card.dataset.example = example.id;
  const open = doc.createElement('button');
  open.type = 'button';
  open.className = 'example-open';
  open.title = `Open "${example.title}" as an unsaved circuit; asks to save or discard current changes first`;
  const add = (parent, tag, cls, text) => {
    const el = doc.createElement(tag);
    el.className = cls;
    el.textContent = text;
    parent.appendChild(el);
    return el;
  };
  add(open, 'span', 'example-title', example.title);
  add(open, 'span', 'example-desc', example.description);
  card.appendChild(open);

  const meta = doc.createElement('span');
  meta.className = 'example-meta';
  if (Array.isArray(example.sizes) && example.sizes.length > 1) {
    const select = doc.createElement('select');
    select.className = 'example-size';
    select.setAttribute('aria-label', `Qubit count for ${example.title}`);
    select.title = 'Number of qubits the example opens with';
    for (const size of example.sizes) {
      const option = doc.createElement('option');
      option.value = String(size.numQubits);
      option.textContent = `${size.numQubits} qubits`;
      select.appendChild(option);
    }
    select.value = String(example.numQubits);
    meta.appendChild(select);
    let chosen = example;
    select.addEventListener('change', () => { chosen = withSize(example, Number(select.value)); });
    open.addEventListener('click', () => { onOpen(chosen); });
  } else {
    add(meta, 'span', 'example-qubits', `${example.numQubits} qubit${example.numQubits === 1 ? '' : 's'}`);
    open.addEventListener('click', () => { onOpen(example); });
  }
  for (const tag of compact ? [] : example.tags) add(meta, 'span', 'example-tag', tag).title = `Tag: ${tag}; the filter matches tags`;
  card.appendChild(meta);
  return card;
}
