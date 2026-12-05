import { test } from 'node:test';
import { deepStrictEqual, notStrictEqual } from 'assert';
import { libraryFilter } from '../../../src/ui/sidebar/libraryFilter.js';

const items = [{ name: 'Bell' }, { name: 'GHZ state' }, { name: 'Oracle-3' }, { name: 'bell-inverse' }];
const names = (list) => list.map((it) => it.name);

test('an empty or blank query keeps every item in order', () => {
  deepStrictEqual(names(libraryFilter(items, '')), ['Bell', 'GHZ state', 'Oracle-3', 'bell-inverse']);
  deepStrictEqual(names(libraryFilter(items, '   ')), names(items));
  deepStrictEqual(names(libraryFilter(items, undefined)), names(items));
});

test('matches a substring of the name regardless of letter case', () => {
  deepStrictEqual(names(libraryFilter(items, 'BELL')), ['Bell', 'bell-inverse']);
  deepStrictEqual(names(libraryFilter(items, 'ghz')), ['GHZ state']);
  deepStrictEqual(names(libraryFilter(items, 'state')), ['GHZ state']);
});

test('ignores surrounding spaces in the query', () => {
  deepStrictEqual(names(libraryFilter(items, '  oracle ')), ['Oracle-3']);
});

test('returns an empty list when nothing matches', () => {
  deepStrictEqual(libraryFilter(items, 'zzz'), []);
});

test('returns a new array and leaves the input untouched', () => {
  const copy = items.slice();
  const all = libraryFilter(items, '');
  notStrictEqual(all, items);
  deepStrictEqual(items, copy);
});
