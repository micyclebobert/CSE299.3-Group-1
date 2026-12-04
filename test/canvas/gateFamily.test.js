import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'node:assert';
import { gateFamily, gateFamilyThemeKey, gateFamilyColor, gateFamilyNames } from '../../src/canvas/gateFamily.js';
import { darkTheme, lightTheme } from '../../src/ui/style/theme.js';

test('built-in gates map to their families', () => {
  const expected = { X: 'single', H: 'single', I: 'single', S: 'phase', T: 'phase', Rx: 'rotation', Cu1: 'rotation', CNOT: 'multi', SWAP: 'multi', Toffoli: 'multi' };
  for (const [name, family] of Object.entries(expected)) strictEqual(gateFamily(name), family, name);
});

test('subcircuits override the name and unknown gates fall back to single', () => {
  strictEqual(gateFamily('Bell', true), 'subcircuit');
  strictEqual(gateFamily('Mystery'), 'single');
  strictEqual(gateFamily('toString'), 'single');
});

test('every family resolves to a colour in both themes', () => {
  for (const family of gateFamilyNames()) {
    const key = gateFamilyThemeKey(family);
    for (const palette of [darkTheme, lightTheme]) strictEqual(typeof palette[key], 'string', `${family} in palette`);
  }
  strictEqual(gateFamilyColor(lightTheme, 'S'), lightTheme.gatePhase);
  deepStrictEqual(gateFamilyNames().length, 5);
});
