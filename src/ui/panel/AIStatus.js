// =============================================================================
// src/ui/panel/AIStatus.js
// -----------------------------------------------------------------------------
// Model of the AI connection: absent (no ai/ leaf), unknown, checking, online
// or offline, plus the installed models and the chosen one. `ollama` is the
// injected probe object ({ probe() -> {online, models}, DEFAULT_MODEL }), or
// null when the leaf is not installed. The model choice persists in storage.
// =============================================================================

import { STORAGE_KEYS } from '../shell/_storageKeys.js';

const STORAGE_KEY = STORAGE_KEYS.aiModel;
const FALLBACK_MODEL = 'qwen2.5:3b';

export class AIStatus {
  constructor(ollama, { storage = null, onChange = () => {} } = {}) {
    this._ollama = ollama && typeof ollama.probe === 'function' ? ollama : null;
    this._storage = storage;
    this._onChange = onChange;
    this._state = this._ollama ? 'unknown' : 'absent';
    this._models = [];
    this._chosen = this._read();
    this._pending = null;
  }

  _read() {
    try { return this._storage?.getItem(STORAGE_KEY) || ''; } catch { return ''; }
  }

  get state() { return this._state; }
  get installed() { return this._ollama !== null; }
  get online() { return this._state === 'online'; }
  get models() { return [...this._models]; }
  get defaultModel() { return this._ollama?.DEFAULT_MODEL ?? FALLBACK_MODEL; }

  // The chosen model, else the default if installed, else the first installed one.
  getModel() {
    if (this._models.length === 0) return this._chosen || this.defaultModel;
    if (this._chosen && this._models.includes(this._chosen)) return this._chosen;
    return this._models.includes(this.defaultModel) ? this.defaultModel : this._models[0];
  }

  setModel(model) {
    if (typeof model !== 'string' || !model) return;
    this._chosen = model;
    try { this._storage?.setItem(STORAGE_KEY, model); } catch { /* storage may be unavailable */ }
    this._onChange();
  }

  // Probes Ollama; concurrent calls share one request.
  refresh() {
    if (!this._ollama) return Promise.resolve(this._state);
    if (this._pending) return this._pending;
    this._state = 'checking';
    this._onChange();
    this._pending = this._ollama.probe().then((r) => {
      this._state = r && r.online ? 'online' : 'offline';
      this._models = r && Array.isArray(r.models) ? r.models : [];
    }, () => {
      this._state = 'offline';
      this._models = [];
    }).then(() => {
      this._pending = null;
      this._onChange();
      return this._state;
    });
    return this._pending;
  }

  label() {
    if (this._state === 'absent') return 'AI: not installed';
    if (this._state === 'online') return `AI: online (${this.getModel()})`;
    if (this._state === 'checking') return 'AI: checking…';
    if (this._state === 'offline') return 'AI: offline';
    return 'AI: not checked';
  }

  title() {
    if (this._state === 'absent') return 'The ai/ module is not installed';
    if (this._state === 'offline') return 'Ollama is not reachable at localhost:11434. Click to check again.';
    return 'Click to check the Ollama connection again';
  }
}
