// =============================================================================
// src/ui/shell/ConflictDialog.js
// -----------------------------------------------------------------------------
// Modal that explains why a structural edit is obstructed and lets the user pick
// a resolution. The <dialog> element is created lazily (index.html needs nothing).
//   ask({ title, message, conflicts, options })  -> options mode: one button per option.
//   ask({ title, message, conflicts, items })    -> items mode: one select per item + Apply.
// Resolves null on Cancel / Escape / close, otherwise { option, picks }: in options
// mode `option` is the clicked option id; in items mode it is 'apply' and `picks`
// maps item id -> chosen choice id. Without <dialog> support window.confirm stands
// in: OK picks the first option (or the default values), Cancel resolves null.
// =============================================================================

import { trapFocus } from './_focusTrap.js';

const DIALOG_ID = 'conflict-dialog';

// Controller resolver: plan -> Promise<option id | null>.
export function resolverFromDialog(dialog) {
  return (plan) => dialog.ask({
    title: plan.title,
    message: plan.reason,
    conflicts: plan.conflicts,
    options: plan.options.map(({ id, label, detail }) => ({ id, label, detail })),
  }).then((result) => (result ? result.option : null));
}

export function ConflictDialog({ doc = document, win = window } = {}) {
  let dialog = null;
  let attached = false;
  let pending = null; // { resolve, release, previous }

  const el = (tag, className, text) => {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function settle(value) {
    if (!pending) return;
    const { resolve, release, previous } = pending;
    pending = null;
    release();
    if (dialog.open && typeof dialog.close === 'function') dialog.close();
    if (previous && typeof previous.focus === 'function') previous.focus();
    resolve(value);
  }

  function build() {
    const node = el('dialog', 'save-dialog conflict-dialog');
    node.id = DIALOG_ID;
    node.setAttribute('role', 'dialog');
    node.setAttribute('aria-modal', 'true');
    node.setAttribute('aria-labelledby', `${DIALOG_ID}-title`);
    node.setAttribute('aria-describedby', `${DIALOG_ID}-message`);
    // Escape fires 'cancel' first; closing by any other route fires 'close'.
    node.addEventListener('cancel', (ev) => { if (ev && ev.preventDefault) ev.preventDefault(); settle(null); });
    // The close event arrives after close() returns: a newer ask() that already reopened the dialog must survive it.
    node.addEventListener('close', () => { if (!node.open) settle(null); });
    return node;
  }

  const conflictList = (conflicts) => {
    const list = el('ul', 'conflict-list');
    for (const text of conflicts) list.appendChild(el('li', '', text));
    return list;
  };

  function optionButton(opt) {
    const button = el('button', 'conflict-option');
    button.type = 'button';
    button.dataset.option = opt.id;
    button.appendChild(el('strong', 'conflict-option-label', opt.label));
    if (opt.detail) button.appendChild(el('span', 'conflict-option-detail', opt.detail));
    button.addEventListener('click', () => settle({ option: opt.id, picks: {} }));
    return button;
  }

  function itemRow(item, selects) {
    const row = el('div', 'conflict-item');
    row.appendChild(el('p', 'conflict-item-text', item.text));
    if (item.conflicts && item.conflicts.length > 0) row.appendChild(conflictList(item.conflicts));
    const select = el('select', 'conflict-item-select');
    select.setAttribute('aria-label', item.text);
    for (const choice of item.choices) {
      const opt = el('option', '', choice.label);
      opt.value = choice.id;
      select.appendChild(opt);
    }
    select.value = item.value;
    selects.set(item.id, select);
    row.appendChild(select);
    return row;
  }

  function render(request) {
    const { title, message = '', conflicts = [], options = [], items = null, applyLabel = 'Apply' } = request;
    dialog.textContent = '';
    const heading = el('h2', 'conflict-title', title);
    heading.id = `${DIALOG_ID}-title`;
    const body = el('p', 'conflict-message', message);
    body.id = `${DIALOG_ID}-message`;
    dialog.appendChild(heading);
    dialog.appendChild(body);
    if (conflicts.length > 0) dialog.appendChild(conflictList(conflicts));
    const actions = el('div', 'dialog-actions field-row');
    const cancel = el('button', '', 'Cancel');
    cancel.type = 'button';
    cancel.addEventListener('click', () => settle(null));
    let first = cancel;
    if (items) {
      const selects = new Map();
      for (const item of items) dialog.appendChild(itemRow(item, selects));
      const apply = el('button', 'primary', applyLabel);
      apply.type = 'button';
      apply.addEventListener('click', () => {
        const picks = {};
        for (const [id, select] of selects) picks[id] = select.value;
        settle({ option: 'apply', picks });
      });
      actions.appendChild(cancel);
      actions.appendChild(apply);
      first = selects.size > 0 ? [...selects.values()][0] : apply;
    } else {
      const list = el('div', 'conflict-options');
      const buttons = options.map(optionButton);
      for (const b of buttons) list.appendChild(b);
      dialog.appendChild(list);
      actions.appendChild(cancel);
      if (buttons.length > 0) first = buttons[0];
    }
    dialog.appendChild(actions);
    return first;
  }

  function confirmFallback(request) {
    const { title, message = '', conflicts = [], options = [], items = null } = request;
    const lines = [title, '', message, ...conflicts.map((c) => `- ${c}`)];
    if (items) {
      lines.push('', 'OK applies the default choices; Cancel changes nothing.');
      for (const item of items) lines.push(`${item.text}: ${(item.choices.find((c) => c.id === item.value) ?? {}).label ?? item.value}`);
    } else if (options.length > 0) {
      lines.push('', `OK: ${options[0].label}${options[0].detail ? ` (${options[0].detail})` : ''}`, 'Cancel changes nothing.');
    }
    if (!win.confirm(lines.join('\n'))) return null;
    if (items) return { option: 'apply', picks: Object.fromEntries(items.map((i) => [i.id, i.value])) };
    return options.length > 0 ? { option: options[0].id, picks: {} } : null;
  }

  function ask(request) {
    dialog = dialog ?? build();
    if (typeof dialog.showModal !== 'function') return Promise.resolve(confirmFallback(request));
    settle(null);
    if (!attached) { (doc.body ?? doc.documentElement)?.appendChild(dialog); attached = true; }
    const first = render(request);
    return new Promise((resolve) => {
      pending = { resolve, release: trapFocus(dialog, { doc }), previous: doc.activeElement ?? null };
      dialog.showModal();
      if (first && typeof first.focus === 'function') first.focus();
    });
  }

  return { ask, isOpen: () => Boolean(dialog && dialog.open) };
}
