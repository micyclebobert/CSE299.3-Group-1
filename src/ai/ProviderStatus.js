// =============================================================================
// src/ai/ProviderStatus.js
// -----------------------------------------------------------------------------
// Discardable feature leaf: probes the local Ollama server or an OpenAI-compatible
// provider and lists its models (Ollama GET /api/tags, OpenAI GET /models).
// Never throws: failures resolve to { online: false, models: [] }. `fetchImpl` is injectable for tests.
// Imported exclusively by _main.js. DOM-free; runs in bare Node.js.
// =============================================================================

import { isOpenAI, modelsUrl, authHeaders, parseModelList } from './_provider.js';

const PROBE_TIMEOUT_MS = 2500;

export class ProviderStatus {
  static DEFAULT_MODEL = 'qwen2.5:3b';

  static async probe({ provider, fetchImpl = globalThis.fetch, timeoutMs = PROBE_TIMEOUT_MS } = {}) {
    if (typeof fetchImpl !== 'function') return { online: false, models: [], error: 'fetch is unavailable' };
    try {
      const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(timeoutMs) : undefined;
      const res = await fetchImpl(modelsUrl(provider), { signal, headers: authHeaders(provider) });
      if (!res.ok) return { online: false, models: [], error: `${isOpenAI(provider) ? 'Provider' : 'Ollama'} HTTP ${res.status}` };
      const body = await res.json();
      const models = parseModelList(provider, body);
      return { online: true, models };
    } catch (err) {
      return { online: false, models: [], error: err?.message ?? String(err) };
    }
  }
}
