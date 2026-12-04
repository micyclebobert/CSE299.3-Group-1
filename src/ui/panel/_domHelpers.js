// =============================================================================
// src/ui/panel/_domHelpers.js
// -----------------------------------------------------------------------------
// Tiny element builders shared by the Insights view modules. DOM access goes
// through the injected doc.
// =============================================================================

// -> make(tag, className?, text?) bound to doc.
export function elementFactory(doc) {
  return (tag, className, text) => {
    const e = doc.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
  };
}

// Sets the hover tooltip (title) on an element and returns it, so builders can chain.
export function titled(el, text) {
  if (text) el.title = text;
  return el;
}

// A labelled control wrapper: <label class="insights-field"><span>text</span>control</label>.
export function labelled(make, text, control, className = 'insights-field') {
  const wrap = make('label', className);
  wrap.appendChild(make('span', 'insights-field-label', text));
  wrap.appendChild(control);
  return wrap;
}

// A bordered pane with a heading; returns { el, body }.
export function paneShell(make, title, className) {
  const el = make('section', `insights-pane ${className}`);
  el.appendChild(make('h3', 'insights-pane-title', title));
  const body = make('div', 'insights-pane-body');
  el.appendChild(body);
  return { el, body };
}
