import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { Result } from '../../../src/ui/analysis/Result.js';

test('normalize fills defaults and never throws', () => {
  for (const bad of [null, undefined, 5, 'x', []]) {
    const r = Result.normalize(bad);
    strictEqual(r.source, 'local');
    strictEqual(r.status, 'ok');
    deepStrictEqual(r.sections, []);
    deepStrictEqual(r.highlights, { rows: [], columns: [] });
  }
});

test('normalize cleans sections and highlights', () => {
  const r = Result.normalize({
    id: 'a', title: 'T', source: 'bogus', status: 'weird',
    sections: [{ heading: 'h', text: 't' }, { heading: 'i', items: [1, 2] }, { heading: 'tb', table: { columns: ['a'], rows: [[1], 'bad'] } }, { heading: 'none' }, null],
    highlights: { rows: [2, 1, 1, -1, 'x'], columns: [3] },
  });
  strictEqual(r.source, 'local');
  strictEqual(r.status, 'ok');
  deepStrictEqual(r.sections.map((s) => s.heading), ['h', 'i', 'tb']);
  deepStrictEqual(r.sections[1].items, ['1', '2']);
  deepStrictEqual(r.sections[2].table, { columns: ['a'], rows: [['1']] });
  deepStrictEqual(r.highlights, { rows: [1, 2], columns: [3] });
});

test('validate accepts normalized output and flags bad input', () => {
  deepStrictEqual(Result.validate(Result.normalize({ id: 'a', title: 'T' })), []);
  ok(Result.validate({}).length > 3);
  ok(Result.validate(null).length === 1);
});

test('error and pending helpers', () => {
  const e = Result.error('a', 'T', 'boom', 'rows q0');
  strictEqual(e.status, 'error');
  strictEqual(e.summary, 'boom');
  strictEqual(Result.pending('a', 'T').status, 'pending');
  deepStrictEqual(Result.validate(e), []);
});

function ok(v) { strictEqual(Boolean(v), true); }

test('normalize keeps collapsed flags and valid actions only', () => {
  const run = () => {};
  const r = Result.normalize({ sections: [{ heading: 'p', text: 't', collapsed: true }, { heading: 'q', text: 't' }], actions: [{ label: 'Go', run }, { label: 'x' }, { run }, null] });
  strictEqual(r.sections[0].collapsed, true);
  strictEqual('collapsed' in r.sections[1], false);
  deepStrictEqual(r.actions, [{ label: 'Go', run }]);
});

test('normalize keeps an action title only when it is a non-empty string', () => {
  const run = () => {};
  const r = Result.normalize({ actions: [{ label: 'A', title: 'tip', run }, { label: 'B', title: 5, run }, { label: 'C', run }] });
  deepStrictEqual(r.actions.map((a) => a.title), ['tip', undefined, undefined]);
});
