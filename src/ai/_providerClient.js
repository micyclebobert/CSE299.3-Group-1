// =============================================================================
// src/ai/_providerClient.js
// -----------------------------------------------------------------------------
// Shared client helpers (Ollama or an OpenAI-compatible provider) for the ai/
// discardable leaf.
// Pure JS; runs in bare Node.js and browsers. No DOM.
//
// Exported:
//   DEFAULT_MODEL, FALLBACK_MODEL, DEFAULT_NUM_CTX,
//   OLLAMA_BASE, OLLAMA_CHAT_ENDPOINT, OLLAMA_TAGS_ENDPOINT,
//   PROVIDER_TIMEOUT_MS, checkProviderHealth, listProviderModels, selectModel,
//   callProvider, healthErrorMessage, modelCandidates
// =============================================================================

import {
  normalizeProvider,
  isOpenAI,
  modelsUrl,
  chatUrl,
  authHeaders,
  parseModelList,
  chatBody,
  chatContent,
  parseStreamLine,
} from './_provider.js';

export const DEFAULT_MODEL = 'qwen2.5:3b';
export const FALLBACK_MODEL = 'qwen2.5:0.5b';
export const DEFAULT_NUM_CTX = 4096;
export const OLLAMA_BASE = 'http://localhost:11434';
export const OLLAMA_CHAT_ENDPOINT = `${OLLAMA_BASE}/api/chat`;
export const OLLAMA_TAGS_ENDPOINT = `${OLLAMA_BASE}/api/tags`;
export const PROVIDER_TIMEOUT_MS = 120000;

/**
 * Check whether the provider is reachable via its models endpoint.
 * Resolves true when it responds OK; false on any failure. Never throws.
 *
 * @param {object} [options]
 * @param {object} [options.provider] - { kind, baseUrl, apiKey? }; default Ollama
 * @param {number} [options.timeoutMs=5000]
 * @returns {Promise<boolean>}
 */
export async function checkProviderHealth(options = {}) {
  const timeoutMs = options.timeoutMs || 5000;
  let controller;
  let signal;
  if (typeof AbortController !== 'undefined') {
    controller = new AbortController();
    signal = controller.signal;
    setTimeout(() => controller.abort(), timeoutMs);
  }
  try {
    const res = await fetch(modelsUrl(options.provider), { signal, headers: authHeaders(options.provider) });
    return Boolean(res && res.ok);
  } catch {
    return false;
  }
}

/**
 * Return the model names available on the provider. Resolves to an empty
 * array when unreachable or the payload is malformed. Never throws.
 *
 * @param {object} [provider] - { kind, baseUrl, apiKey? }; default Ollama
 * @returns {Promise<string[]>}
 */
export async function listProviderModels(provider) {
  try {
    const res = await fetch(modelsUrl(provider), { headers: authHeaders(provider) });
    if (!res.ok) return [];
    return parseModelList(provider, await res.json());
  } catch {
    return [];
  }
}

/**
 * Select the first available model from a preference list against the models
 * reported by the provider. Falls back to the first preference when the
 * provider is unreachable or reports no models.
 *
 * @param {string[]} preferences - ordered model name preferences
 * @param {object} [options]
 * @param {boolean} [options.healthCheck=true] - whether to probe the provider first
 * @param {object} [options.provider]
 * @returns {Promise<string>} the selected model name
 */
export async function selectModel(preferences, options = {}) {
  const doHealthCheck = options.healthCheck !== false;
  const available = doHealthCheck ? await listProviderModels(options.provider) : [];
  for (const pref of preferences) {
    if (available.length === 0) return pref;
    if (available.includes(pref)) return pref;
  }
  return preferences[0];
}

/**
 * Call the provider's chat API and return the assistant's message content.
 * Throws on network or parse failure so the caller can fall back.
 *
 * @param {string} prompt
 * @param {object} [options]
 * @param {object} [options.provider] - { kind, baseUrl, apiKey? }; default Ollama
 * @param {string} [options.model]
 * @param {boolean} [options.stream=false] - when true, reads the NDJSON (Ollama) or SSE (OpenAI) stream
 * @param {function} [options.onChunk] - called per streaming content chunk
 * @param {string} [options.system] - system message
 * @param {number} [options.temperature]
 * @param {number} [options.seed] - integer sampling seed
 * @param {boolean} [options.json] - constrain output to JSON; dropped automatically
 *   (one retry) when the provider rejects it with HTTP 400/422
 * @returns {Promise<string>}
 */
export async function callProvider(prompt, options = {}) {
  const provider = normalizeProvider(options.provider);
  const label = isOpenAI(provider) ? 'Provider' : 'Ollama';
  const model = options.model || DEFAULT_MODEL;
  const numCtx = options.num_ctx !== undefined ? options.num_ctx : DEFAULT_NUM_CTX;
  const stream = options.stream === true;
  const onChunk = typeof options.onChunk === 'function' ? options.onChunk : null;
  const extras = { system: options.system, temperature: options.temperature, seed: options.seed, json: options.json === true };
  const post = (ex) => fetch(chatUrl(provider), {
    method: 'POST',
    signal: typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(PROVIDER_TIMEOUT_MS) : undefined,
    headers: { 'Content-Type': 'application/json', ...authHeaders(provider) },
    body: JSON.stringify(chatBody(provider, model, prompt, stream, numCtx, ex)),
  });
  let res = await post(extras);
  if (extras.json && (res.status === 400 || res.status === 422)) {
    res = await post({ ...extras, json: false });
  }
  if (!res.ok) {
    throw new Error(`${label} HTTP ${res.status}`);
  }
  if (!stream || typeof res.body === 'undefined' || res.body === null) {
    let body;
    try {
      body = await res.json();
    } catch {
      throw new Error(`${label} returned malformed response`);
    }
    const content = chatContent(provider, body);
    if (content === null) throw new Error(`${label} returned malformed response`);
    return content;
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullContent = '';
  let finished = false;
  const handleLine = (line) => {
    const parsed = parseStreamLine(provider, line);
    if (parsed === null) return;
    if (parsed.done) {
      finished = true;
      return;
    }
    if (parsed.chunk !== null) {
      fullContent += parsed.chunk;
      if (onChunk) onChunk(parsed.chunk);
    }
  };
  try {
    while (!finished) {
      const { done: readDone, value } = await reader.read();
      if (readDone) break;
      buffer += decoder.decode(value, { stream: true });
      let nl;
      while (!finished && (nl = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, nl);
        buffer = buffer.slice(nl + 1);
        handleLine(line);
      }
    }
    // Flush any remaining buffered line (e.g. no trailing newline).
    if (!finished) handleLine(buffer);
  } finally {
    reader.releaseLock();
  }
  return fullContent;
}

/**
 * Actionable message for a failed provider health check.
 *
 * @param {object} [provider]
 * @returns {string}
 */
export function healthErrorMessage(provider) {
  const p = normalizeProvider(provider);
  if (p.kind === 'openai') return `AI provider unavailable: health check failed. Is ${p.baseUrl} reachable?`;
  return 'Ollama unavailable: health check failed. Is Ollama running on localhost:11434?';
}

/**
 * Ordered, de-duplicated models to try. The small fallback model only applies
 * to Ollama; OpenAI-compatible providers try just the requested model.
 *
 * @param {object} [provider]
 * @param {string} model
 * @returns {string[]}
 */
export function modelCandidates(provider, model) {
  if (isOpenAI(provider) || model === FALLBACK_MODEL) return [model];
  return [model, FALLBACK_MODEL];
}
