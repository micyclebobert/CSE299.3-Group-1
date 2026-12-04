import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { AppController } from '../../../src/ui/controller/AppController.js';
import { History } from '../../../src/state/History.js';
import { Interaction } from '../../../src/editor/Interaction.js';
import { gateCatalog } from '../../../src/editor/gateCatalog.js';
import { Inspector } from '../../../src/inspector/Inspector.js';
import { Renderer } from '../../../src/canvas/Renderer.js';
import { getActiveTheme } from '../../../src/ui/style/theme.js';
import { gateInfo, gateDescriptions } from '../../../src/gates/gateInfo.js';
import '../../../src/_main.js';

const makeElement = () => ({ textContent: '', className: '', style: {}, dataset: {}, appendChild: (c) => c, addEventListener() {}, removeEventListener() {}, closest: () => null, getContext: () => ({}) });
globalThis.window = { addEventListener() {} };
globalThis.document = { createElement: makeElement };

function build(extra) {
  return new AppController({
    history: new History(), interaction: new Interaction(), catalog: gateCatalog(), theme: null,
    canvasEl: makeElement(), paletteEl: makeElement(), inspectorEl: makeElement(), codeEl: makeElement(), statusEl: makeElement(),
    ...extra,
  });
}

// Symbol gates must render as glyphs whether or not the inspector leaf (and its readouts) exists.
test('CNOT and Toffoli targets render as target symbols without the inspector leaf', () => {
  for (const withInspector of [false, true]) {
    const app = build(withInspector ? { Inspector } : {});
    app.resetCircuit(3);
    let payload = null;
    app.onRender((p) => { payload = p; });
    app.placeGateFromCell({ column: 0, row: 1 }, app.catalog.find((e) => e.name === 'CNOT'));
    app.placeGateFromCell({ column: 1, row: 2 }, app.catalog.find((e) => e.name === 'Toffoli'));
    app.draw();
    const items = Renderer(payload.circuit, getActiveTheme(), { readouts: payload.readouts }).gates;
    deepStrictEqual(items.filter((g) => g.kind === 'targetCircle').map((g) => g.gateId), ['CNOT', 'Toffoli']);
    strictEqual(items.some((g) => g.kind === 'gate' && ['CNOT', 'Toffoli', 'X'].includes(g.gateId)), false);
    strictEqual(withInspector, payload.readouts !== null);
  }
});

test('gateInfo is exposed only when injected', () => {
  strictEqual(build().gateInfo, null);
  strictEqual(build().gateDescriptions, undefined);
  const app = build({ gateInfo });
  strictEqual(app.gateInfo, gateInfo);
  deepStrictEqual(app.gateDescriptions, gateDescriptions());
  ok(app.gateDescriptions.CNOT.length > 0);
});
