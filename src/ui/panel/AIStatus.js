// =============================================================================
// src/ui/panel/AIStatus.js
// -----------------------------------------------------------------------------
// Model of the AI connection: the provider list (built-in Ollama plus custom
// OpenAI-compatible ones), the active provider, its state (absent, unknown,
// checking, online, offline), its models and the chosen model per provider.
// `providerStatus` is the injected status object ({ probe({ provider }) ->
// {online, models}, DEFAULT_MODEL }), or null when the ai/ leaf is absent.
// Everything persists in the injected storage.
// =============================================================================

import {
  OLLAMA_PROVIDER, buildProvider, readCustomProviders, writeCustomProviders, readActiveId, writeActiveId, readModelChoices, writeModelChoices,
} from './_providerStore.js';

const FALLBACK_MODEL = 'qwen2.5:3b';

export class AIStatus {
  constructor(providerStatus, { storage = null, onChange = () => {} } = {}) {
    this._status = providerStatus && typeof providerStatus.probe === 'function' ? providerStatus : null;
    this._storage = storage;
    this._onChange = onChange;
    this._state = this._status ? 'unknown' : 'absent';
    this._models = [];
    this._custom = readCustomProviders(storage);
    this._choices = readModelChoices(storage);
    const saved = readActiveId(storage);
    this._activeId = this._custom.some((p) => p.id === saved) ? saved : OLLAMA_PROVIDER.id;
    this._pending = null;
    this._seq = 0;
  }

  get state() { return this._state; }
  get installed() { return this._status !== null; }
  get online() { return this._state === 'online'; }
  get ready() { return this._state === 'online' && this._models.length > 0; }
  get models() { return [...this._models]; }
  get providers() { return [OLLAMA_PROVIDER, ...this._custom].map((p) => ({ ...p })); }
  get provider() { return { ...(this._custom.find((p) => p.id === this._activeId) ?? OLLAMA_PROVIDER) }; }
  get defaultModel() { return this.provider.kind === 'ollama' ? (this._status?.DEFAULT_MODEL ?? FALLBACK_MODEL) : ''; }

  // Compact fingerprint of everything the views render; equal strings mean no repaint is needed.
  signature() {
    return JSON.stringify([this._state, this._activeId, this._custom.map((p) => [p.id, p.name]), this._models, this.getModel()]);
  }

  // The chosen model, else the default if listed, else the first listed one.
  getModel() {
    const chosen = this._choices[this._activeId] || '';
    if (this._models.length === 0) return chosen || this.defaultModel;
    if (chosen && this._models.includes(chosen)) return chosen;
    return this._models.includes(this.defaultModel) ? this.defaultModel : this._models[0];
  }

  setModel(model) {
    if (typeof model !== 'string' || !model) return;
    this._choices[this._activeId] = model;
    writeModelChoices(this._storage, this._choices);
    this._onChange();
  }

  setProvider(id) {
    if (id === this._activeId || (id !== OLLAMA_PROVIDER.id && !this._custom.some((p) => p.id === id))) return Promise.resolve(this._state);
    this._activeId = id;
    writeActiveId(this._storage, id);
    return this._reset();
  }

  // -> { ok: true, id } | { ok: false, error }. The new provider becomes active.
  addProvider(input) {
    const built = buildProvider(input ?? {}, this.providers);
    if (!built.ok) return built;
    this._custom.push(built.provider);
    writeCustomProviders(this._storage, this._custom);
    this._activeId = built.provider.id;
    writeActiveId(this._storage, this._activeId);
    this._reset();
    return { ok: true, id: built.provider.id };
  }

  removeProvider(id) {
    const index = this._custom.findIndex((p) => p.id === id);
    if (index < 0) return false;
    this._custom.splice(index, 1);
    writeCustomProviders(this._storage, this._custom);
    delete this._choices[id];
    writeModelChoices(this._storage, this._choices);
    if (this._activeId === id) {
      this._activeId = OLLAMA_PROVIDER.id;
      writeActiveId(this._storage, this._activeId);
      this._reset();
    } else {
      this._onChange();
    }
    return true;
  }

  // Forgets the previous provider's models and probes the new active one.
  _reset() {
    this._models = [];
    this._pending = null;
    this._seq += 1;
    if (this._status) this._state = 'unknown';
    this._onChange();
    return this.refresh();
  }

  // Probes the active provider; concurrent calls share one request, and a result for a provider
  // that is no longer active is ignored.
  refresh() {
    if (!this._status) return Promise.resolve(this._state);
    if (this._pending) return this._pending;
    const seq = this._seq;
    const { kind, baseUrl, apiKey } = this.provider;
    this._state = 'checking';
    this._onChange();
    const pending = Promise.resolve().then(() => this._status.probe({ provider: { kind, baseUrl, apiKey } })).then((r) => ({
      state: r && r.online ? 'online' : 'offline',
      models: r && Array.isArray(r.models) ? r.models : [],
    }), () => ({ state: 'offline', models: [] })).then((result) => {
      if (seq !== this._seq) return this._state;
      this._pending = null;
      this._state = result.state;
      this._models = result.models;
      this._onChange();
      return this._state;
    });
    this._pending = pending;
    return pending;
  }

  label() {
    if (this._state === 'absent') return 'AI: not installed';
    if (this._state === 'online') return this._models.length ? `AI: online (${this.getModel()})` : 'AI: no models';
    if (this._state === 'checking') return 'AI: checking…';
    if (this._state === 'offline') return 'AI: offline';
    return 'AI: not checked';
  }

  title() {
    if (this._state === 'absent') return 'The ai/ module is not installed';
    const p = this.provider;
    if (p.kind === 'ollama') {
      if (this._state === 'offline') return `Ollama is not reachable at ${p.baseUrl}. Click to check again.`;
      return `Ollama at ${p.baseUrl}. Click to check the connection again.`;
    }
    if (this._state === 'offline') return `${p.name} (${p.baseUrl}) is not reachable or rejected the request. Click to check again.`;
    return `${p.name} (${p.baseUrl}). Click to check the connection again.`;
  }
}
