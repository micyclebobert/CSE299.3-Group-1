import { test } from 'node:test';
import { strictEqual, deepStrictEqual, throws } from 'assert';
import { parseChord, matchChord, formatChord, createKeyDispatcher, bindingBlocked } from '../../../src/ui/commands/_keybindings.js';
import { CommandRegistry } from '../../../src/ui/commands/CommandRegistry.js';

const key = (k, mods = {}, target = { tagName: 'DIV' }) => ({ key: k, target, preventDefault() { this.prevented = true; }, ...mods });

test('parseChord reads modifiers, aliases and bare symbols', () => {
  deepStrictEqual(parseChord('Ctrl+Shift+P'), { ctrl: true, shift: true, alt: false, key: 'p' });
  strictEqual(parseChord('Space').key, ' ');
  strictEqual(parseChord('Esc').key, 'escape');
  strictEqual(parseChord('+').key, '+');
  strictEqual(parseChord('Ctrl++').key, '+');
  throws(() => parseChord(''));
});

test('matchChord treats meta as ctrl and is strict for letters', () => {
  const undo = parseChord('Ctrl+Z');
  strictEqual(matchChord(undo, key('z', { ctrlKey: true })), true);
  strictEqual(matchChord(undo, key('Z', { metaKey: true })), true);
  strictEqual(matchChord(undo, key('Z', { ctrlKey: true, shiftKey: true })), false);
  strictEqual(matchChord(undo, key('z')), false);
  strictEqual(matchChord(parseChord('Ctrl+Shift+Z'), key('Z', { ctrlKey: true, shiftKey: true })), true);
});

test('shift is lenient for symbols and arrows but strict for F-keys', () => {
  strictEqual(matchChord(parseChord('+'), key('+', { shiftKey: true })), true);
  strictEqual(matchChord(parseChord('ArrowUp'), key('ArrowUp', { shiftKey: true })), true);
  strictEqual(matchChord(parseChord('F10'), key('F10', { shiftKey: true })), false);
  strictEqual(matchChord(parseChord('ArrowUp'), key('ArrowUp', { ctrlKey: true })), false);
  strictEqual(matchChord(parseChord('ArrowUp'), key('ArrowUp', { altKey: true })), false);
});

test('formatChord yields display text', () => {
  strictEqual(formatChord('ctrl+shift+p'), 'Ctrl+Shift+P');
  strictEqual(formatChord('Escape'), 'Esc');
  strictEqual(formatChord('ContextMenu'), 'Menu');
  strictEqual(formatChord('Delete'), 'Del');
});

test('bindingBlocked honours scope', () => {
  const input = key('a', {}, { tagName: 'INPUT' });
  const button = key('a', {}, { tagName: 'BUTTON' });
  strictEqual(bindingBlocked('default', input), true);
  strictEqual(bindingBlocked('global', input), false);
  strictEqual(bindingBlocked('default', button), false);
  strictEqual(bindingBlocked('strict', button), true);
});

test('dispatcher runs the matching enabled command and prevents default', () => {
  const reg = new CommandRegistry();
  const ran = [];
  reg.register({ id: 'a', keybinding: 'Ctrl+K', run: () => ran.push('a') });
  reg.register({ id: 'off', keybinding: 'Ctrl+J', when: () => false, run: () => ran.push('off') });
  reg.register({ id: 'esc', keybinding: 'Escape', preventDefault: false, scope: 'global', run: () => ran.push('esc') });
  const dispatch = createKeyDispatcher(reg);
  const ev = key('k', { ctrlKey: true });
  strictEqual(dispatch(ev), true);
  strictEqual(ev.prevented, true);
  strictEqual(dispatch(key('j', { ctrlKey: true })), false);
  strictEqual(dispatch(key('k', { ctrlKey: true }, { tagName: 'TEXTAREA' })), false);
  const escEv = key('Escape', {}, { tagName: 'INPUT' });
  strictEqual(dispatch(escEv), true);
  strictEqual(escEv.prevented, undefined);
  deepStrictEqual(ran, ['a', 'esc']);
});
