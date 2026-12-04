// Minimal fake DOM for renderer tests: elements record children, attributes and handlers.
export function makeEl(tag) {
  const el = {
    tagName: tag, children: [], handlers: {}, attrs: {}, className: '', style: {}, value: '', dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, focused: false, type: '', title: '',
    setAttribute(k, v) { this.attrs[k] = v; },
    appendChild(c) { this.children.push(c); c.parent = this; return c; },
    addEventListener(t, h) { (this.handlers[t] ??= []).push(h); },
    fire(t) { for (const h of this.handlers[t] ?? []) h({ target: this }); },
    focus() { this.focused = true; },
    getContext() { return null; },
    querySelector(sel) { return findAll(this, sel.split(',').map((s) => s.trim()))[0] ?? null; },
    all(sel) { return findAll(this, sel.split(',').map((s) => s.trim())); },
  };
  Object.defineProperty(el, 'textContent', {
    get() { return el._t ?? ''; },
    set(v) { el._t = v; if (v === '') el.children = []; },
  });
  return el;
}
function findAll(root, tags) {
  const out = [];
  for (const c of root.children) {
    if (tags.includes(c.tagName)) out.push(c);
    out.push(...findAll(c, tags));
  }
  return out;
}
export const fakeDoc = () => ({ createElement: makeEl });
export const textOf = (el) => [el._t ?? '', ...el.children.map(textOf)].filter(Boolean).join(' | ');
export const byClass = (root, cls) => {
  const out = [];
  const walk = (n) => { for (const c of n.children) { if (c.className.split(' ').includes(cls)) out.push(c); walk(c); } };
  walk(root);
  return out;
};
