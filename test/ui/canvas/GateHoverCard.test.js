import { test } from 'node:test';
import { strictEqual, ok } from 'node:assert';
import { gateInfo } from '../../../src/gates/gateInfo.js';
import { GateHoverCard } from '../../../src/ui/canvas/GateHoverCard.js';

function fakeDoc() {
  const make = () => ({ style: {}, className: '', textContent: '', children: [], appendChild(c) { this.children.push(c); return c; } });
  return { createElement: make, body: make() };
}

function fakeTimers() {
  const pending = new Map();
  let next = 1;
  return {
    setTimer(fn) { pending.set(next, fn); return next++; },
    clearTimer(id) { pending.delete(id); },
    fire() { for (const [id, fn] of [...pending]) { pending.delete(id); fn(); } },
    count: () => pending.size,
  };
}

test('the card appears only after the delay and shows name, description and theta', () => {
  const timers = fakeTimers();
  const card = new GateHoverCard(fakeDoc(), { setTimer: timers.setTimer, clearTimer: timers.clearTimer, gateInfo });
  card.point({ name: 'Rx', thetaRad: 1 }, '0,0', 100, 50);
  strictEqual(card.visible, false);
  timers.fire();
  strictEqual(card.visible, true);
  ok(card.element.children[0].textContent.includes('Rotation about X'));
  ok(card.element.children[2].textContent.includes('1.000'));
  strictEqual(card.element.style.left, '114px');
});

test('moving to another gate or off a gate restarts or cancels the timer', () => {
  const timers = fakeTimers();
  const card = new GateHoverCard(fakeDoc(), { setTimer: timers.setTimer, clearTimer: timers.clearTimer });
  card.point({ name: 'H' }, '0,0', 0, 0);
  card.point({ name: 'X' }, '1,0', 0, 0);
  strictEqual(timers.count(), 1);
  card.point(null, null, 0, 0);
  strictEqual(timers.count(), 0);
  card.point({ name: 'X' }, '1,0', 0, 0);
  timers.fire();
  strictEqual(card.visible, true);
  card.point({ name: 'X' }, '1,0', 10, 10);
  strictEqual(card.element.style.left, '24px');
  card.hide();
  strictEqual(card.visible, false);
});

function sizedCard(timers, viewport) {
  const card = new GateHoverCard(fakeDoc(), { setTimer: timers.setTimer, clearTimer: timers.clearTimer, viewport: () => viewport });
  card.element.offsetWidth = 100;
  card.element.offsetHeight = 40;
  return card;
}

test('with an anchor the card sits below the gate box, not over it', () => {
  const timers = fakeTimers();
  const card = sizedCard(timers, { width: 800, height: 600 });
  card.point({ name: 'H' }, '0,0', 90, 90, { left: 50, top: 60, right: 100, bottom: 100 });
  timers.fire();
  strictEqual(card.element.style.left, '50px');
  ok(parseFloat(card.element.style.top) >= 100);
});

test('near the bottom edge the card flips above the gate; near the right edge it shifts left', () => {
  const timers = fakeTimers();
  const card = sizedCard(timers, { width: 400, height: 300 });
  card.point({ name: 'H' }, '0,0', 0, 0, { left: 380, top: 250, right: 420, bottom: 290 });
  timers.fire();
  ok(parseFloat(card.element.style.top) + 40 <= 250);
  ok(parseFloat(card.element.style.left) + 100 <= 400);
});

test('default timer bindings work unbound (regression: no Illegal invocation) and hide cancels', () => {
  const card = new GateHoverCard(fakeDoc(), { delayMs: 10000 });
  card.point({ name: 'H' }, '0,0', 0, 0);
  card.hide();
  strictEqual(card.visible, false);
});

test('the card shows the injected metadata title and summary', () => {
  const timers = fakeTimers();
  const injected = { H: { fullName: 'Injected Hadamard', summary: 'Injected summary.' } };
  const card = new GateHoverCard(fakeDoc(), { setTimer: timers.setTimer, clearTimer: timers.clearTimer, gateInfo: injected });
  card.point({ name: 'H' }, '0,0', 10, 10);
  timers.fire();
  ok(card.element.children[0].textContent.includes('Injected Hadamard'));
  strictEqual(card.element.children[1].textContent, 'Injected summary.');
});

test('the card shows effect lines, placement context and the interaction hint', () => {
  const timers = fakeTimers();
  const card = new GateHoverCard(fakeDoc(), { setTimer: timers.setTimer, clearTimer: timers.clearTimer, gateInfo });
  card.point({ name: 'X', target: 1, controls: [{ row: 0, on: true }] }, '2,1', 10, 10, null, { column: 2 });
  timers.fire();
  const [, , , lines, hint] = card.element.children;
  ok(lines.textContent.includes(gateInfo.X.onZero) && /Column 3/.test(lines.textContent) && lines.style.display === 'block');
  ok(hint.textContent.length > 0 && hint.style.display === 'block');
});

test('legends without lines or hint hide those rows', () => {
  const timers = fakeTimers();
  const card = new GateHoverCard(fakeDoc(), { setTimer: timers.setTimer, clearTimer: timers.clearTimer });
  card.point({ legend: { title: 'T', description: 'D', theta: null } }, 'k', 0, 0);
  timers.fire();
  strictEqual(card.element.children[3].style.display, 'none');
  strictEqual(card.element.children[4].style.display, 'none');
});
