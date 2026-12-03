// =============================================================================
// src/ai/AIExplainer.js
// -----------------------------------------------------------------------------
// Discardable feature leaf: LLM explainer consuming Flatten.js Instruction[]
// and Sparse Top-k state summaries. Imported exclusively by main.js.
// Built strictly last (SOURCE_OF_TRUTH §8.1). DOM-free; runs in bare Node.js.
// =============================================================================

const DEFAULT_MODEL = 'qwen2.5:3b';
const FALLBACK_MODEL = 'qwen2.5:0.5b';
const DEFAULT_NUM_CTX = 4096;
const PROMPT_VERSION = '1';
const OLLAMA_BASE = 'http://localhost:11434';
const OLLAMA_CHAT_ENDPOINT = `${OLLAMA_BASE}/api/chat`;
const OLLAMA_TAGS_ENDPOINT = `${OLLAMA_BASE}/api/tags`;

import { Cache } from './Cache.js';

// Gate blurbs used by the deterministic fallback explanation.
const GATE_DESCRIPTIONS = {
  I: 'identity (no change)',
  X: 'Pauli-X bit flip',
  Y: 'Pauli-Y bit and phase flip',
  Z: 'Pauli-Z phase flip',
  H: 'Hadamard (creates superposition)',
  S: 'phase gate (adds 90-degree phase)',
  T: 'T gate (adds 45-degree phase)',
  Rx: 'X-axis rotation',
  Ry: 'Y-axis rotation',
  Rz: 'Z-axis rotation',
  CNOT: 'controlled-NOT (entangles two qubits)',
  CZ: 'controlled-Z (conditional phase flip)',
  SWAP: 'swaps two qubit states',
  Toffoli: 'controlled-controlled-NOT (Toffoli)',
};

/**
 * Build a pedagogical prompt from flattened instructions and sparse summaries.
 * Pure function; deterministic; no network, no DOM.
 *
 * @param {Array<{gateId, target, target2?, thetaRad?, controls, column, virtualColumn, subcircuit?}>} instructions
 * @param {Array<{topK, marginals}>} summaries - one per virtual column (may be sparse)
 * @param {number} numQubits
 * @returns {string}
 */
function buildPrompt(instructions, summaries, numQubits, options = {}) {
  const lines = [];
  lines.push(
    'You are a quantum computing tutor. Explain the following quantum circuit '
    + 'step by step for a student learning quantum circuits. '
  );
  lines.push(`The circuit acts on ${numQubits} qubit row(s) (little-endian indexing: row 0 is the least-significant bit).`);
  lines.push(`It contains ${instructions.length} gate instruction(s) across virtual columns.`);

  const stateBoundary = options.stateBoundary || 'final';
  const selectedStep = options.selectedStep;

  let activeInstructions = instructions;
  if (stateBoundary === 'step' && Number.isInteger(selectedStep)) {
    activeInstructions = instructions.filter((instr) => instr.virtualColumn <= selectedStep);
    lines.push(`Explaining up to virtual column ${selectedStep} (inclusive; boundary mode: step).`);
  } else {
    lines.push('Explaining the full circuit (boundary mode: final).');
  }
  lines.push('');

  lines.push('Circuit instructions (applied left to right, virtual column by virtual column):');

  for (const instr of activeInstructions) {
    const ctrl = (instr.controls || [])
      .map((c) => `${c.on ? '' : 'anti-'}${c.row}`)
      .join(', ');
    const ctrlStr = ctrl ? ` controlled by [${ctrl}]` : '';
    const theta = instr.thetaRad !== undefined ? ` theta=${instr.thetaRad.toFixed(4)}rad` : '';
    const target2 = instr.target2 !== undefined ? `, target2=${instr.target2}` : '';
    lines.push(
      `  - virtual column ${instr.virtualColumn}: ${instr.gateId} on row ${instr.target}${target2}${ctrlStr}${theta}${instr.subcircuit ? ` (inside subcircuit ${instr.subcircuit})` : ''}`
    );
  }

  lines.push('');
  lines.push('Sparse state summaries (top-k basis states by probability at key columns):');
  const seen = new Set();
  for (const instr of activeInstructions) {
    const vc = instr.virtualColumn;
    if (seen.has(vc)) continue;
    seen.add(vc);
    const summary = summaries[vc];
    if (!summary) continue;
    lines.push(`  After virtual column ${vc}:`);
    for (const term of summary.topK.slice(0, 16)) {
      lines.push(
        `    ${term.label}: p=${term.probability.toFixed(4)} phase=${term.phase.toFixed(3)}rad`
      );
    }
    for (const m of summary.marginals) {
      lines.push(
        `    row ${m.row}: rho00=${m.rho00.toFixed(3)} linear entropy S_L=${m.sl.toFixed(3)}`
      );
    }
    lines.push('');
  }

  lines.push(
    'Provide a concise, step-by-step explanation of what each gate does, how the state evolves, '
    + 'and what entanglement (if any) is created. Use plain language and reference the qubit rows by number.'
  );
  return lines.join('\n');
}

