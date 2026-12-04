// =============================================================================
// src/ui/details/detailsDom.js
// -----------------------------------------------------------------------------
// Tiny DOM builders shared by the Details card renderers. The document is
// injected so renderers run against any DOM implementation.
// =============================================================================

import { markTerm } from '../learn/glossary.js';

export function el(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function add(parent, ...children) {
  for (const child of children) parent.appendChild(child);
  return parent;
}

export function button(doc, label, onClick, { title, className = '' } = {}) {
  const b = el(doc, 'button', className, label);
  b.type = 'button';
  if (title) b.title = title;
  b.addEventListener('click', onClick);
  return b;
}

// `term` (optional glossary key) marks the heading with a hover definition.
export function section(doc, title, term) {
  const wrap = el(doc, 'div', 'details-section');
  if (title) wrap.appendChild(term ? markTerm(el(doc, 'div', 'details-heading', title), term) : el(doc, 'div', 'details-heading', title));
  return wrap;
}

// A mono line "label = value" whose label is a glossary term.
export function termLine(doc, term, label, value) {
  const line = el(doc, 'div', 'details-mono');
  add(line, markTerm(el(doc, 'span', '', label), term), el(doc, 'span', '', ` = ${value}`));
  return line;
}

export function rowSelect(doc, rows, selected, onChange, label) {
  const select = el(doc, 'select', 'details-select');
  select.setAttribute('aria-label', label);
  for (const r of rows) {
    const opt = el(doc, 'option', '', `q${r}`);
    opt.value = String(r);
    select.appendChild(opt);
  }
  select.value = String(selected);
  select.addEventListener('change', () => onChange(Number.parseInt(select.value, 10)));
  return select;
}

export const detailsDom = Object.freeze({
  el,
  add,
  button,
  section,
  termLine,
  rowSelect,
});
