import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { unloadGuard } from '../../../src/ui/shell/unloadGuard.js';

function fakeWindow() {
  const listeners = new Map();
  return {
    listeners,
    addEventListener(type, fn) { listeners.set(type, fn); },
    removeEventListener(type, fn) { if (listeners.get(type) === fn) listeners.delete(type); },
  };
}
const beforeUnloadEvent = () => ({ defaultPrevented: false, returnValue: undefined, preventDefault() { this.defaultPrevented = true; } });

test('registers a beforeunload listener on the window', () => {
  const win = fakeWindow();
  unloadGuard(win, () => false);
  ok(win.listeners.has('beforeunload'));
});

test('does not interfere with unload when nothing is unsaved', () => {
  const win = fakeWindow();
  unloadGuard(win, () => false);
  const ev = beforeUnloadEvent();
  win.listeners.get('beforeunload')(ev);
  strictEqual(ev.defaultPrevented, false);
  strictEqual(ev.returnValue, undefined);
});

test('asks the browser to confirm when the circuit has unsaved changes', () => {
  const win = fakeWindow();
  unloadGuard(win, () => true);
  const ev = beforeUnloadEvent();
  win.listeners.get('beforeunload')(ev);
  strictEqual(ev.defaultPrevented, true);
  strictEqual(ev.returnValue, '');
});

test('checks the dirty state at unload time, not at registration', () => {
  const win = fakeWindow();
  let dirty = false;
  unloadGuard(win, () => dirty);
  dirty = true;
  const ev = beforeUnloadEvent();
  win.listeners.get('beforeunload')(ev);
  strictEqual(ev.defaultPrevented, true);
});

test('the returned disposer removes the listener', () => {
  const win = fakeWindow();
  const dispose = unloadGuard(win, () => true);
  dispose();
  strictEqual(win.listeners.has('beforeunload'), false);
});
