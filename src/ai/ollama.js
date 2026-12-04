// =============================================================================
// src/ai/ollama.js
// -----------------------------------------------------------------------------
// Shared Ollama client helpers for the ai/ discardable leaf.
// Pure JS; runs in bare Node.js and browsers. No DOM.
//
// Exported:
//   DEFAULT_MODEL, FALLBACK_MODEL, DEFAULT_NUM_CTX,
//   OLLAMA_BASE, OLLAMA_CHAT_ENDPOINT, OLLAMA_TAGS_ENDPOINT,
//   OLLAMA_TIMEOUT_MS, checkOllamaHealth, listOllamaModels, selectModel,
//   callOllami
// =============================================================================

export const DEFAULT_MODEL = 'qwen2.5:3b';
export const FALLBACK_MODEL = 'qwen2.5:0.5b';
export const DEFAULT_NUM_CTX = 4096;
export const OLLAMA_BASE = 'http://localhost:11434';
export const OLLAMA_CHAT_ENDPOINT = `${OLLAMA_BASE}/api/chat`;
export const OLLAMA_TAGS_ENDPOINT = `${OLLAMA_BASE}/api/tags`;
export const OLLAMA_TIMEOUT_MS = 120000;

/**
 * Check whether Ollama is reachable via the /api/tags endpoint.
 * Resolves true when Ollama responds OK; false on any failure.
 * Never throws.
 *
 * @param {object} [options]
 * @param {number} [options.timeoutMs=5000]
 * @returns {Promise<boolean>}
 */
export async function checkOllamaHealth(options = {}) {
  const timeoutMs = options.timeoutMs || 5000;
  let controller;
  let signal;
  if (typeof AbortController !== 'undefined') {
    controller = new AbortController();
    signal = controller.signal;
    setTimeout(() => controller.abort(), timeoutMs);
  }
  try {
    const res = await fetch(OLLAMA_TAGS_ENDPOINT, { signal });
    return Boolean(res && res.ok);
  } catch {
    return false;
  }
}

/**
 * Return the list of model names currently available in Ollama.
 * Resolves to an empty array when Ollama is unreachable or the payload is
 * malformed. Never throws.
 *
 * @returns {Promise<string[]>}
 */
export async function listOllamaModels() {
  try {
    const res = await fetch(OLLAMA_TAGS_ENDPOINT);
    if (!res.ok) return [];
    const body = await res.json();
    if (!body || !Array.isArray(body.models)) return [];
    return body.models
      .map((m) => m && m.name)
      .filter((n) => typeof n === 'string' && n.length > 0);
  } catch {
    return [];
  }
}

/**
 * Select the first available model from a preference list against the models
 * actually reported by Ollama. Falls back to the first preference when Ollama
 * is unreachable or reports no models.
 *
 * @param {string[]} preferences - ordered model name preferences
 * @param {object} [options]
 * @param {boolean} [options.healthCheck=true] - whether to probe Ollama first
 * @returns {Promise<string>} the selected model name
 */
export async function selectModel(preferences, options = {}) {
  const doHealthCheck = options.healthCheck !== false;
  const available = doHealthCheck ? await listOllamaModels() : [];
  for (const pref of preferences) {
    if (available.length === 0) return pref;
    if (available.includes(pref)) return pref;
  }
  return preferences[0];
}

/**
 * Call Ollama chat API and return the assistant's message content.
 * Throws on network or parse failure so the caller can fall back.
 *
 * @param {string} prompt
 * @param {object} [options]
 * @param {string} [options.model]
 * @param {boolean} [options.stream=false] - when true, reads the NDJSON stream
 * @param {function} [options.onChunk] - called per streaming content chunk
 * @returns {Promise<string>}
 */
export async function callOllami(prompt, options = {}) {
  const model = options.model || DEFAULT_MODEL;
  const numCtx = options.num_ctx !== undefined ? options.num_ctx : DEFAULT_NUM_CTX;
  const stream = options.stream === true;
  const onChunk = typeof options.onChunk === 'function' ? options.onChunk : null;
  const res = await fetch(OLLAMA_CHAT_ENDPOINT, {
    method: 'POST',
    signal: typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(OLLAMA_TIMEOUT_MS) : undefined,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: prompt }],
      stream,
      options: { num_ctx: numCtx },
    }),
  });
  if (!res.ok) {
    throw new Error(`Ollama HTTP ${res.status}`);
  }
  if (!stream || typeof res.body === 'undefined' || res.body === null) {
    let body;
    try {
      body = await res.json();
    } catch {
      throw new Error('Ollama returned malformed response');
    }
    if (!body || !body.message || typeof body.message.content !== 'string') {
      throw new Error('Ollama returned malformed response');
    }
    return body.message.content;
  }
  // Streaming mode: read NDJSON chunks from the response body.
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullContent = '';
  try {
    let done = false;
    while (!done) {
      const { done: readDone, value } = await reader.read();
      if (readDone) break;
      buffer += decoder.decode(value, { stream: true });
      let nl;
      while ((nl = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, nl);
        buffer = buffer.slice(nl + 1);
        const trimmed = line.trim();
        if (trimmed.length === 0) continue;
        let parsed;
        try {
          parsed = JSON.parse(trimmed);
        } catch {
          continue;
        }
        if (parsed === null || typeof parsed !== 'object') continue;
        throwOnStreamError(parsed);
        if (parsed.done === true) {
          done = true;
          break;
        }
        const chunk = parsed.message && parsed.message.content;
        if (typeof chunk === 'string') {
          fullContent += chunk;
          if (onChunk) onChunk(chunk);
        }
      }
    }
    // Flush any remaining buffered line (e.g. no trailing newline).
    const remaining = buffer.trim();
    if (remaining.length > 0) {
      let parsed;
      try {
        parsed = JSON.parse(remaining);
      } catch {
        parsed = null;
      }
      if (parsed && typeof parsed === 'object') throwOnStreamError(parsed);
      if (parsed && parsed.done !== true) {
        const chunk = parsed.message && parsed.message.content;
        if (typeof chunk === 'string') {
          fullContent += chunk;
          if (onChunk) onChunk(chunk);
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
  return fullContent;
}

function throwOnStreamError(parsed) {
  if (!parsed.error) return;
  const detail = typeof parsed.error === 'string' ? parsed.error : JSON.stringify(parsed.error);
  throw new Error('Ollama stream error: ' + detail);
}

export const ollama = Object.freeze({
  DEFAULT_MODEL,
  FALLBACK_MODEL,
  DEFAULT_NUM_CTX,
  OLLAMA_BASE,
  OLLAMA_CHAT_ENDPOINT,
  OLLAMA_TAGS_ENDPOINT,
  OLLAMA_TIMEOUT_MS,
  checkOllamaHealth,
  listOllamaModels,
  selectModel,
  callOllami,
});
