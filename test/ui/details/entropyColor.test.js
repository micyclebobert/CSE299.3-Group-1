import { test } from 'node:test';
import { strictEqual } from 'assert';
import { entropyColor } from '../../../src/ui/details/entropyColor.js';

test('entropyColor maps linear entropy to rgb', () => {
  strictEqual(entropyColor(0), 'rgb(0,230,164)', 'pure state is green');
  strictEqual(entropyColor(0.5), 'rgb(215,186,125)', 'maximally entangled is amber');
  strictEqual(entropyColor(0.25), 'rgb(108,208,145)', 'mid entropy interpolates');
  strictEqual(entropyColor(9), entropyColor(0.5), 'clamped above');
});
