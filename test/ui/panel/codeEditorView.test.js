import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { codeEditorView, describeJsonError } from '../../../src/ui/panel/codeEditorView.js';
import { makeEl } from '../../helpers/fakeDom.js';

function setup({ deserialize = () => ({ ok: true }) } = {}) {
  const log = { status: [], draws: 0, notifies: 0, applied: 0 };
  let onCode = null;
  const app = {
    currentCircuit: { id: 1 }, serialize: () => '{"v":1}', deserialize,
    onCode: (cb) => { onCode = cb; }, setStatus: (m) => log.status.push(m), draw: () => { log.draws += 1; }, notify: () => { log.notifies += 1; },
  };
  const codeEl = makeEl('textarea');
  const errorEl = makeEl('div');
  errorEl.hidden = true;
  const view = codeEditorView(app, codeEl, { errorEl, onApplied: () => { log.applied += 1; } });
  const key = (ev) => codeEl.handlers.keydown[0]({ preventDefault() {}, ...ev });
  return { app, codeEl, errorEl, log, view, key, input: () => codeEl.handlers.input[0](), fireCode: () => onCode() };
}

test('describeJsonError returns null for valid JSON and the message otherwise', () => {
  strictEqual(describeJsonError('{"a":1}'), null);
  ok(typeof describeJsonError('{') === 'string');
});

test('typing invalid JSON shows an inline error without spamming the output log', () => {
  const { codeEl, errorEl, log, input } = setup();
  codeEl.value = '{ nope';
  input();
  ok(errorEl.textContent.startsWith('Invalid JSON:'));
  strictEqual(errorEl.hidden, false);
  strictEqual(log.status.length, 0);
  codeEl.value = '{}';
  input();
  strictEqual(errorEl.hidden, true);
});

test('Enter applies valid text; a rejected apply logs to Output and shows the inline error', () => {
  const ok1 = setup();
  ok1.codeEl.value = '{}';
  ok1.key({ key: 'Enter' });
  strictEqual(ok1.log.applied, 1);
  strictEqual(ok1.log.notifies, 1);
  const bad = setup({ deserialize: () => ({ ok: false, error: 'bad version' }) });
  bad.codeEl.value = '{}';
  bad.key({ key: 'Enter' });
  strictEqual(bad.log.status[0], 'Invalid JSON: bad version');
  strictEqual(bad.errorEl.textContent, 'Invalid JSON: bad version');
  strictEqual(bad.log.applied, 0);
  bad.key({ key: 'Enter', shiftKey: true });
  strictEqual(bad.log.status.length, 1, 'Shift+Enter is a newline, not an apply');
});

test('unapplied edits survive a refresh of the same circuit, but not a new circuit', () => {
  const s = setup();
  s.codeEl.value = 'edited';
  s.input();
  s.fireCode();
  strictEqual(s.codeEl.value, 'edited');
  s.app.currentCircuit = { id: 2 };
  s.fireCode();
  strictEqual(s.codeEl.value, '{"v":1}');
  strictEqual(s.errorEl.hidden, true);
});

test('the textarea explains Enter / Shift+Enter and where errors appear', () => {
  const { codeEl } = setup();
  ok(/Enter applies/.test(codeEl.title) && /Shift\+Enter/.test(codeEl.title));
});
