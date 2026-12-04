import { test } from 'node:test';
import { strictEqual, deepStrictEqual, throws } from 'assert';
import { SidebarViews } from '../../../src/ui/sidebar/SidebarViews.js';

test('first registered view is active; select switches and notifies', () => {
  const v = new SidebarViews();
  v.register({ id: 'a', title: 'A', icon: 'x' }).register({ id: 'b' });
  strictEqual(v.activeId, 'a');
  const seen = [];
  v.onChange((id) => seen.push(id));
  strictEqual(v.select('b'), true);
  strictEqual(v.activeId, 'b');
  strictEqual(v.select('nope'), false);
  deepStrictEqual(seen, ['b']);
  deepStrictEqual(v.list().map((x) => x.elementId), ['sidebar-view-a', 'sidebar-view-b']);
});

test('register rejects missing and duplicate ids', () => {
  const v = new SidebarViews();
  throws(() => v.register({}));
  v.register({ id: 'a' });
  throws(() => v.register({ id: 'a' }));
});
