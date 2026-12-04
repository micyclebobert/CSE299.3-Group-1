// =============================================================================
// src/ui/sidebar/ExamplesView.js
// -----------------------------------------------------------------------------
// Examples side-bar view: a filter box over a gallery of example cards. The
// example list and the open action are injected (built in src/examples/ and
// wired by _main.js), so ui/ never imports algorithms/ or gates/.
// =============================================================================

import { exampleCard, matchesExample } from '../learn/exampleCard.js';

export function ExamplesView(root, examples, { doc = document, onOpen } = {}) {
  const search = doc.createElement('input');
  search.type = 'search';
  search.className = 'examples-search';
  search.placeholder = 'Filter examples…';
  search.setAttribute('aria-label', 'Filter examples');
  search.title = 'Filter by title, description or tag';
  const list = doc.createElement('div');
  list.className = 'examples-list';
  list.setAttribute('role', 'list');

  function render() {
    list.textContent = '';
    const shown = examples.filter((e) => matchesExample(e, search.value));
    for (const example of shown) list.appendChild(exampleCard(doc, example, onOpen));
    if (shown.length === 0) {
      const none = doc.createElement('div');
      none.className = 'small examples-empty';
      none.textContent = examples.length === 0 ? 'No examples installed.' : 'No example matches the filter.';
      list.appendChild(none);
    }
  }

  search.addEventListener('input', render);
  root.appendChild(search);
  root.appendChild(list);
  render();
  return { render, search, list };
}
