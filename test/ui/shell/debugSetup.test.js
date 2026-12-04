import { test } from 'node:test';
import { strictEqual, ok, deepStrictEqual } from 'assert';
import { debugSetup } from '../../../src/ui/shell/debugSetup.js';

function fakeSidebar() {
  const views = [];
  return { views, register: (v) => { views.push(v.id); } };
}
const noDoc = { getElementById: () => null, createElement: () => ({}) };

test('debugSetup registers nothing and returns null without a debugger', () => {
  const sidebar = fakeSidebar();
  const app = { hasDebugger: () => false, onRender: () => { throw new Error('must not subscribe'); } };
  strictEqual(debugSetup(app, { registry: {}, storage: null, doc: noDoc, sidebar }), null);
  deepStrictEqual(sidebar.views, []);
});

test('debugSetup tolerates an app without hasDebugger', () => {
  const sidebar = fakeSidebar();
  strictEqual(debugSetup({}, { registry: {}, storage: null, doc: noDoc, sidebar }), null);
  deepStrictEqual(sidebar.views, []);
});

test('debugSetup registers the Run & Debug view when the debugger is present', () => {
  const sidebar = fakeSidebar();
  const renders = [];
  const app = {
    hasDebugger: () => true, onRender: (fn) => renders.push(fn), documentEpoch: 0, currentCircuit: null,
    serialize: () => '{}', getBreakpointState: () => null, exportBreakpointState: () => null,
  };
  const setup = debugSetup(app, { registry: {}, storage: { getItem: () => null, setItem() {} }, doc: noDoc, sidebar });
  ok(setup);
  deepStrictEqual(sidebar.views, ['debug']);
  strictEqual(renders.length, 1);
  strictEqual(setup.breakpoints, null);
});
