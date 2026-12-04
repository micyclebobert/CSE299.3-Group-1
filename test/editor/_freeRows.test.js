import { test } from 'node:test';
import { deepStrictEqual } from 'assert';
import { nearestFreeRows } from '../../src/editor/_freeRows.js';

test('picks free rows by distance from the target, upper row first on ties', () => {
  deepStrictEqual(nearestFreeRows(6, new Set([3]), 3, 2), [2, 4]);
  deepStrictEqual(nearestFreeRows(6, new Set([0]), 0, 2), [1, 2]);
});

test('skips used rows and returns fewer rows when not enough are free', () => {
  deepStrictEqual(nearestFreeRows(4, new Set([1, 2]), 2, 5), [3, 0]);
  deepStrictEqual(nearestFreeRows(2, new Set([0, 1]), 0, 1), []);
});
