// =============================================================================
// src/ai/OllamaStatus.js
// -----------------------------------------------------------------------------
// Discardable feature leaf: probes the local Ollama server and lists its
// installed models (GET /api/tags). Never throws: failures resolve to
// { online: false, models: [] }. `fetchImpl` is injectable for tests.
// Imported exclusively by _main.js. DOM-free; runs in bare Node.js.
// =============================================================================

const TAGS_ENDPOINT = 'http://localhost:11434/api/tags';
const PROBE_TIMEOUT_MS = 2500;

export class OllamaStatus {
  static DEFAULT_MODEL = 'qwen2.5:3b';

  static async probe({ fetchImpl = globalThis.fetch, timeoutMs = PROBE_TIMEOUT_MS } = {}) {
    if (typeof fetchImpl !== 'function') return { online: false, models: [], error: 'fetch is unavailable' };
    try {
      const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(timeoutMs) : undefined;
      const res = await fetchImpl(TAGS_ENDPOINT, { signal });
      if (!res.ok) return { online: false, models: [], error: `Ollama HTTP ${res.status}` };
      const body = await res.json();
      const list = Array.isArray(body?.models) ? body.models : [];
      const models = list.map((m) => (typeof m?.name === 'string' ? m.name : null)).filter(Boolean);
      return { online: true, models };
    } catch (err) {
      return { online: false, models: [], error: err?.message ?? String(err) };
    }
  }
}