const OLLAMA_TIMEOUT_MS = 120000;

/**
 * Check whether Ollama is reachable via the /api/tags endpoint.
 * Resolves true when Ollama responds OK; false on any failure.
 * Never throws.
 *
 * @param {object} [options]
 * @param {number} [options.timeoutMs=5000]
 * @returns {Promise<boolean>}
 */
async function checkOllamaHealth(options = {}) {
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
async function listOllamaModels() {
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
async function selectModel(preferences, options = {}) {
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
 * @returns {Promise<string>}
 */
async function callOllami(prompt, options = {}) {
  const model = options.model || DEFAULT_MODEL;
  const numCtx = options.num_ctx !== undefined ? options.num_ctx : DEFAULT_NUM_CTX;
  const res = await fetch(OLLAMA_CHAT_ENDPOINT, {
    method: 'POST',
    signal: typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(OLLAMA_TIMEOUT_MS) : undefined,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: prompt }],
      stream: false,
      options: { num_ctx: numCtx },
    }),
  });
  if (!res.ok) {
    throw new Error(`Ollama HTTP ${res.status}`);
  }
  const body = await res.json();
  if (!body || !body.message || typeof body.message.content !== 'string') {
    throw new Error('Ollama returned malformed response');
  }
  return body.message.content;
}

/**
 * Explain a raw prompt string via Ollama, with the composed prompt itself as
 * the deterministic fallback when Ollama is unreachable. Optionally consults
 * the content-addressed Cache (options.cache) keyed on options.canonicalJson
 * so repeated explanations skip the LLM.
 *
 * @param {string} prompt - fully composed explanation prompt
 * @param {object} [options]
 * @param {string} [options.model]
 * @param {Cache} [options.cache]
 * @param {string} [options.canonicalJson]
 * @param {boolean} [options.healthCheck=true] - probe Ollama before calling
 * @returns {Promise<string>} explanation text
 */
async function explainPrompt(prompt, options = {}) {
  const cache = options.cache;
  const canonicalJson = options.canonicalJson;
  const model = options.model || DEFAULT_MODEL;
  const promptVersion = options.promptVersion || PROMPT_VERSION;
  const cacheKeyInput = canonicalJson ? `${canonicalJson}|${promptVersion}|${model}` : null;
  const cacheKey = cache && cacheKeyInput !== null ? Cache.computeKey(cacheKeyInput) : null;

  if (cacheKey !== null && cache.has(cacheKey)) {
    return cache.get(cacheKey);
  }

  const healthCheck = options.healthCheck !== false;
  let lastErr;
  const models = [model, FALLBACK_MODEL];
  for (const m of models) {
    try {
      if (healthCheck) {
        const healthy = await checkOllamaHealth({ timeoutMs: 5000 });
        if (!healthy) {
          const err = new Error('Ollama unavailable: health check failed. Is Ollama running on localhost:11434?');
          err.code = 'OLLAMA_UNREACHABLE';
          throw err;
        }
      }
      const result = await callOllami(prompt, { model: m, ...options });
      if (cacheKey !== null) {
        cache.set(cacheKey, result);
      }
      return result;
    } catch (err) {
      lastErr = err;
    }
  }
  if (typeof console !== 'undefined') {
    console.error(
      `[AIExplainer] Ollama call failed, returning deterministic prompt: ${lastErr && lastErr.message}`
    );
  }
  return prompt;
}

/**
 * Deterministic template fallback explanation (no LLM required).
 * Describes each gate in order so the explainer flow never depends on Ollama.
 *
 * @param {Array} instructions
 * @returns {string}
 */
