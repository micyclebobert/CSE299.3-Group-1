// =============================================================================
// src/ai/AIBuilder.js
// -----------------------------------------------------------------------------
// Discardable feature leaf: stretch / non-guaranteed capability. Translates a
// natural-language prompt into canonical v1 JSON, validated via
// Serializer.fromJson(json), and returns a Circuit. Never injects raw
// matrices; only registered gate string IDs. Imported exclusively by _main.js
// via the ai/ leaf. DOM-free; runs in bare Node.js.
// =============================================================================

import { Serializer } from '../circuit/Serializer.js';
import { HARD_CLI_CAP } from '../sim/_limits.js';
import { DEFAULT_MODEL, checkProviderHealth, callProvider, healthErrorMessage, modelCandidates } from './_providerClient.js';
import { isOpenAI } from './_provider.js';

const DEFAULT_RETRIES = 3;

// Gate string IDs the model may emit (the AI never injects raw matrices).
const ALLOWED_GATES = new Set(['I', 'H', 'X', 'Y', 'Z', 'S', 'T', 'Rx', 'Ry', 'Rz', 'Cu1', 'CNOT', 'CZ', 'SWAP', 'Toffoli']);

/**
 * Reject gate ids the catalog does not know and rows outside [0, numQubits).
 * @param {object} parsed - parsed model JSON
 * @param {number} numQubits - requested row count
 */
function checkGateEntries(parsed, numQubits) {
  const inRange = (row) => Number.isInteger(row) && row >= 0 && row < numQubits;
  for (const column of Array.isArray(parsed.columns) ? parsed.columns : []) {
    for (const g of Array.isArray(column) ? column : []) {
      if (!g || typeof g !== 'object' || g.gate === undefined) continue;
      if (!ALLOWED_GATES.has(g.gate)) {
        throw new Error(`unknown gate '${g.gate}'`);
      }
      const rows = [g.target, g.target2, ...(Array.isArray(g.controls) ? g.controls.map((c) => c && c.row) : [])];
      for (const row of rows) {
        if (row !== undefined && !inRange(row)) {
          throw new Error(`row ${row} is out of range for ${numQubits} qubit rows`);
        }
      }
    }
  }
}

/**
 * Call the AI provider with retries on transient failure.
 * @param {string} prompt
 * @param {object} [options]
 * @param {number} [retries=3]
 * @returns {Promise<string>}
 */
async function callProviderWithRetry(prompt, options = {}, retries = DEFAULT_RETRIES) {
  let lastErr;
  for (let attempt = 0; attempt < retries; attempt += 1) {
    try {
      return await callProvider(prompt, options);
    } catch (err) {
      lastErr = err;
      // Only retry on network errors (fetch throws TypeError).
      // HTTP errors and malformed responses are not retried.
      if (err.name !== 'TypeError') {
        break;
      }
    }
  }
  throw lastErr;
}

/**
 * Extract the first complete JSON object from text that may be wrapped in
 * markdown code fences or surrounded by prose.
 *
 * Scans from the first `{` and matches braces while tracking string literals
 * and escapes, so multi-object model output or nested objects do not cause a
 * span from the first `{` to the last `}`. Throws when no complete object is
 * found or braces are unbalanced.
 *
 * @param {string} text
 * @returns {object} parsed JSON
 */
function extractJson(text) {
  let candidate = text;
  const fenceMatch = candidate.match(/```json\n([\s\S]*?)\n```/i);
  if (fenceMatch) candidate = fenceMatch[1];
  else {
    const genericFence = candidate.match(/```\n([\s\S]*?)\n```/i);
    if (genericFence) candidate = genericFence[1];
  }

  let searchFrom = 0;
  while (true) {
    const openIdx = candidate.indexOf('{', searchFrom);
    if (openIdx === -1) {
      throw new SyntaxError('no JSON object found in model output');
    }
    let depth = 0;
    let inString = false;
    let escape = false;
    let endIdx = -1;
    for (let i = openIdx; i < candidate.length; i += 1) {
      const ch = candidate[i];
      if (escape) {
        escape = false;
        continue;
      }
      if (inString) {
        if (ch === '\\') {
          escape = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
        continue;
      }
      if (ch === '{') {
        depth += 1;
        continue;
      }
      if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          endIdx = i;
          break;
        }
      }
    }
    if (endIdx !== -1) {
      try {
        return JSON.parse(candidate.slice(openIdx, endIdx + 1));
      } catch {
        searchFrom = openIdx + 1;
        continue;
      }
    }
    break;
  }
  throw new SyntaxError('unbalanced braces in model output');
}

/**
 * Build a prompt asking the model to emit canonical v1 JSON for a circuit.
 *
 * @param {string} prompt - natural-language request
 * @param {number} numQubits
 * @returns {string}
 */
