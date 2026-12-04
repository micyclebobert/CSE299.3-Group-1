import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { ProviderManager, PROVIDER_DISCLAIMER } from '../../../src/ui/panel/ProviderManager.js';
import { AIStatus } from '../../../src/ui/panel/AIStatus.js';
import { fakeDoc, byClass } from '../../helpers/fakeDom.js';

const doc = fakeDoc();
const make = () => {
  const aiStatus = new AIStatus({ probe: async () => ({ online: false, models: [] }) });
  return { aiStatus, m: ProviderManager({ doc, aiStatus }) };
};

test('starts collapsed with a disclaimer about charges and usage limits and a password key field', () => {
  const { m } = make();
  strictEqual(m.isOpen(), false);
  ok(PROVIDER_DISCLAIMER.includes('charge'));
  ok(PROVIDER_DISCLAIMER.includes('usage limits'));
  strictEqual(m.disclaimer.textContent, PROVIDER_DISCLAIMER);
  strictEqual(m.keyInput.type, 'password');
  m.toggle();
  strictEqual(m.isOpen(), true);
});

test('invalid input shows an inline error; valid input adds, selects and clears the form', () => {
  const { aiStatus, m } = make();
  m.urlInput.value = 'nope';
  m.addButton.fire('click');
  ok(m.error.textContent.length > 0);
  strictEqual(aiStatus.providers.length, 1);
  m.nameInput.value = 'Mine';
  m.urlInput.value = 'https://h.test/v1';
  m.keyInput.value = 'k';
  m.addButton.fire('click');
  strictEqual(m.error.textContent, '');
  strictEqual(aiStatus.provider.name, 'Mine');
  strictEqual(m.urlInput.value, '');
  strictEqual(byClass(m.list, 'insights-provider-item').length, 1);
});

test('Remove deletes a custom provider and falls back to Ollama', () => {
  const { aiStatus, m } = make();
  m.urlInput.value = 'http://h.test';
  m.add();
  byClass(m.list, 'insights-provider-remove')[0].fire('click');
  m.update();
  strictEqual(aiStatus.provider.id, 'ollama');
  strictEqual(byClass(m.list, 'insights-provider-item').length, 0);
  strictEqual(byClass(m.list, 'insights-empty').length, 1);
});

test('fields and buttons explain themselves', () => {
  const { aiStatus, m } = make();
  ok(/blank/.test(m.nameInput.title));
  ok(/http/.test(m.urlInput.title));
  ok(/plain text/.test(m.keyInput.title) && /localStorage/.test(m.keyInput.title));
  ok(m.addButton.title.length > 10);
  aiStatus.addProvider({ name: 'x', baseUrl: 'https://example.com/v1' });
  m.update();
  const remove = byClass(m.list, 'insights-provider-remove')[0];
  ok(/Ollama/.test(remove.title));
});
