import { test } from 'node:test';
import { strictEqual, deepStrictEqual } from 'node:assert';
import { decoratePaletteButton } from '../../../src/ui/sidebar/_paletteButton.js';

const make = () => ({ dataset: {}, className: '', textContent: '', children: [], appendChild(c) { this.children.push(c); return c; } });
const doc = { createElement: make };

test('symbol gates get a glyph span next to the name', () => {
  const btn = make();
  decoratePaletteButton(btn, { name: 'CZ', label: 'CZ' }, doc);
  deepStrictEqual(btn.children.map((c) => c.textContent), ['●Z', 'CZ']);
  strictEqual(btn.dataset.family, 'multi');
  const toffoli = make();
  decoratePaletteButton(toffoli, { name: 'Toffoli', label: 'Toffoli' }, doc);
  strictEqual(toffoli.children[0].textContent, '●●⊕');
});

test('plain gates show just the label; subcircuits get the subcircuit family', () => {
  const btn = make();
  decoratePaletteButton(btn, { name: 'Rx', label: 'Rx' }, doc);
  strictEqual(btn.textContent, 'Rx');
  strictEqual(btn.dataset.family, 'rotation');
  const sub = make();
  decoratePaletteButton(sub, { name: 'Bell', label: 'Bell State', subcircuit: true }, doc);
  strictEqual(sub.dataset.family, 'subcircuit');
});