function templateFallback(instructions) {
  const lines = [];
  lines.push('Circuit explanation (template fallback; Ollama unavailable):');
  lines.push(`Total instructions: ${instructions.length}`);
  lines.push('');
  for (const instr of instructions) {
    const desc = GATE_DESCRIPTIONS[instr.gateId] || `${instr.gateId} gate`;
    const ctrl = (instr.controls || [])
      .filter((c) => c.on)
      .map((c) => `row ${c.row}`)
      .join(', ');
    const ctrlStr = ctrl ? ` controlled on ${ctrl}` : '';
    const theta = instr.thetaRad !== undefined ? ` with theta=${instr.thetaRad.toFixed(3)}rad` : '';
    lines.push(
      `- Step at virtual column ${instr.virtualColumn}: apply ${desc} on qubit row ${instr.target}${ctrlStr}${theta}${instr.subcircuit ? ` (inside subcircuit ${instr.subcircuit})` : ''}.`
    );
  }
  lines.push('');
  lines.push('Enable Ollama (localhost:11434, model qwen2.5:3b) for a richer pedagogical explanation.');
  return lines.join('\n');
}

/**
 * Primary export matching the base filename (AIExplainer.js -> AIExplainer).
 */
export class AIExplainer {
  /**
   * Explain a flattened circuit using Ollama, with a deterministic template
   * fallback when Ollama is unreachable or errors. Optionally consults a
   * content-addressed Cache (passed via options.cache) keyed on the canonical
   * circuit JSON (options.canonicalJson) so repeated explanations skip the LLM.
   *
   * Only successful Ollama responses are cached; template fallbacks are not.
   *
   * @param {Array} instructions - flattened Instruction[] from Flatten.js
   * @param {Array} summaries - sparse state summaries (one per virtual column)
   * @param {number} numQubits
   * @param {object} [options]
   * @param {string} [options.model]
   * @param {Cache} [options.cache]
   * @param {string} [options.canonicalJson]
   * @returns {Promise<string>} explanation text
   */
  async explain(instructions, summaries, numQubits, options = {}) {
    if (!Array.isArray(instructions)) {
      throw new TypeError(
        `AIExplainer.explain expects an instructions array, got: ${typeof instructions}`
      );
    }
    if (instructions.length === 0) {
      return 'Empty circuit: no instructions to explain.';
    }

    const cache = options.cache;
    const canonicalJson = options.canonicalJson;
    const stateIdentity = options.stateIdentity;
    const stateBoundary = options.stateBoundary || 'final';
    const selectedStep = options.selectedStep;
    const model = options.model || DEFAULT_MODEL;
    const promptVersion = options.promptVersion || PROMPT_VERSION;
    const cacheKeyInput =
      stateIdentity !== undefined && canonicalJson
        ? `${canonicalJson}|${stateIdentity}|${stateBoundary}|${selectedStep === undefined ? '' : selectedStep}|${promptVersion}|${model}`
        : `${canonicalJson}|${stateBoundary}|${promptVersion}|${model}`;
    const cacheKey =
      cache && canonicalJson ? Cache.computeKey(cacheKeyInput) : null;

    if (cacheKey !== null && cache.has(cacheKey)) {
      return cache.get(cacheKey);
    }

    const prompt = buildPrompt(instructions, summaries, numQubits, {
      stateBoundary,
      selectedStep,
    });

    const healthCheck = options.healthCheck !== false;
    let lastErr;
    const models = [model, FALLBACK_MODEL];
    try {
      if (healthCheck) {
        const healthy = await checkOllamaHealth({ timeoutMs: 5000 });
        if (!healthy) {
          throw new Error('Ollama unavailable: health check failed. Is Ollama running on localhost:11434?');
        }
      }
      for (const m of models) {
        try {
          const result = await callOllami(prompt, { model: m, num_ctx: options.num_ctx });
          if (cacheKey !== null) {
            cache.set(cacheKey, result);
          }
          return result;
        } catch (err) {
          lastErr = err;
        }
      }
    } catch (err) {
      lastErr = err;
    }
    if (typeof console !== 'undefined') {
      console.error(
        `[AIExplainer] Ollama call failed, using template fallback: ${lastErr && lastErr.message}`
      );
    }
    return templateFallback(instructions);
  }

  /**
   * Explain a raw prompt string via Ollama (delegates to the module-level
   * `explainPrompt`). Useful for callers that compose their own prompt, e.g.
   * the I/O Analyzer enrichment path which must feed the computed causal
   * chain back to the LLM.
   *
   * @param {string} prompt - fully composed explanation prompt
   * @param {object} [options]
   * @param {string} [options.model]
   * @param {Cache} [options.cache]
   * @param {string} [options.canonicalJson]
   * @returns {Promise<string>} explanation text
   */
  async explainPrompt(prompt, options = {}) {
    return explainPrompt(prompt, options);
  }
}
