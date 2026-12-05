// =============================================================================
// src/ai/_provider.js
// -----------------------------------------------------------------------------
// Provider abstraction for the ai/ discardable leaf: local Ollama or any
// OpenAI-compatible API. Pure functions only; no I/O, no DOM.
//
// Provider config: { kind: 'ollama' | 'openai', baseUrl: string, apiKey?: string }
//
// Exported:
//   DEFAULT_PROVIDER, normalizeProvider, isOpenAI, modelsUrl, chatUrl,
//   authHeaders, parseModelList, chatBody, chatContent, parseStreamLine
// =============================================================================

export const DEFAULT_PROVIDER = Object.freeze({ kind: 'ollama', baseUrl: 'http://localhost:11434' });

export function normalizeProvider(provider) {
  if (!provider || typeof provider !== 'object') return DEFAULT_PROVIDER;
  const kind = provider.kind === 'openai' ? 'openai' : 'ollama';
  const raw = typeof provider.baseUrl === 'string' ? provider.baseUrl.trim() : '';
  const baseUrl = raw.replace(/\/+$/, '') || DEFAULT_PROVIDER.baseUrl;
  const out = { kind, baseUrl };
  if (typeof provider.apiKey === 'string' && provider.apiKey.length > 0) out.apiKey = provider.apiKey;
  return out;
}

export function isOpenAI(provider) {
  return normalizeProvider(provider).kind === 'openai';
}

export function modelsUrl(provider) {
  const p = normalizeProvider(provider);
  return p.kind === 'openai' ? `${p.baseUrl}/models` : `${p.baseUrl}/api/tags`;
}

export function chatUrl(provider) {
  const p = normalizeProvider(provider);
  return p.kind === 'openai' ? `${p.baseUrl}/chat/completions` : `${p.baseUrl}/api/chat`;
}

export function authHeaders(provider) {
  const p = normalizeProvider(provider);
  return p.apiKey ? { Authorization: `Bearer ${p.apiKey}` } : {};
}

export function parseModelList(provider, body) {
  const p = normalizeProvider(provider);
  const list = p.kind === 'openai' ? body && body.data : body && body.models;
  if (!Array.isArray(list)) return [];
  const key = p.kind === 'openai' ? 'id' : 'name';
  return list.map((m) => m && m[key]).filter((n) => typeof n === 'string' && n.length > 0);
}

// extras: { system?: string, temperature?: number, seed?: integer, json?: boolean }
// json asks the provider to constrain output to a JSON object (Ollama
// `format: "json"`, OpenAI `response_format: json_object`).
export function chatBody(provider, model, prompt, stream, numCtx, extras = {}) {
  const p = normalizeProvider(provider);
  const messages = [];
  if (typeof extras.system === 'string' && extras.system.length > 0) {
    messages.push({ role: 'system', content: extras.system });
  }
  messages.push({ role: 'user', content: prompt });
  const body = { model, messages, stream };
  const hasTemp = typeof extras.temperature === 'number';
  const hasSeed = Number.isInteger(extras.seed);
  if (p.kind === 'ollama') {
    body.options = { num_ctx: numCtx };
    if (hasTemp) body.options.temperature = extras.temperature;
    if (hasSeed) body.options.seed = extras.seed;
    if (extras.json === true) body.format = 'json';
  } else {
    if (hasTemp) body.temperature = extras.temperature;
    if (hasSeed) body.seed = extras.seed;
    if (extras.json === true) body.response_format = { type: 'json_object' };
  }
  return body;
}

// Returns the assistant text of a non-streaming response, or null if malformed.
export function chatContent(provider, body) {
  const p = normalizeProvider(provider);
  const content = p.kind === 'openai'
    ? body && body.choices && body.choices[0] && body.choices[0].message && body.choices[0].message.content
    : body && body.message && body.message.content;
  return typeof content === 'string' ? content : null;
}

// Parse one streamed line. Returns null for lines to ignore, otherwise
// { done: boolean, chunk: string|null }. Throws on a provider error payload.
export function parseStreamLine(provider, line) {
  const p = normalizeProvider(provider);
  let text = line.trim();
  if (text.length === 0) return null;
  if (p.kind === 'openai') {
    if (text.startsWith(':') || !text.startsWith('data:')) return null;
    text = text.slice(5).trim();
    if (text === '[DONE]') return { done: true, chunk: null };
    if (text.length === 0) return null;
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (parsed === null || typeof parsed !== 'object') return null;
  if (parsed.error) {
    const detail = typeof parsed.error === 'string' ? parsed.error : JSON.stringify(parsed.error);
    throw new Error((p.kind === 'openai' ? 'Provider' : 'Ollama') + ' stream error: ' + detail);
  }
  if (p.kind === 'openai') {
    const delta = parsed.choices && parsed.choices[0] && parsed.choices[0].delta;
    const chunk = delta && typeof delta.content === 'string' ? delta.content : null;
    return { done: false, chunk };
  }
  if (parsed.done === true) return { done: true, chunk: null };
  const chunk = parsed.message && typeof parsed.message.content === 'string' ? parsed.message.content : null;
  return { done: false, chunk };
}
