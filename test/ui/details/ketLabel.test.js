import { test } from 'node:test';
import { strictEqual } from 'assert';
import { ketLabel } from '../../../src/ui/details/ketLabel.js';

test('labels are big-endian and padded to the row count', () => {
  strictEqual(ketLabel(5, 3), '|101⟩');
  strictEqual(ketLabel(1, 3), '|001⟩');
  strictEqual(ketLabel(0, 1), '|0⟩');
});
