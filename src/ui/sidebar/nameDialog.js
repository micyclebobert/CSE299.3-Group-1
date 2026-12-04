// =============================================================================
// src/ui/sidebar/nameDialog.js
// -----------------------------------------------------------------------------
// The in-app name prompt (the #save-dialog element) shared by Save, Rename and
// Group into Subcircuit. ask() resolves { action: 'save' | 'discard' | 'cancel',
// name }. `exists(name)` (optional) names an item that would be overwritten and
// asks for confirmation. Falls back to window.prompt when <dialog> is missing.
// =============================================================================

import { normalizeName } from '../../editor/subcircuitLibrary.js';

export function nameDialog({ doc = document, win = window } = {}) {
  const dialog = doc.getElementById('save-dialog');
  const modal = dialog && typeof dialog.showModal === 'function';
  let overwrite = () => false; // set per ask(): name -> noun of what exists, or ''

  if (dialog && typeof dialog.querySelector === 'function') {
    dialog.querySelector('form').addEventListener('submit', (ev) => {
      if (!ev.submitter || ev.submitter.value !== 'save') return;
      const name = normalizeName(doc.getElementById('save-dialog-name').value);
      const errorEl = doc.getElementById('save-dialog-error');
      if (!name) { ev.preventDefault(); errorEl.textContent = 'Enter a name.'; return; }
      const noun = overwrite(name);
      if (noun && !win.confirm(`A ${noun} named "${name}" exists. Overwrite it?`)) ev.preventDefault();
    });
  }

  function ask({ title, message, name = '', allowDiscard = false, exists = () => '' }) {
    overwrite = exists;
    if (!modal) {
      if (allowDiscard && !win.confirm(`${message}\n\nOK = save, Cancel = discard.`)) return Promise.resolve({ action: 'discard' });
      const typed = win.prompt(title + ' — name:', name);
      return Promise.resolve(typed === null ? { action: 'cancel' } : { action: 'save', name: typed });
    }
    const nameEl = doc.getElementById('save-dialog-name');
    doc.getElementById('save-dialog-title').textContent = title;
    doc.getElementById('save-dialog-message').textContent = message;
    doc.getElementById('save-dialog-discard').style.display = allowDiscard ? '' : 'none';
    nameEl.value = name;
    doc.getElementById('save-dialog-error').textContent = '';
    dialog.returnValue = '';
    dialog.showModal();
    nameEl.focus();
    nameEl.select();
    return new Promise((resolve) => {
      dialog.addEventListener('close', () => {
        const action = dialog.returnValue === 'save' || dialog.returnValue === 'discard' ? dialog.returnValue : 'cancel';
        resolve({ action, name: nameEl.value });
      }, { once: true });
    });
  }

  return { ask, isOpen: () => Boolean(dialog && dialog.open) };
}
