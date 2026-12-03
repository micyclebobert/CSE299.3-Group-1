import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { readFileSync } from 'node:fs';
import { initInspectorBlochView, projectBloch } from '../../src/ui/inspectorBlochView.js';

function source() {
  return readFileSync(new URL('../../src/ui/inspectorBlochView.js', import.meta.url), 'utf8');
}

test('inspector-bloch-view imports theme from ./theme.js', () => {
  ok(/^import \{ theme \} from '\.\/theme\.js';$/m.test(source()), 'inspector-bloch-view.js must import theme from ./theme.js');
});

test('inspector-bloch-view imports entropyColor and fmt from ./inspectorStateView.js', () => {
  ok(/^import \{ entropyColor, fmt \} from '\.\/inspectorStateView.js';$/m.test(source()), 'must import entropyColor and fmt from ./inspectorStateView.js');
});

test('inspector-bloch-view exports initInspectorBlochView and projectBloch', () => {
  const src = source();
  ok(/^export function initInspectorBlochView\(/m.test(source()), 'must export initInspectorBlochView');
  ok(/^export function projectBloch\(/m.test(source()), 'must export projectBloch');
  ok(/return \{ renderBloch \};/.test(src), 'must return renderBloch');
});

const CX = 130;
const CY = 130;
const R = 100;
const DEPTH_OFFSET = R * 0.35;

test('bloch projection puts |i> below centre and |-i> above, symmetrically', () => {
  const i = projectBloch({ x: 0, y: 1, z: 0 }, CX, CY, R);
  const negI = projectBloch({ x: 0, y: -1, z: 0 }, CX, CY, R);
  strictEqual(i.tx, CX);
  ok(i.ty > CY, '|i> is toward the viewer (down)');
  ok(Math.abs((i.ty - CY) + (negI.ty - CY)) < 1e-9, 'opposite y mirrors through the centre');
});

test('bloch projection keeps every unit vector inside the sphere outline', () => {
  for (let a = 0; a < 360; a += 7) {
    for (let b = -90; b <= 90; b += 11) {
      const ra = (a * Math.PI) / 180;
      const rb = (b * Math.PI) / 180;
      const v = { x: Math.cos(rb) * Math.cos(ra), y: Math.cos(rb) * Math.sin(ra), z: Math.sin(rb) };
      const { tx, ty } = projectBloch(v, CX, CY, R);
      ok(Math.hypot(tx - CX, ty - CY) <= R + 1e-9, `(${a},${b}) projects outside the outline`);
    }
  }
});

test('bloch projection still maps x and z for cardinal states', () => {
  const plusX = projectBloch({ x: 1, y: 0, z: 0 }, CX, CY, R);
  strictEqual(plusX.tx - CX, R, '+x maps to full radius horizontally');
  const plusZ = projectBloch({ x: 0, y: 0, z: 1 }, CX, CY, R);
  ok(plusZ.ty < CY && Math.abs(CY - plusZ.ty) <= R, '+z maps up, within the outline');
  const minusZ = projectBloch({ x: 0, y: 0, z: -1 }, CX, CY, R);
  ok(minusZ.ty > CY && Math.abs(minusZ.ty - CY) <= R, '-z maps down, within the outline');
});

test('initInspectorBlochView returns renderBloch', () => {
  const app = { numQubits: 1, bloch: () => ({ x: 0, y: 0, z: 1 }), linearEntropy: () => 0 };
  const inspectorEl = { innerHTML: '', appendChild() {} };
  const view = initInspectorBlochView(app, inspectorEl);
  ok(typeof view.renderBloch === 'function', 'exposes renderBloch');
});
