import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { AIConnectionBar } from '../../../src/ui/panel/AIConnectionBar.js';
import { AIStatus } from '../../../src/ui/panel/AIStatus.js';
import { fakeDoc } from '../../helpers/fakeDom.js';

const doc = fakeDoc();
const status = (result) => new AIStatus({ DEFAULT_MODEL: 'd', probe: async () => result });

test('offline shows one disabled "Nothing found" model option; models enable the select', async () => {
  const s = status({ online: false, models: [] });
  const bar = AIConnectionBar({ doc, aiStatus: s });
  strictEqual(bar.modelSelect.children[0].textContent, 'Nothing found');
  strictEqual(bar.modelSelect.disabled, true);
  await s.refresh();
  bar.update();
  strictEqual(bar.modelSelect.children.length, 1);
  const on = status({ online: true, models: ['a', 'b'] });
  const bar2 = AIConnectionBar({ doc, aiStatus: on });
  await on.refresh();
  bar2.update();
  deepStrictEqual(bar2.modelSelect.children.map((o) => o.value), ['a', 'b']);
  strictEqual(bar2.modelSelect.disabled, false);
  bar2.modelSelect.value = 'b';
  bar2.modelSelect.fire('change');
  strictEqual(on.getModel(), 'b');
});

test('manage button calls onManage; chip refreshes; absent leaf hides the bar', () => {
  let managed = 0;
  const s = status({ online: false, models: [] });
  const bar = AIConnectionBar({ doc, aiStatus: s, onManage: () => { managed += 1; } });
  bar.manageButton.fire('click');
  strictEqual(managed, 1);
  bar.chip.fire('click');
  strictEqual(s.state, 'checking');
  bar.update();
  strictEqual(bar.modelSelect.children[0].textContent, 'Checking…');
  const absent = AIConnectionBar({ doc, aiStatus: new AIStatus(null) });
  strictEqual(absent.el.style.display, 'none');
});

test('provider, model and Providers buttons carry hover tooltips next to their aria-labels', () => {
  const bar = AIConnectionBar({ doc, aiStatus: status({ online: false, models: [] }) });
  for (const c of [bar.providerSelect, bar.modelSelect, bar.manageButton]) strictEqual(typeof c.title, 'string');
  ok(/Ollama/.test(bar.providerSelect.title));
  ok(/per provider/.test(bar.modelSelect.title));
  ok(bar.providerSelect.title.length > 20 && bar.modelSelect.title.length > 20 && bar.manageButton.title.length > 10);
  strictEqual(bar.providerSelect.attrs['aria-label'], 'AI provider');
});
