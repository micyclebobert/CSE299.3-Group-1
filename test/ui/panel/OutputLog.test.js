import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'assert';
import { OutputLog, classifyStatus } from '../../../src/ui/panel/OutputLog.js';


test('classifyStatus flags failures as errors only', () => {
  strictEqual(classifyStatus('Invalid JSON: x'), 'error');
  strictEqual(classifyStatus('Layout load failed: boom'), 'error');
  strictEqual(classifyStatus('Cannot remove the last qubit row.'), 'error');
  strictEqual(classifyStatus('Undo.'), 'info');
  strictEqual(classifyStatus('Valid JSON.'), 'info');
});

test('append timestamps, caps length, and notifies listeners', () => {
  const log = new OutputLog(() => new Date(2020, 0, 1, 10, 0, 0), 3);
  const seen = [];
  log.onChange((e) => seen.push(e));
  for (const m of ['a', 'b', 'c', 'd']) log.append(m);
  deepStrictEqual(log.entries.map((e) => e.message), ['b', 'c', 'd']);
  strictEqual(log.entries[0].time, '10:00:00');
  strictEqual(seen.length, 4);
  log.clear();
  deepStrictEqual(log.entries, []);
  strictEqual(seen[4], null);
});

test('explicit level overrides classification', () => {
  const log = new OutputLog();
  strictEqual(log.append('Undo.', 'error').level, 'error');
});
