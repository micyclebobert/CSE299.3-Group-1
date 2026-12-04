// =============================================================================
// src/ui/learn/shortcutGroups.js
// -----------------------------------------------------------------------------
// Pure: keyboard shortcut sheet generated from the CommandRegistry, so it can
// never drift from the real bindings. Groups by command category.
// =============================================================================

import { commandChords, formatChord } from '../commands/keybindings.js';

export function shortcutGroups(registry) {
  const groups = new Map();
  for (const command of registry.list()) {
    const chords = commandChords(command);
    if (chords.length === 0) continue;
    if (!groups.has(command.category)) groups.set(command.category, []);
    groups.get(command.category).push({ id: command.id, title: command.title.startsWith(`${command.category}: `) ? command.title.slice(command.category.length + 2) : command.title, keys: chords.map(formatChord).join(' / ') });
  }
  return [...groups.entries()]
    .map(([category, items]) => ({ category, items: items.sort((a, b) => a.title.localeCompare(b.title)) }))
    .sort((a, b) => a.category.localeCompare(b.category));
}
