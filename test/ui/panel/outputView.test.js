import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { outputView } from '../../../src/ui/panel/outputView.js';
import { OutputLog } from '../../../src/ui/panel/OutputLog.js';

function node() {
  return {
    className: '', textContent: '', children: [], scrollTop: 0, scrollHeight: 99, handlers: {},
    appendChild(c) { this.children.push(c); },
    removeChild(c) { this.children.splice(this.children.indexOf(c), 1); },
    addEventListener(t, fn) { this.handlers[t] = fn; },
    set textContent(v) { if (v === '') this.children = []; this._t = v; },
    get textContent() { return this._t ?? ''; },
  };
}

test('appends timestamped lines, marks errors, scrolls, and clears via button', () => {
  const logEl = node();
  const clearBtn = node();
  const log = new OutputLog(() => new Date(2020, 0, 1, 1, 2, 3));
  outputView(logEl, log, { doc: { createElement: node }, clearBtn });
  log.append('Undo.');
  log.append('Invalid JSON: x');
  deepStrictEqual(logEl.children.map((c) => c.textContent), ['[01:02:03] Undo.', '[01:02:03] Invalid JSON: x']);
  strictEqual(logEl.children[1].className, 'output-line error');
  strictEqual(logEl.scrollTop, 99);
  clearBtn.handlers.click();
  strictEqual(logEl.children.length, 0);
});

test('existing entries render on attach and the view trims with the log cap', () => {
  const log = new OutputLog(() => new Date(2020, 0, 1), 2);
  log.append('one');
  const logEl = node();
  outputView(logEl, log, { doc: { createElement: node } });
  strictEqual(logEl.children.length, 1);
  log.append('two');
  log.append('three');
  deepStrictEqual(logEl.children.map((c) => c.textContent.slice(11)), ['two', 'three']);
});
