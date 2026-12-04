import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { downloadSubcircuits, pickSubcircuitFile } from '../../../src/ui/sidebar/_subcircuitFiles.js';

test('downloadSubcircuits clicks an anchor named simqc-subcircuits.json', () => {
  const made = [];
  const saved = { Blob: globalThis.Blob, URL: globalThis.URL };
  globalThis.Blob = class { constructor(parts, opts) { this.parts = parts; this.type = opts.type; } };
  globalThis.URL = { createObjectURL: () => 'blob:x', revokeObjectURL() {} };
  try {
    const doc = { createElement: () => { const a = { click() { this.clicked = true; } }; made.push(a); return a; } };
    downloadSubcircuits([{ name: 'A', circuit: '{"format":"simqc-circuit","version":1,"bitOrder":"little-endian","numQubits":1,"columns":[]}' }], doc);
    strictEqual(made[0].download, 'simqc-subcircuits.json');
    ok(made[0].clicked);
  } finally {
    globalThis.Blob = saved.Blob; globalThis.URL = saved.URL;
  }
});

test('pickSubcircuitFile opens the chooser and forwards the chosen file once per change', () => {
  let change = null;
  let clicks = 0;
  const input = { dataset: {}, files: [{ name: 'f.json' }], value: 'x', addEventListener: (_, fn) => { change = fn; }, click() { clicks += 1; } };
  const doc = { getElementById: (id) => (id === 'subcircuits-file' ? input : null) };
  const got = [];
  pickSubcircuitFile((f) => got.push(f.name), doc);
  pickSubcircuitFile((f) => got.push(f.name), doc);
  strictEqual(clicks, 2);
  change();
  strictEqual(got.length, 1, 'the change listener is bound once');
  strictEqual(input.value, '');
  pickSubcircuitFile(() => {}, { getElementById: () => null });
});
