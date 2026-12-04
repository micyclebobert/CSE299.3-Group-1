import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { thetaPresets, toDisplay, fromDisplay, clampTheta, formatAngle, parseAngle, TWO_PI } from '../../../src/ui/details/_angleControl.js';

test('presets are the six pi fractions in order with minus signs', () => {
  const presets = thetaPresets();
  deepStrictEqual(presets.map((p) => p.label), ['−π', '−π/2', '−π/4', 'π/4', 'π/2', 'π']);
  strictEqual(presets[3].rad, Math.PI / 4);
});

test('degree conversion round-trips', () => {
  for (const rad of [0, 0.3, -1.2, Math.PI]) ok(Math.abs(fromDisplay(toDisplay(rad, 'deg'), 'deg') - rad) < 1e-12);
  strictEqual(toDisplay(1.25, 'rad'), 1.25);
  ok(Math.abs(toDisplay(Math.PI / 2, 'deg') - 90) < 1e-12);
});

test('clampTheta honours bounds and defaults to plus/minus 2π', () => {
  strictEqual(clampTheta(100), TWO_PI);
  strictEqual(clampTheta(-100), -TWO_PI);
  strictEqual(clampTheta(5, { min: 0, max: 1 }), 1);
  strictEqual(clampTheta(0.5, { min: 0, max: 1 }), 0.5);
});

test('parseAngle reads the number box in the chosen unit; formatAngle prints it', () => {
  ok(Math.abs(parseAngle('90', 'deg') - Math.PI / 2) < 1e-12);
  strictEqual(parseAngle('abc', 'rad'), null);
  strictEqual(formatAngle(Math.PI / 2, 'deg'), '90°');
  strictEqual(formatAngle(Math.PI / 2, 'rad'), 'π/2');
});
