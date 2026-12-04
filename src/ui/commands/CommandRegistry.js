// =============================================================================
// src/ui/commands/CommandRegistry.js
// -----------------------------------------------------------------------------
// Pure command table: register / run / isEnabled / list / search. No DOM.
// Command: { id, title, category, icon?, keybinding?, scope?, aliases?, hidden?, when?(ctx), run(ctx) }.
// aliases are extra ids that resolve to the command; hidden commands stay out of palette search.
// =============================================================================

import { commandChords, formatChord } from './_keybindings.js';

// Subsequence fuzzy score: 0 = no match; higher is better (prefix and word-start bonus).
export function fuzzyScore(query, text) {
  const q = String(query).toLowerCase().replace(/\s+/g, '');
  const t = String(text).toLowerCase();
  if (!q) return 1;
  let pos = 0;
  let score = 0;
  let streak = 0;
  for (const ch of q) {
    const at = t.indexOf(ch, pos);
    if (at < 0) return 0;
    const wordStart = at === 0 || /[\s:/_-]/.test(t[at - 1]);
    streak = at === pos ? streak + 1 : 0;
    score += 1 + streak + (wordStart ? 3 : 0) - Math.min(at - pos, 3) * 0.1;
    pos = at + 1;
  }
  if (t.startsWith(q)) score += 5;
  return Math.max(score, 0.01);
}

export class CommandRegistry {
  constructor() {
    this._commands = new Map();
    this._aliases = new Map();
  }

  _find(id) { return this._commands.get(id) ?? this._commands.get(this._aliases.get(id)); }

  register(command) {
    if (!command || typeof command.id !== 'string' || !command.id) throw new Error('Command needs an id');
    if (typeof command.run !== 'function') throw new Error(`Command ${command.id} needs run()`);
    if (this._commands.has(command.id)) throw new Error(`Duplicate command ${command.id}`);
    for (const alias of command.aliases ?? []) {
      if (this._commands.has(alias) || this._aliases.has(alias)) throw new Error(`Duplicate command ${alias}`);
      this._aliases.set(alias, command.id);
    }
    this._commands.set(command.id, { category: 'General', title: command.id, ...command });
    return this;
  }

  has(id) { return this._find(id) !== undefined; }

  get(id) { return this._find(id) ?? null; }

  list() { return [...this._commands.values()]; }

  isEnabled(id, ctx = {}) {
    const c = this._find(id);
    if (!c) return false;
    return typeof c.when === 'function' ? Boolean(c.when(ctx)) : true;
  }

  run(id, ctx = {}) {
    if (!this.isEnabled(id, ctx)) return false;
    this._find(id).run(ctx);
    return true;
  }

  // Display shortcut (first chord) for a command, or '' when unbound.
  shortcut(id) {
    const chords = commandChords(this._find(id));
    return chords.length ? formatChord(chords[0]) : '';
  }

  search(query, ctx = {}) {
    const scored = [];
    for (const c of this._commands.values()) {
      if (c.hidden) continue;
      const s = Math.max(fuzzyScore(query, c.title), fuzzyScore(query, `${c.category}: ${c.title}`) * 0.8);
      if (s > 0) scored.push({ c, s, enabled: this.isEnabled(c.id, ctx) });
    }
    scored.sort((a, b) => (b.enabled - a.enabled) || (b.s - a.s) || a.c.title.localeCompare(b.c.title));
    return scored.map((x) => x.c);
  }
}
