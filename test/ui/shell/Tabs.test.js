import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { Tabs } from '../../../src/ui/shell/Tabs.js';

function el(extra = {}) {
  const classes = new Set(extra.classes ?? []);
  const attrs = {};
  const handlers = {};
  return {
    dataset: extra.dataset ?? {}, id: extra.id ?? '', attrs, handlers,
    classList: {
      toggle(c, on) { if (on) classes.add(c); else classes.delete(c); },
      contains: (c) => classes.has(c),
    },
    setAttribute(k, v) { attrs[k] = v; },
    addEventListener(t, fn) { handlers[t] = fn; },
    closest: extra.closest ?? (() => null),
    focus() { this.focused = true; },
  };
}

function build() {
  const panelA = {};
  const panelB = {};
  const tabs = ['a', 'b', 'c'].map((n, i) => el({ dataset: { tab: n }, classes: i === 0 ? ['active'] : [] }));
  const strip = el({ closest: () => panelA });
  strip.querySelectorAll = () => tabs;
  const contents = [
    el({ id: 'tab-a', closest: () => panelA }), el({ id: 'tab-b', closest: () => panelA }),
    el({ id: 'tab-b', closest: () => panelB }),
  ];
  const doc = { querySelectorAll: () => contents };
  return { strip, tabs, contents, doc };
}

test('activate switches tab state and only touches same-panel content', () => {
  const { strip, tabs, contents, doc } = build();
  const shown = [];
  const t = Tabs(strip, { doc, onShow: (n) => shown.push(n) });
  strictEqual(t.getActive(), 'a');
  strictEqual(t.activate('b'), true);
  strictEqual(t.getActive(), 'b');
  strictEqual(tabs[1].attrs['aria-selected'], 'true');
  strictEqual(tabs[0].attrs.tabindex, '-1');
  strictEqual(contents[1].classList.contains('active'), true);
  strictEqual(contents[2].classList.contains('active'), false, 'other panel untouched');
  deepStrictEqual(shown, ['b']);
  strictEqual(t.activate('zzz'), false);
});

test('click and arrow keys activate tabs, wrapping around', () => {
  const { strip, tabs, doc } = build();
  const t = Tabs(strip, { doc });
  const seen = [];
  t.onChange((n) => seen.push(n));
  strip.handlers.click({ target: { closest: () => tabs[2] } });
  strictEqual(t.getActive(), 'c');
  let prevented = false;
  strip.handlers.keydown({ key: 'ArrowRight', preventDefault() { prevented = true; } });
  strictEqual(t.getActive(), 'a');
  strictEqual(prevented, true);
  strip.handlers.keydown({ key: 'End', preventDefault() {} });
  strictEqual(t.getActive(), 'c');
  strip.handlers.keydown({ key: 'x', preventDefault() { throw new Error('should ignore'); } });
  deepStrictEqual(seen, ['c', 'a', 'c']);
});
