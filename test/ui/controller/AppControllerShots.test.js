import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { AppController } from '../../../src/ui/controller/AppController.js';
import { History } from '../../../src/state/History.js';
import { gateCatalog } from '../../../src/editor/gateCatalog.js';
import { Interaction } from '../../../src/editor/Interaction.js';

import '../../../src/_main.js';

function makeElement() {
  const el = {
    textContent: '', className: '', style: {}, dataset: {},
    appendChild(child) { return child; },
    addEventListener() {}, removeEventListener() {}, closest() { return null; }, getContext() { return {}; },
  };
  return el;
}

globalThis.window = { addEventListener() {} };
globalThis.document = { createElement: () => makeElement() };

function buildApp() {
  const canvasEl = makeElement();
  const paletteEl = makeElement();
  const inspectorEl = makeElement();
  const codeEl = makeElement();
  const statusEl = makeElement();
  const interaction = new Interaction();
  const app = new AppController({
    history: new History(), interaction, catalog: gateCatalog(), theme: null,
    Inspector: class {},
    canvasEl, paletteEl, inspectorEl, codeEl, statusEl,
  });
  return { app, statusEl };
}

test('shots: default shots is 1024', () => {
  const { app } = buildApp();
  strictEqual(app.shots, 1024);
});

test('shots: setShots rejects invalid values and keeps current', () => {
  const { app, statusEl } = buildApp();
  app.setShots(NaN);
  strictEqual(app.shots, 1024);
  ok(statusEl.textContent.includes('Invalid'));
  app.setShots(Infinity);
  strictEqual(app.shots, 1024);
  app.setShots(0);
  strictEqual(app.shots, 1024);
  app.setShots(-5);
  strictEqual(app.shots, 1024);
});

test('shots: setShots rejects fractional and out-of-range values', () => {
  const { app } = buildApp();
  app.setShots(2.7);
  strictEqual(app.shots, 1024, 'fractional shots rejected');
  app.setShots(200);
  strictEqual(app.shots, 200);
  app.setShots(1);
  strictEqual(app.shots, 1);
});

test('shots: setShots coerces integer strings and rejects non-integer strings', () => {
  const { app, statusEl } = buildApp();
  app.setShots("1024");
  strictEqual(app.shots, 1024, 'integer string accepted');
  app.setShots(500);
  strictEqual(app.shots, 500);
  app.setShots("abc");
  strictEqual(app.shots, 500, 'non-numeric string rejected');
  ok(statusEl.textContent.includes('Invalid'));
  app.setShots("");
  strictEqual(app.shots, 500, 'empty string rejected');
  app.setShots("1024.7");
  strictEqual(app.shots, 500, 'fractional string rejected');
  app.setShots("-5");
  strictEqual(app.shots, 500, 'negative string rejected');
});

test('shots: sampleShots on empty circuit reports all shots in state 0', () => {
  const { app } = buildApp();
  app.setShots(16);
  const hist = app.sampleShots();
  ok(hist instanceof Map);
  strictEqual(hist.get(0), 16);
  strictEqual(hist.size, 1);
});

test('shots: sampleShots returns a histogram Map after simulate', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  app.simulate();
  app.setShots(8);
  const hist = app.sampleShots();
  ok(hist instanceof Map);
  let total = 0;
  for (const count of hist.values()) total += count;
  strictEqual(total, 8);
});

test('shots: resample() bumps the sample epoch so cached histograms are discarded', () => {
  const { app } = buildApp();
  const before = app.getSampleEpoch();
  app.resample();
  ok(app.getSampleEpoch() > before);
  app.resample();
  strictEqual(app.getSampleEpoch(), before + 2);
});

test('shots: resample() keeps the debugger step instead of re-simulating', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  app.placeGateAt(1, 1, 'H');
  app.seek(1);
  const step = app.getCurrentStep();
  strictEqual(step, 1);
  app.resample();
  strictEqual(app.getCurrentStep(), step);
});

test('shots: measureOnce samples a clone, keeps the trace state and the last 10 outcomes', () => {
  const { app } = buildApp();
  app.placeGateAt(0, 0, 'H');
  app.simulate();
  const before = Array.from({ length: 4 }, (_, i) => app._stepTrace.currentState.probability(i));
  const step = app.getCurrentStep();
  for (let i = 0; i < 12; i += 1) {
    const entry = app.measureOnce();
    ok(entry.index === 0 || entry.index === 1, 'H on row 0 gives |00> or |01>');
    strictEqual(entry.step, step);
  }
  const log = app.getMeasureLog();
  strictEqual(log.length, 10);
  ok(/^\|[01]{2}⟩$/.test(log[0].label), 'big-endian label');
  const after = Array.from({ length: 4 }, (_, i) => app._stepTrace.currentState.probability(i));
  strictEqual(JSON.stringify(after), JSON.stringify(before), 'the displayed trace state is not collapsed');
  strictEqual(app.getCurrentStep(), step);
});

test('shots: measureOnce without a trace is a no-op and the log resets with a new trace', () => {
  const { app } = buildApp();
  app._stepTrace = null;
  strictEqual(app.measureOnce(), null);
  strictEqual(app.getMeasureLog().length, 0);
  app.placeGateAt(0, 0, 'H');
  app.simulate();
  app.measureOnce();
  strictEqual(app.getMeasureLog().length, 1);
  app.placeGateAt(1, 0, 'H');
  app.simulate();
  strictEqual(app.getMeasureLog().length, 0, 'a different trace starts with an empty log');
});