function buildBuildPrompt(prompt, numQubits) {
  return (
    'You are a quantum circuit author. Output ONLY canonical SimQC v1 JSON ' +
    '(no markdown fences, no prose) for the following request on ' +
    numQubits +
    ' qubit rows (little-endian: row 0 is LSB). Use only these gate IDs: ' +
    'I, H, X, Y, Z, S, T (single-qubit, "target" only); ' +
    'Rx, Ry, Rz (single-qubit rotation, need "thetaRad"); ' +
    'CNOT (target + 1 control), CZ (target + 1 control), ' +
    'Toffoli (target + 2 controls), SWAP (target and target2, no controls), ' +
    'Cu1 (controlled phase: target + 1 control + "thetaRad"). ' +
    'Angles use thetaRad in radians. Controls use ' +
    '{row, on}. Valid schema keys: gate, target, target2, thetaRad, controls. ' +
    `Request: "${prompt}".\n` +
    'Example output: {\n' +
    '  "format": "simqc-circuit",\n' +
    '  "version": 1,\n' +
    '  "bitOrder": "little-endian",\n' +
    '  "numQubits": 2,\n' +
    '  "columns": [\n' +
    '    [{"gate": "H", "target": 0}],\n' +
    '    [{"gate": "CNOT", "target": 1, "controls": [{"row": 0, "on": true}]}]\n' +
    '  ]\n' +
    '}'
  );
}

/**
 * Build a Circuit from a natural-language prompt via Ollama or an OpenAI-compatible provider.
 *
 * @param {string} prompt - natural-language request
 * @param {number} numQubits
 * @param {object} [options]
 * @param {object} [options.provider] - { kind: 'ollama'|'openai', baseUrl, apiKey? }; default local Ollama
 * @param {string} [options.model]
 * @param {number} [options.retries=3]
 * @param {boolean} [options.stream=false] - stream chunks from the provider
 * @param {function} [options.onChunk] - called per streaming content chunk
 * @returns {Promise<{ok: true, circuit, json, model} | {ok: false, error, json?, model?}>}
 */
async function build(prompt, numQubits, options = {}) {
  if (typeof prompt !== 'string' || prompt.length === 0) {
    return { ok: false, error: 'prompt must be a non-empty string', model: options.model || DEFAULT_MODEL };
  }
  if (!Number.isInteger(numQubits) || numQubits < 1) {
    return { ok: false, error: 'numQubits must be a positive integer', model: options.model || DEFAULT_MODEL };
  }
  // P2 #7: enforce a max-qubit guard at the builder layer so no circuit
  // exceeding the hard CLI cap can be requested through the builder.
  if (numQubits > HARD_CLI_CAP) {
    return {
      ok: false,
      error: `numQubits ${numQubits} exceeds builder max-qubit limit of ${HARD_CLI_CAP}`,
      model: options.model || DEFAULT_MODEL,
    };
  }

  const jsonPrompt = buildBuildPrompt(prompt, numQubits);
  const model = options.model || DEFAULT_MODEL;
  const healthCheck = options.healthCheck !== false;

  // P1 #1: probe the provider once before attempting any chat call. On failure,
  // surface an actionable error instead of silently falling to template.
  if (healthCheck) {
    const healthy = await checkProviderHealth({ provider: options.provider, timeoutMs: 5000 });
    if (!healthy) {
      return {
        ok: false,
        error: healthErrorMessage(options.provider),
        model,
      };
    }
  }

  // P1 #2: try primary model, then fallback model on failure.
  let raw;
  let lastErr;
  const models = modelCandidates(options.provider, model);
  for (const m of models) {
    try {
      raw = await callProviderWithRetry(
        jsonPrompt,
        { provider: options.provider, model: m, num_ctx: options.num_ctx, stream: options.stream, onChunk: options.onChunk },
        Number.isInteger(options.retries) && options.retries >= 1 ? options.retries : DEFAULT_RETRIES
      );
      lastErr = null;
      break;
    } catch (err) {
      lastErr = err;
    }
  }
  if (lastErr) {
    return { ok: false, error: `${isOpenAI(options.provider) ? 'AI provider' : 'Ollama'} unavailable after retries: ${lastErr.message}`, model };
  }

  let parsed;
  try {
    parsed = extractJson(raw);
  } catch (err) {
    return { ok: false, error: `Could not extract JSON from model output: ${err.message}`, json: raw, model };
  }

  let circuit;
  try {
    checkGateEntries(parsed, numQubits);
    circuit = Serializer.fromJson(JSON.stringify(parsed));
  } catch (err) {
    return { ok: false, error: `Circuit JSON failed validation: ${err.message}`, json: JSON.stringify(parsed), model };
  }

  if (circuit.numQubits !== numQubits) {
    return {
      ok: false,
      error: `Circuit JSON failed validation: model returned ${circuit.numQubits} qubit rows, expected ${numQubits}`,
      json: JSON.stringify(parsed),
      model,
    };
  }

  return { ok: true, circuit, json: JSON.stringify(parsed), model };
}

/**
 * Primary export matching the base filename (AIBuilder.js -> AIBuilder).
 */
export class AIBuilder {
  /**
   * Build a Circuit from a natural-language prompt via Ollama or an OpenAI-compatible provider.
   * @param {string} prompt
   * @param {number} numQubits
   * @param {object} [options]
   * @param {object} [options.provider] - { kind: 'ollama'|'openai', baseUrl, apiKey? }; default local Ollama
   * @param {object} [options.provider] - { kind: 'ollama'|'openai', baseUrl, apiKey? }; default local Ollama
 * @param {string} [options.model]
   * @param {number} [options.retries=3]
   * @param {boolean} [options.stream=false] - stream chunks from the provider
   * @param {function} [options.onChunk] - called per streaming content chunk
   * @returns {Promise<{ok: true, circuit, json, model} | {ok: false, error, json?, model?}>}
   */
  static build(prompt, numQubits, options = {}) {
    return build(prompt, numQubits, options);
  }
}
