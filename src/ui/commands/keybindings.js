// =============================================================================
// src/ui/commands/keybindings.js
// -----------------------------------------------------------------------------
// Pure chord parsing/matching and the single keydown dispatcher. Chords look
// like "Ctrl+Shift+P"; "Ctrl" matches either ctrlKey or metaKey.
// =============================================================================

import { isEditableTarget } from '../shell/isEditableTarget.js';

const ALIASES = { esc: 'escape', del: 'delete', space: ' ', spacebar: ' ', return: 'enter', up: 'arrowup', down: 'arrowdown', left: 'arrowleft', right: 'arrowright' };
const MODS = { ctrl: 'ctrl', control: 'ctrl', cmd: 'ctrl', meta: 'ctrl', shift: 'shift', alt: 'alt', option: 'alt' };
const KEY_LABELS = { ' ': 'Space', escape: 'Esc', delete: 'Del', arrowup: 'Up', arrowdown: 'Down', arrowleft: 'Left', arrowright: 'Right', contextmenu: 'Menu' };

export function parseChord(text) {
  const raw = String(text).trim();
  const chord = { ctrl: false, shift: false, alt: false, key: '' };
  let rest = raw;
  for (;;) {
    const i = rest.indexOf('+');
    if (i <= 0 || i === rest.length - 1) break;
    const mod = MODS[rest.slice(0, i).trim().toLowerCase()];
    if (!mod) break;
    chord[mod] = true;
    rest = rest.slice(i + 1);
  }
  const key = rest.trim().toLowerCase();
  chord.key = ALIASES[key] ?? key;
  if (!chord.key && raw !== ' ') throw new Error(`Invalid chord "${text}"`);
  return chord;
}

// Shift is strict for letters/digits/F-keys (Ctrl+Z vs Ctrl+Shift+Z); lenient for symbols and named keys.
const shiftIsStrict = (chord) => chord.shift || /^([a-z0-9]|f\d+)$/.test(chord.key);

export function matchChord(chord, ev) {
  if (!ev || typeof ev.key !== 'string') return false;
  if (String(ev.key).toLowerCase() !== chord.key) return false;
  if ((ev.ctrlKey === true || ev.metaKey === true) !== chord.ctrl) return false;
  if ((ev.altKey === true) !== chord.alt) return false;
  if (shiftIsStrict(chord) && (ev.shiftKey === true) !== chord.shift) return false;
  return true;
}

export function formatChord(text) {
  const c = parseChord(text);
  const key = KEY_LABELS[c.key] ?? (c.key.length === 1 ? c.key.toUpperCase() : c.key.replace(/^./, (s) => s.toUpperCase()));
  return [c.ctrl ? 'Ctrl' : '', c.shift ? 'Shift' : '', c.alt ? 'Alt' : '', key].filter(Boolean).join('+');
}

export function commandChords(command) {
  const kb = command && command.keybinding;
  if (!kb) return [];
  return Array.isArray(kb) ? kb : [kb];
}

// scope: 'default' (blocked in text fields/dialogs), 'strict' (also blocked on buttons), 'global' (never blocked).
export function bindingBlocked(scope, ev) {
  if (scope === 'global') return false;
  return isEditableTarget(ev, { includeButtons: scope === 'strict' });
}

export function createKeyDispatcher(registry, getContext = () => ({})) {
  return function onKeyDown(ev) {
    if (ev.defaultPrevented) return false;
    for (const command of registry.list()) {
      for (const text of commandChords(command)) {
        if (!matchChord(parseChord(text), ev)) continue;
        if (bindingBlocked(command.scope ?? 'default', ev)) continue;
        const ctx = getContext(ev);
        if (!registry.isEnabled(command.id, ctx)) continue;
        if (command.preventDefault !== false && typeof ev.preventDefault === 'function') ev.preventDefault();
        registry.run(command.id, ctx);
        return true;
      }
    }
    return false;
  };
}

export const keybindings = Object.freeze({
  parseChord,
  matchChord,
  formatChord,
  commandChords,
  bindingBlocked,
  createKeyDispatcher,
});
