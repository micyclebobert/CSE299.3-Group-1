import { test } from 'node:test';
import { strictEqual, ok } from 'node:assert';
import { gateSymbol, hasSpecialSymbol, paletteGlyph, GATE_SYMBOLS } from '../../src/canvas/_gateSymbols.js';

test('gateSymbol returns the special glyph for symbol gates', () => {
  strictEqual(gateSymbol('CNOT'), '\u2295');
  strictEqual(gateSymbol('CZ'), 'Z');
  strictEqual(gateSymbol('SWAP'), '\u00d7');
  strictEqual(gateSymbol('Toffoli'), '\u2295');
});

test('gateSymbol returns null for regular gates', () => {
  strictEqual(gateSymbol('H'), null);
  strictEqual(gateSymbol('X'), null);
  strictEqual(gateSymbol('Rx'), null);
  strictEqual(gateSymbol('Cu1'), null);
});

test('hasSpecialSymbol mirrors gateSymbol presence', () => {
  for (const name of Object.keys(GATE_SYMBOLS)) {
    ok(hasSpecialSymbol(name));
    ok(gateSymbol(name));
  }
  ok(!hasSpecialSymbol('H'));
  ok(!hasSpecialSymbol('unknown'));
});
test('paletteGlyph shows controls as dots and is null for boxed gates', () => {
  strictEqual(paletteGlyph('CNOT'), '⊕');
  strictEqual(paletteGlyph('CZ'), '●Z');
  strictEqual(paletteGlyph('SWAP'), '×');
  strictEqual(paletteGlyph('Toffoli'), '●●⊕');
  strictEqual(paletteGlyph('H'), null);
});
