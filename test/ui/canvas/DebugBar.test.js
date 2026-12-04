import { test } from 'node:test';
import { strictEqual, ok, deepStrictEqual } from 'assert';
import { DebugBar, DEBUG_BAR_BUTTONS, tickPercent } from '../../../src/ui/canvas/DebugBar.js';
import { CommandRegistry } from '../../../src/ui/commands/CommandRegistry.js';

function el() {
  const listeners = new Map();
  const e = {
    className: '', textContent: '', style: {}, dataset: {}, children: [], attrs: {},
    appendChild(c) { e.children.push(c); return c; },
    setAttribute(k, v) { e.attrs[k] = v; },
    addEventListener(t, cb) { listeners.set(t, cb); },
    fire(t) { listeners.get(t)(); },
  };
  Object.defineProperty(e, 'textContent', {
    get() { return e._t ?? ''; },
    set(v) { e._t = v; if (v === '') e.children = []; },
  });
  return e;
}
const doc = { createElement: () => el() };

function setup(info = {}) {
  const ran = [];
  const reg = new CommandRegistry();
  for (const [id] of DEBUG_BAR_BUTTONS) reg.register({ id, title: id, category: 'Debugger', run: () => { ran.push(id); } });
  const seeks = [];
  const state = { available: true, step: 1, total: 4, atStart: false, atEnd: false, playing: false, changed: [1, 3], breakpoints: [2], paused: null, ...info };
  const app = { getTransportInfo: () => state, seekDebugger: (v) => seeks.push(v) };
  const root = el();
  const bar = DebugBar(root, reg, app, { doc });
  return { bar, root, ran, seeks, state };
}

test('tickPercent maps steps onto 0..100 and tolerates empty timelines', () => {
  strictEqual(tickPercent(1, 4), 25);
  strictEqual(tickPercent(9, 4), 100);
  strictEqual(tickPercent(1, 0), 0);
});

test('every transport button runs its command', () => {
  const { bar, ran } = setup();
  for (const [, , key] of DEBUG_BAR_BUTTONS) bar.buttons[key].fire('click');
  deepStrictEqual(ran, DEBUG_BAR_BUTTONS.map(([id]) => id));
});

test('refresh shows step k / N, scrubber range and tick marks', () => {
  const { bar } = setup();
  strictEqual(bar.label.textContent, 'step 1 / 4');
  strictEqual(bar.scrub.max, '4');
  strictEqual(bar.scrub.value, '1');
  const classes = bar.ticks.children.map((t) => t.className);
  strictEqual(classes.filter((c) => c.includes('debug-tick-changed')).length, 2);
  const bp = bar.ticks.children.find((t) => t.className.includes('debug-tick-bp'));
  strictEqual(bp.style.left, '50%');
});

test('buttons disable at the ends, play shows pause glyph, paused text is shown', () => {
  const { bar } = setup({ step: 4, atEnd: true, playing: true, paused: 'Paused at breakpoint: after col 2' });
  strictEqual(bar.buttons.step.disabled, true);
  strictEqual(bar.buttons.back.disabled, false);
  strictEqual(bar.buttons.play.textContent, '⏸');
  strictEqual(bar.paused.textContent, 'Paused at breakpoint: after col 2');
});

test('scrubber input seeks the debugger within range; bar hides without a debugger', () => {
  const { bar, root, seeks, state } = setup();
  bar.scrub.value = '3';
  bar.scrub.fire('input');
  bar.scrub.value = '99';
  bar.scrub.fire('input');
  deepStrictEqual(seeks, [3, 4]);
  state.available = false;
  bar.refresh();
  ok(root.hidden);
});
