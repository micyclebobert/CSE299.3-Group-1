import { test } from 'node:test';
import { ok, strictEqual, deepStrictEqual } from 'assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { pathToFileURL } from 'url';

const ROOT = process.cwd();
const MAX_DIFF_LINES = 2;
const LEAVES = {
  debugger: ['Debugger', 'DebuggerUI'],
  inspector: ['Inspector', 'InspectorUI'],
  ai: ['AIExplainer', 'IOAnalyzer', 'AIBuilder', 'AIBuilderUI', 'IOAnalyzerUI', 'Cache', 'SparseSummary'],
};

const BELL = fs.readFileSync(path.join(ROOT, 'test/fixtures/bell_state.json'), 'utf8');

function copyWithoutLeaf(leaf) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `simqc-discard-${leaf}-`));
  fs.copyFileSync(path.join(ROOT, 'package.json'), path.join(dir, 'package.json'));
  for (const d of ['src', 'cli']) fs.cpSync(path.join(ROOT, d), path.join(dir, d), { recursive: true });
  fs.rmSync(path.join(dir, 'src', leaf), { recursive: true, force: true });
  return dir;
}

// Count lines present in one version but not the other (multiset difference, both directions).
function diffLineCount(a, b) {
  const counts = new Map();
  for (const l of a.split('\n')) counts.set(l, (counts.get(l) || 0) + 1);
  for (const l of b.split('\n')) counts.set(l, (counts.get(l) || 0) - 1);
  let n = 0;
  for (const v of counts.values()) n += Math.abs(v);
  return n;
}

for (const [leaf, symbols] of Object.entries(LEAVES)) {
  test(`deleting ${leaf}/ needs <= ${MAX_DIFF_LINES} lines changed in _main.js and the CLI still runs`, async () => {
    const dir = copyWithoutLeaf(leaf);
    try {
      ok(!fs.existsSync(path.join(dir, 'src', leaf)), 'leaf deleted');

      // The loadLeaf mechanism degrades missing leaves to undefined; no edit is required.
      const original = fs.readFileSync(path.join(ROOT, 'src/_main.js'), 'utf8');
      const copied = fs.readFileSync(path.join(dir, 'src/_main.js'), 'utf8');
      ok(diffLineCount(original, copied) <= MAX_DIFF_LINES, '_main.js diff within budget');

      const main = await import(pathToFileURL(path.join(dir, 'src/_main.js')).href);
      for (const name of symbols) strictEqual(main[name], undefined, `${name} absent without ${leaf}/`);
      for (const name of ['registerFixedGate', 'seal', 'createShell', 'URLCodec', 'theme']) {
        ok(main[name] !== undefined, `${name} still exported`);
      }
      const shell = main.createShell();
      ok(shell.panelModel && shell.history && shell.interaction && shell.catalog);

      const run = spawnSync('node', [path.join(dir, 'cli/cli.js')], { input: BELL, encoding: 'utf8' });
      strictEqual(run.status, 0, run.stderr);
      const out = JSON.parse(run.stdout);
      strictEqual(out.qubits, 2);
      deepStrictEqual(out.probabilities.map((p) => Math.round(p * 1e9) / 1e9), [0.5, 0, 0, 0.5]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
}

test('with every leaf present, _main.js exports all leaf symbols', async () => {
  const main = await import(pathToFileURL(path.join(ROOT, 'src/_main.js')).href);
  for (const symbols of Object.values(LEAVES)) {
    for (const name of symbols) ok(main[name] !== undefined, `${name} defined`);
  }
});
