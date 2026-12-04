import { test } from 'node:test';
import { strictEqual, ok, throws } from 'assert';
import { mkdtempSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { pathToFileURL } from 'url';
import * as main from '../src/_main.js';

const CORE_EXPORTS = [
  'registerFixedGate',
  'registerParameterizedGate',
  'seal',
  'listGates',
  'getGate',
  'createShell',
  'URLCodec',
  'theme',
  'gateInfo',
  'getGateInfo',
  'gateDescriptions',
];

// Discardable-leaf symbols are undefined when their leaf folder is deleted
// (see test/discardability.test.js); when present they must be real values.
const LEAF_EXPORTS = {
  debugger: ['Debugger', 'DebuggerUI'],
  inspector: ['Inspector', 'InspectorUI'],
  ai: ['AIExplainer', 'IOAnalyzer', 'AIBuilder', 'AIBuilderUI', 'IOAnalyzerUI', 'Cache', 'SparseSummary'],
};

test('main exports all core symbols with defined values', () => {
  for (const name of CORE_EXPORTS) {
    ok(name in main, `main exports ${name}`);
    ok(main[name] !== undefined && main[name] !== null, `${name} is defined`);
  }
});

test('leaf symbols are all defined or all undefined per leaf', () => {
  for (const [leaf, names] of Object.entries(LEAF_EXPORTS)) {
    const defined = names.filter((n) => main[n] !== undefined);
    ok(defined.length === 0 || defined.length === names.length, `${leaf} leaf is consistent: ${defined}`);
  }
});

test('gate registry is sealed', () => {
  throws(() => main.registerFixedGate('I', new Array(8).fill(0)), Error, 'registerFixedGate throws after seal');
  throws(() => main.registerParameterizedGate('Rx', () => []), Error, 'registerParameterizedGate throws after seal');
});

test('cache set/get/has works when the ai leaf is present', { skip: main.Cache === undefined }, () => {
  const c = new main.Cache();
  strictEqual(c.has('k1'), false, 'has false before set');
  c.set('k1', 'v1');
  strictEqual(c.has('k1'), true, 'has true after set');
  strictEqual(c.get('k1'), 'v1', 'get returns value');
  strictEqual(c.get('missing'), undefined, 'get missing returns undefined');
});

test('createShell builds independent shell state on every call', () => {
  const a = main.createShell();
  const b = main.createShell();
  for (const key of ['panelModel', 'history', 'interaction']) ok(a[key] && a[key] !== b[key], key);
  ok(a.catalog && b.catalog, 'catalog is present');
  if (main.Cache === undefined) {
    strictEqual(a.cache, null, 'cache is null without the ai leaf');
  } else {
    ok(a.cache && a.cache !== b.cache, 'cache is independent per shell');
  }
});

async function loadQuietly(path) {
  const warnings = [];
  const orig = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));
  try {
    const result = await main.loadLeaf(path);
    return { result, warnings };
  } finally {
    console.warn = orig;
  }
}

test('loadLeaf: missing leaf is silent and returns {}', async () => {
  const { result, warnings } = await loadQuietly('./__no_such_leaf__/Nothing.js');
  strictEqual(Object.keys(result).length, 0);
  strictEqual(warnings.length, 0);
});

test('loadLeaf: existing leaf loads; broken leaves warn and return {}', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'simqc-leaf-'));
  try {
    const good = join(dir, 'good.mjs');
    const throwing = join(dir, 'throwing.mjs');
    const nested = join(dir, 'nested.mjs');
    const absent = join(dir, 'absent.mjs');
    writeFileSync(good, 'export const v = 1;\n');
    writeFileSync(throwing, 'null.x;\nexport const v = 1;\n');
    writeFileSync(nested, `import ${JSON.stringify('./does_not_exist.mjs')};\nexport const v = 1;\n`);

    const ok1 = await loadQuietly(pathToFileURL(good).href);
    strictEqual(ok1.result.v, 1);
    strictEqual(ok1.warnings.length, 0);

    const t = await loadQuietly(pathToFileURL(throwing).href);
    strictEqual(Object.keys(t.result).length, 0);
    strictEqual(t.warnings.length, 1, 'TypeError during evaluation is warned');

    const n = await loadQuietly(pathToFileURL(nested).href);
    strictEqual(Object.keys(n.result).length, 0);
    strictEqual(n.warnings.length, 1, 'nested missing import is warned');

    const a = await loadQuietly(pathToFileURL(absent).href);
    strictEqual(Object.keys(a.result).length, 0);
    strictEqual(a.warnings.length, 0, 'missing leaf file itself is silent');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
