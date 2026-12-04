import { test } from 'node:test';
import { strictEqual, ok, throws } from 'assert';
import * as main from '../src/main.js';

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
