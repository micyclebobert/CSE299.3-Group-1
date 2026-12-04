// End-to-end audit of the four walkthroughs against a real AppController: every step's intended action
// ("Show me") makes its check pass, and the check fails before it.
import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { AppController } from '../../../src/ui/controller/AppController.js';
import { History } from '../../../src/state/History.js';
import { gateCatalog } from '../../../src/editor/gateCatalog.js';
import { Interaction } from '../../../src/editor/Interaction.js';
import { walkthroughDefs } from '../../../src/ui/learn/walkthroughDefs.js';
import { walkthroughContext } from '../../../src/ui/learn/walkthroughContext.js';

import '../../../src/_main.js';

const makeElement = () => ({
  textContent: '', className: '', style: {}, dataset: {}, appendChild(c) { return c; },
  addEventListener() {}, removeEventListener() {}, closest() { return null; }, getContext() { return {}; },
});
globalThis.window = { addEventListener() {} };
globalThis.document = { createElement: () => makeElement() };
class MockInspector { constructor(stepTrace) { this._stepTrace = stepTrace; } }

function build() {
  const app = new AppController({
    history: new History(), interaction: new Interaction(), catalog: gateCatalog(), theme: null, Inspector: MockInspector,
    canvasEl: makeElement(), paletteEl: makeElement(), inspectorEl: makeElement(), codeEl: makeElement(), statusEl: makeElement(),
  });
  const view = { tab: 'state' };
  const ui = { showTab: (id) => { view.tab = id; } };
  const ctx = () => walkthroughContext(app, { tab: () => view.tab });
  return { app, ui, ctx, view };
}
const def = (id) => walkthroughDefs.find((d) => d.id === id);

for (const walkthrough of walkthroughDefs) {
  test(`${walkthrough.id}: each step fails before and passes after its action`, () => {
    const { app, ui, ctx } = build();
    app.resetCircuit(2);
    walkthrough.steps.forEach((step, i) => {
      if (step.final) app.runToEnd();
      if (!step.observe) strictEqual(step.check(ctx()), false, `${walkthrough.id} step ${i + 1} (${step.title}) already passes`);
      if (step.observe) { ok(step.check(ctx())); return; }
      ok(typeof step.show === 'function', `step ${i + 1} has a Show me action`);
      step.show(app, ui);
      if (step.final) app.runToEnd();
      ok(step.check(ctx()), `${walkthrough.id} step ${i + 1} (${step.title}) fails after its action`);
    });
  });
}

test('a final step reads the state at the viewed step: scrubbing back fails the check', () => {
  const { app, ui, ctx } = build();
  app.resetCircuit(1);
  const steps = def('superposition').steps;
  steps[0].show(app, ui);
  steps[1].show(app, ui);
  ok(steps[1].check(ctx()));
  app.seek(0);
  strictEqual(steps[1].check(ctx()), false);
  app.runToEnd();
  ok(steps[1].check(ctx()));
});

test('entanglement: CNOT placed by clicking either row works; the single-click auto control is accepted', () => {
  for (const row of [1, 0]) {
    const { app, ctx } = build();
    app.resetCircuit(2);
    const steps = def('entanglement').steps;
    app.placeGateAt(0, 0, 'H');
    strictEqual(steps[2].check(ctx()), false);
    app.placeGateAt(1, row, 'CNOT');
    ok(steps[2].check(ctx()), `CNOT clicked on q${row}`);
  }
  const { app, ctx } = build();
  app.resetCircuit(2);
  app.placeGateAt(1, 1, 'CNOT');
  app.placeGateAt(2, 0, 'H');
  strictEqual(def('entanglement').steps[2].check(ctx()), false, 'a CNOT before the H does not count');
});

test('kickback: CZ or Cu1 set to pi completes the phase step; S, T and a default Cu1 do not', () => {
  const steps = def('kickback').steps;
  for (const name of ['S', 'T']) {
    const { app, ctx } = build();
    app.resetCircuit(2);
    app.placeGateAt(0, 0, 'H');
    app.placeGateAt(0, 1, 'X');
    app.placeGateAt(1, 1, name);
    strictEqual(steps[2].check(ctx()), false, name);
  }
  const { app, ctx } = build();
  app.resetCircuit(2);
  app.placeGateAt(0, 0, 'H');
  app.placeGateAt(0, 1, 'X');
  app.placeGateAt(1, 1, 'Cu1');
  strictEqual(steps[2].check(ctx()), false, 'default Cu1 is pi/2');
  app.setGateParameter(1, 1, Math.PI);
  ok(steps[2].check(ctx()), 'Cu1 with theta = pi');
  app.placeGateAt(2, 0, 'H');
  app.runToEnd();
  ok(steps[3].check(ctx()));
});
