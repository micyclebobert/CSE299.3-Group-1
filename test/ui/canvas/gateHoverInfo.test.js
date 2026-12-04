import { test } from 'node:test';
import { strictEqual, ok } from 'node:assert';
import { gateHoverInfo, formatTheta } from '../../../src/ui/canvas/gateHoverInfo.js';
import { gateInfo } from '../../../src/gates/gateInfo.js';
import { GATE_CATALOG } from '../../../src/editor/gateCatalog.js';

test('injected metadata supplies title and description for every catalogued gate', () => {
  for (const entry of GATE_CATALOG.filter((e) => !e.subcircuit)) {
    const info = gateHoverInfo({ name: entry.name }, gateInfo);
    strictEqual(info.title, gateInfo[entry.name].fullName, entry.name);
    strictEqual(info.description, gateInfo[entry.name].summary, entry.name);
  }
});

test('without injected metadata only the gate name is shown', () => {
  const info = gateHoverInfo({ name: 'H' });
  strictEqual(info.title, 'H');
  strictEqual(info.description, 'Custom gate.');
});

test('theta is reported only for gates that carry one', () => {
  strictEqual(gateHoverInfo({ name: 'H' }, gateInfo).theta, null);
  strictEqual(gateHoverInfo({ name: 'Rx', thetaRad: 1.5 }, gateInfo).theta, 1.5);
  ok(formatTheta(Math.PI).includes('180.0'));
});

test('subcircuits, unknown gates and missing gates', () => {
  ok(gateHoverInfo({ subcircuit: 'Bell', rowSpan: 2 }, gateInfo).title.includes('Bell'));
  strictEqual(gateHoverInfo({ name: 'Weird' }, gateInfo).title, 'Weird');
  strictEqual(gateHoverInfo(null, gateInfo), null);
});
