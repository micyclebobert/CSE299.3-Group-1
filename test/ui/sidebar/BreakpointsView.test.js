import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { BreakpointsView } from '../../../src/ui/sidebar/BreakpointsView.js';
import { fakeDoc, makeEl, byClass } from '../../helpers/fakeDom.js';

function setup(items) {
  const calls = [];
  const app = {
    numQubits: 2,
    getBreakpointList: () => items,
    setBreakpointEnabled: (id, on) => calls.push(['enable', id, on]),
    removeBreakpointById: (id) => calls.push(['remove', id]),
    seekToBreakpoint: (id) => calls.push(['seek', id]),
    setAllBreakpointsEnabled: (on) => calls.push(['all', on]),
    clearAllBreakpoints: () => calls.push(['clear']),
    addConditionalBreakpoint: (c) => { calls.push(['add', c.kind]); return 'cbp1'; },
    notify: () => calls.push(['notify']),
  };
  const root = makeEl('div');
  const view = BreakpointsView(root, app, { doc: fakeDoc() });
  return { view, calls, root };
}
const ITEMS = [
  { id: 'step:1', kind: 'column', label: 'Column breakpoint: before column 2 (step 1)', enabled: true },
  { id: 'cbp1', kind: 'conditional', label: 'P(|11⟩) > 0.50', enabled: false },
];

test('renders one row per breakpoint with checkbox, label and remove', () => {
  const { view } = setup(ITEMS);
  const rows = view.list.children;
  strictEqual(rows.length, 2);
  deepStrictEqual(rows.map((r) => r.children[1].textContent), ITEMS.map((i) => i.label));
  strictEqual(rows[0].children[0].checked, true);
  strictEqual(rows[1].children[0].checked, false);
  ok(rows[1].className.includes('breakpoint-disabled'));
});

test('checkbox toggles, label seeks, x removes', () => {
  const { view, calls } = setup(ITEMS);
  const [r0, r1] = view.list.children;
  r0.children[0].fire('change');
  r1.children[0].fire('change');
  r0.children[1].fire('click');
  r1.children[2].fire('click');
  deepStrictEqual(calls, [['enable', 'step:1', false], ['enable', 'cbp1', true], ['seek', 'step:1'], ['remove', 'cbp1']]);
});

test('toolbar: disable all, remove all, empty state', () => {
  const { view, calls } = setup(ITEMS);
  strictEqual(view.toggleAll.textContent, 'Enable all', 'one is disabled, so the action enables');
  view.toggleAll.fire('click');
  view.clear.fire('click');
  deepStrictEqual(calls, [['all', true], ['clear'], ['notify']]);
  const empty = setup([]);
  strictEqual(byClass(empty.view.list, 'breakpoint-empty').length, 1);
  strictEqual(empty.view.clear.disabled, true);
});

test('builder opens on request and adds a conditional breakpoint', () => {
  const { view, calls } = setup(ITEMS);
  strictEqual(view.host.style.display, 'none');
  view.openBuilder();
  strictEqual(view.host.style.display, '');
  view.builder.value.value = '0.5';
  view.builder.apply.fire('click');
  deepStrictEqual(calls, [['add', 'basisProb']]);
  strictEqual(view.host.style.display, 'none');
});

test('refresh only rebuilds when the list changes', () => {
  const items = [...ITEMS];
  const { view } = setup(items);
  const first = view.list.children[0];
  view.refresh();
  strictEqual(view.list.children[0], first);
  items.pop();
  view.refresh();
  strictEqual(view.list.children.length, 1);
});

test('toolbar and row controls carry hover titles that follow state', () => {
  const { view, root } = setup(ITEMS);
  ok(/Enable/.test(view.toggleAll.title));
  ok(byClass(root, 'breakpoint-remove')[0].title.includes('Column breakpoint'));
  ok(/Untick/.test(byClass(root, 'breakpoint-check')[0].title));
});
