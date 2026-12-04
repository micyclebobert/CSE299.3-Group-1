// =============================================================================
// src/ui/panel/ResultCard.js
// -----------------------------------------------------------------------------
// One analysis Result as a card: title, scope chip, Local/AI badge, status,
// summary, sections (text, list, table; "collapsed" ones fold away), action
// buttons plus Copy, Re-run and Dismiss. Hovering or focusing the card reports
// its highlights so the canvas can outline the rows/columns it talks about.
// AI text is shown through the markdown renderer; everything else via
// textContent only.
// =============================================================================

import { renderMarkdown } from './markdownPreview.js';

export function hasHighlights(result) {
  return result.highlights.rows.length + result.highlights.columns.length > 0;
}

export function ResultCard(result, { doc = document, onDismiss = () => {}, onRerun = () => {}, onCopy = () => {}, onHover = () => {} } = {}) {
  const root = doc.createElement('div');
  root.setAttribute('role', 'article');
  let current = result;
  const make = (tag, className, text) => {
    const e = doc.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const iconButton = (glyph, label, handler) => {
    const b = make('button', 'icon-btn result-btn', glyph);
    b.type = 'button';
    b.title = label;
    b.setAttribute('aria-label', label);
    b.addEventListener('click', handler);
    return b;
  };
  const helpers = () => ({ dismiss: () => onDismiss(current) });

  function body(section) {
    if (section.items) {
      const ul = make('ul', 'result-list');
      for (const item of section.items) ul.appendChild(make('li', '', item));
      return ul;
    }
    if (section.table) {
      const table = make('table', 'result-table');
      const head = make('tr');
      for (const c of section.table.columns) head.appendChild(make('th', '', c));
      table.appendChild(head);
      for (const r of section.table.rows) {
        const tr = make('tr');
        for (const cell of r) tr.appendChild(make('td', '', cell));
        table.appendChild(tr);
      }
      return table;
    }
    if (current.source === 'ai' && !section.collapsed) {
      const div = make('div', 'result-text ai-preview');
      div.innerHTML = renderMarkdown(section.text);
      return div;
    }
    return make('pre', 'result-text', section.text);
  }

  function render() {
    root.className = `result-card result-${current.status} result-from-${current.source}`;
    root.dataset.status = current.status;
    root.dataset.source = current.source;
    root.textContent = '';
    const head = make('div', 'result-head');
    head.appendChild(make('span', 'result-title', current.title));
    if (current.scopeText) head.appendChild(make('span', 'chip result-scope', current.scopeText));
    head.appendChild(make('span', `chip result-source result-source-${current.source}`, current.source === 'ai' ? 'AI' : 'Local'));
    if (current.status !== 'ok') head.appendChild(make('span', `result-status result-status-${current.status}`, current.status === 'pending' ? 'Running…' : 'Failed'));
    head.appendChild(iconButton('⧉', 'Copy result', () => onCopy(current)));
    head.appendChild(iconButton('↻', 'Run again', () => onRerun(current)));
    head.appendChild(iconButton('×', 'Dismiss', () => onDismiss(current)));
    root.appendChild(head);
    if (current.summary) root.appendChild(make('p', 'result-summary', current.summary));
    for (const section of current.sections) {
      const wrap = make(section.collapsed ? 'details' : 'div', 'result-section');
      wrap.appendChild(make(section.collapsed ? 'summary' : 'div', 'result-heading', section.heading));
      wrap.appendChild(body(section));
      root.appendChild(wrap);
    }
    if (current.actions.length) {
      const bar = make('div', 'result-actions');
      for (const a of current.actions) {
        const b = make('button', 'result-action', a.label);
        b.type = 'button';
        b.addEventListener('click', () => { a.run(helpers()); });
        bar.appendChild(b);
      }
      root.appendChild(bar);
    }
  }

  const enter = () => onHover(hasHighlights(current) ? current.highlights : null);
  const leave = () => onHover(null);
  root.addEventListener('mouseenter', enter);
  root.addEventListener('mouseleave', leave);
  root.addEventListener('focusin', enter);
  root.addEventListener('focusout', leave);
  render();
  return { el: root, update(next) { current = next; render(); }, get result() { return current; } };
}
