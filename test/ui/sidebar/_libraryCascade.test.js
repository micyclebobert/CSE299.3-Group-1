// Mirrors src/ui/sidebar/_libraryCascade.js 1:1.
import { test } from 'node:test';
import { strictEqual, deepStrictEqual, ok } from 'assert';
import { Circuit } from '../../../src/circuit/Circuit.js';
import { Gate, GateColumn } from '../../../src/circuit/GateColumn.js';
import { toJson } from '../../../src/circuit/Serializer.js';
import { planSave, savedMessage, refreshNote } from '../../../src/ui/sidebar/_libraryCascade.js';
import '../../../src/_main.js';

const col = (...gates) => new GateColumn({ gates });
const h = (n, rows = 1) => new Circuit({ numQubits: rows, columns: Array.from({ length: n }, () => col(new Gate({ name: 'H', target: 0 }))) });
const using = (name, inner) => new Circuit({ numQubits: 2, columns: [col(new Gate({ subcircuit: name, target: 0, rowSpan: 1 })), col()], subcircuits: { [name]: inner } });

test('a row count change needs confirmation and removes the references', async () => {
  const items = [{ name: 'S', circuit: toJson(h(1)) }, { name: 'T', circuit: toJson(using('S', h(1))) }];
  const status = [];
  const refused = await planSave({ name: 'S', circuit: h(1, 2), items, parents: [], confirm: () => false, setStatus: (m) => status.push(m) });
  strictEqual(refused, null);
  deepStrictEqual(status, ['Save cancelled; nothing was written.']);
  const ok2 = await planSave({ name: 'S', circuit: h(1, 2), items, parents: [], confirm: () => true, setStatus: (m) => status.push(m) });
  deepStrictEqual(ok2.change.users, ['T']);
  ok(!ok2.items.find((it) => it.name === 'T').circuit.includes('"S"'));
  ok(savedMessage('S', ok2.change, ok2.report).includes('Removed it from: T'));
});

test('a conflict without a chooser cancels with an explanation; with a chooser it resolves', async () => {
  const wide = new Circuit({ numQubits: 2, columns: [col(new Gate({ subcircuit: 'S', target: 0, rowSpan: 1 }), new Gate({ name: 'X', target: 1 }))], subcircuits: { S: h(1) } });
  const items = [{ name: 'S', circuit: toJson(h(1)) }, { name: 'T', circuit: toJson(wide) }];
  const status = [];
  const none = await planSave({ name: 'S', circuit: h(2), items, parents: [], confirm: () => true, setStatus: (m) => status.push(m) });
  strictEqual(none, null);
  ok(status[0].includes('no conflict chooser'));
  const done = await planSave({ name: 'S', circuit: h(2), items, parents: [], choose: async (r) => Object.fromEntries(r.instances.map((i) => [i.id, 'shift'])), confirm: () => true, setStatus: () => {} });
  ok(done.report.length > 0);
  ok(savedMessage('S', done.change, done.report).includes('Adjusted layout'));
});

test('refreshNote is empty when nothing changed', () => {
  strictEqual(refreshNote({ removedBoxes: 0, repairs: [] }), '');
  ok(refreshNote({ removedBoxes: 2, repairs: [] }).includes('2 subcircuit box'));
});
