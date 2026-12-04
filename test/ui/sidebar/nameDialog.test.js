import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { nameDialog } from '../../../src/ui/sidebar/nameDialog.js';

test('without a <dialog> it falls back to window.prompt and returns the typed name', async () => {
  const win = { confirm: () => true, prompt: (_, name) => `${name}!` };
  const d = nameDialog({ doc: { getElementById: () => null }, win });
  deepStrictEqual(await d.ask({ title: 'T', message: 'M', name: 'X' }), { action: 'save', name: 'X!' });
  strictEqual(d.isOpen(), false);
  const cancel = nameDialog({ doc: { getElementById: () => null }, win: { ...win, prompt: () => null } });
  deepStrictEqual(await cancel.ask({ title: 'T', message: 'M' }), { action: 'cancel' });
});

test('the fallback offers discard when allowed and the user declines to save', async () => {
  const win = { confirm: () => false, prompt: () => 'ignored' };
  const d = nameDialog({ doc: { getElementById: () => null }, win });
  deepStrictEqual(await d.ask({ title: 'T', message: 'M', allowDiscard: true }), { action: 'discard' });
});

function dialogDoc() {
  const els = new Map();
  const get = (id) => { if (!els.has(id)) els.set(id, { id, textContent: '', value: '', style: {} }); return els.get(id); };
  let submit = null;
  const closeFns = [];
  const dialog = {
    open: false, returnValue: '',
    showModal() { this.open = true; },
    addEventListener(type, fn) { if (type === 'close') closeFns.push(fn); },
    querySelector: () => ({ addEventListener: (type, fn) => { if (type === 'submit') submit = fn; } }),
    close(value) { this.returnValue = value; this.open = false; closeFns.splice(0).forEach((f) => f()); },
  };
  return { doc: { getElementById: (id) => (id === 'save-dialog' ? dialog : get(id)) }, dialog, get, submit: (ev) => submit(ev) };
}

test('the in-app dialog shows title and message, resolves the chosen action and name', async () => {
  const env = dialogDoc();
  env.get('save-dialog-name').focus = () => {}; env.get('save-dialog-name').select = () => {};
  const d = nameDialog({ doc: env.doc, win: { confirm: () => true } });
  const pending = d.ask({ title: 'Rename circuit', message: 'New name', name: 'Old' });
  strictEqual(env.get('save-dialog-title').textContent, 'Rename circuit');
  strictEqual(env.get('save-dialog-name').value, 'Old');
  ok(d.isOpen());
  env.get('save-dialog-name').value = 'New';
  env.dialog.close('save');
  deepStrictEqual(await pending, { action: 'save', name: 'New' });
});

test('submitting asks before overwriting an existing item and rejects an empty name', async () => {
  const env = dialogDoc();
  env.get('save-dialog-name').focus = () => {}; env.get('save-dialog-name').select = () => {};
  const confirms = [];
  const d = nameDialog({ doc: env.doc, win: { confirm: (m) => { confirms.push(m); return false; } } });
  d.ask({ title: 'T', message: 'M', exists: (n) => (n === 'Taken' ? 'saved circuit' : '') });
  let prevented = 0;
  const ev = { submitter: { value: 'save' }, preventDefault() { prevented += 1; } };
  env.get('save-dialog-name').value = '  ';
  env.submit(ev);
  strictEqual(prevented, 1);
  strictEqual(env.get('save-dialog-error').textContent, 'Enter a name.');
  env.get('save-dialog-name').value = 'Taken';
  env.submit(ev);
  strictEqual(prevented, 2, 'declining the overwrite keeps the dialog open');
  ok(confirms[0].includes('saved circuit named "Taken"'));
  env.get('save-dialog-name').value = 'Free';
  env.submit(ev);
  strictEqual(prevented, 2);
});
