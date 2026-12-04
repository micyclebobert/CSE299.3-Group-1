// =============================================================================
// src/ui/panel/OutputLog.js
// -----------------------------------------------------------------------------
// Pure message log behind the Output tab: timestamped entries, capped length,
// change listeners. classifyStatus() decides which messages are errors (those
// alone also raise a brief toast). No DOM.
// =============================================================================

export const OUTPUT_LIMIT = 500;
const ERROR_PATTERN = /\b(fail(?:ed|ure|s)?|invalid|cannot|can't|error|unavailable|exceed(?:s|ed)?|unable|not found|unknown|conflict|denied|rejected)\b/i;

export function classifyStatus(message) {
  return ERROR_PATTERN.test(String(message)) ? 'error' : 'info';
}

export function formatTime(date) {
  const two = (v) => String(v).padStart(2, '0');
  return `${two(date.getHours())}:${two(date.getMinutes())}:${two(date.getSeconds())}`;
}

export class OutputLog {
  constructor(now = () => new Date(), limit = OUTPUT_LIMIT) {
    this._now = now;
    this._limit = limit;
    this._entries = [];
    this._listeners = [];
  }

  get entries() { return [...this._entries]; }

  append(message, level = classifyStatus(message)) {
    const entry = { time: formatTime(this._now()), level, message: String(message) };
    this._entries.push(entry);
    if (this._entries.length > this._limit) this._entries.splice(0, this._entries.length - this._limit);
    for (const cb of this._listeners) cb(entry);
    return entry;
  }

  clear() {
    this._entries = [];
    for (const cb of this._listeners) cb(null);
  }

  // Listener receives the new entry, or null after clear().
  onChange(cb) { this._listeners.push(cb); }
}
