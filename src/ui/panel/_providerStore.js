// =============================================================================
// src/ui/panel/_providerStore.js
// -----------------------------------------------------------------------------
// Pure helpers for AI provider persistence and validation. Storage is injected
// (localStorage-shaped) and every failure degrades to defaults. The built-in
// Ollama provider is never stored; custom OpenAI-compatible ones are.
// =============================================================================

import { STORAGE_KEYS } from '../shell/_storageKeys.js';

export const OLLAMA_PROVIDER = Object.freeze({ id: 'ollama', name: 'Ollama (local)', kind: 'ollama', baseUrl: 'http://localhost:11434' });

const read = (storage, key) => { try { return storage?.getItem(key) ?? null; } catch { return null; } };
const write = (storage, key, value) => { try { storage?.setItem(key, value); } catch { /* storage may be unavailable */ } };
const readJson = (storage, key, fallback) => { try { const raw = read(storage, key); return raw === null ? fallback : JSON.parse(raw); } catch { return fallback; } };

// -> { ok: true, url, host } | { ok: false, error }. Only http(s) URLs; trailing slashes are dropped.
export function normalizeBaseUrl(text) {
  const raw = String(text ?? '').trim();
  if (!raw) return { ok: false, error: 'Base URL is required.' };
  let url;
  try { url = new URL(raw); } catch { return { ok: false, error: 'Base URL is not a valid URL (include http:// or https://).' }; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return { ok: false, error: 'Base URL must start with http:// or https://.' };
  return { ok: true, url: raw.replace(/\/+$/, ''), host: url.host };
}

// Builds a custom provider from form input; `taken` is the list of existing providers.
export function buildProvider({ name, baseUrl, apiKey }, taken) {
  const checked = normalizeBaseUrl(baseUrl);
  if (!checked.ok) return checked;
  const ids = new Set(taken.map((p) => p.id));
  let n = 1;
  while (ids.has(`custom-${n}`)) n += 1;
  const provider = { id: `custom-${n}`, name: String(name ?? '').trim() || checked.host, kind: 'openai', baseUrl: checked.url, apiKey: String(apiKey ?? '').trim() };
  return { ok: true, provider };
}

export function readCustomProviders(storage) {
  const list = readJson(storage, STORAGE_KEYS.aiProviders, []);
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const p of list) {
    if (!p || typeof p.id !== 'string' || typeof p.baseUrl !== 'string' || p.id === OLLAMA_PROVIDER.id || out.some((q) => q.id === p.id)) continue;
    if (!normalizeBaseUrl(p.baseUrl).ok) continue;
    out.push({ id: p.id, name: typeof p.name === 'string' && p.name ? p.name : p.baseUrl, kind: 'openai', baseUrl: p.baseUrl, apiKey: typeof p.apiKey === 'string' ? p.apiKey : '' });
  }
  return out;
}

export const writeCustomProviders = (storage, list) => write(storage, STORAGE_KEYS.aiProviders, JSON.stringify(list));
export const readActiveId = (storage) => read(storage, STORAGE_KEYS.aiProvider) || OLLAMA_PROVIDER.id;
export const writeActiveId = (storage, id) => write(storage, STORAGE_KEYS.aiProvider, id);

// Per-provider chosen model. The legacy single-model key seeds Ollama's choice.
export function readModelChoices(storage) {
  const map = readJson(storage, STORAGE_KEYS.aiModels, {});
  const out = map && typeof map === 'object' && !Array.isArray(map) ? { ...map } : {};
  const legacy = read(storage, STORAGE_KEYS.aiModel);
  if (legacy && !out[OLLAMA_PROVIDER.id]) out[OLLAMA_PROVIDER.id] = legacy;
  return out;
}

export const writeModelChoices = (storage, map) => write(storage, STORAGE_KEYS.aiModels, JSON.stringify(map));
