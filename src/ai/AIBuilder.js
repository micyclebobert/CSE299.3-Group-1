// =============================================================================
// src/ai/AIBuilder.js
// -----------------------------------------------------------------------------
// Discardable feature leaf: stretch / non-guaranteed capability. Translates a
// natural-language prompt into canonical v1 JSON, validated via
// Serializer.fromJson(json), and returns a Circuit. Never injects raw
// matrices; only registered gate string IDs. Imported exclusively by main.js
// via the ai/ leaf. DOM-free; runs in bare Node.js.
// =============================================================================

import { Serializer } from '../circuit/Serializer.js';

const DEFAULT_MODEL = 'qwen2.5:3b';
const DEFAULT_NUM_CTX = 4096;
const OLLAMA_CHAT_ENDPOINT = 'http://localhost:11434/api/chat';

const OLLAMA_TIMEOUT_MS = 120000;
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
 * Call Ollama chat API and return the assistant's message content.
 * Throws on network or parse failure.
 *
 * @param {string} prompt
 * @param {object} [options]
 * @param {string} [options.model]
 * @returns {Promise<string>}
 */
async function callOllama(prompt, options = {}) {
  const model = options.model || DEFAULT_MODEL;
  const res = await fetch(OLLAMA_CHAT_ENDPOINT, {
    method: 'POST',
    signal: typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(OLLAMA_TIMEOUT_MS) : undefined,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: prompt }],
      stream: false,
      options: { num_ctx: DEFAULT_NUM_CTX },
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
 * Call Ollama with retries on transient failure.
 * @param {string} prompt
 * @param {object} [options]
 * @param {number} [retries=3]
 * @returns {Promise<string>}
 */
async function callOllamaWithRetry(prompt, options = {}, retries = DEFAULT_RETRIES) {
  let lastErr;
  for (let attempt = 0; attempt < retries; attempt += 1) {
    try {
      return await callOllama(prompt, options);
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

  const start = candidate.indexOf('{');
  if (start === -1) {
    throw new SyntaxError('no JSON object found in model output');
  }

  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < candidate.length; i += 1) {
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
        return JSON.parse(candidate.slice(start, i + 1));
      }
    }
  }
  throw new SyntaxError('unbalanced braces in model output');
}

/**
 * Build a prompt asking Ollama to emit canonical v1 JSON for a circuit.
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
 * Build a Circuit from a natural-language prompt via Ollama.
 *
 * @param {string} prompt - natural-language request
 * @param {number} numQubits
 * @param {object} [options]
 * @param {string} [options.model]
 * @param {number} [options.retries=3]
 * @returns {Promise<{ok: true, circuit, json, model} | {ok: false, error, json?, model?}>}
 */
async function build(prompt, numQubits, options = {}) {
  if (typeof prompt !== 'string' || prompt.length === 0) {
    return { ok: false, error: 'prompt must be a non-empty string', model: options.model || DEFAULT_MODEL };
  }
  if (!Number.isInteger(numQubits) || numQubits < 1) {
    return { ok: false, error: 'numQubits must be a positive integer', model: options.model || DEFAULT_MODEL };
  }

  const jsonPrompt = buildBuildPrompt(prompt, numQubits);
  const model = options.model || DEFAULT_MODEL;

  let raw;
  try {
    raw = await callOllamaWithRetry(jsonPrompt, { model }, Number.isInteger(options.retries) && options.retries >= 1 ? options.retries : DEFAULT_RETRIES);
  } catch (err) {
    return { ok: false, error: `Ollama unavailable after retries: ${err.message}`, model };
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
   * Build a Circuit from a natural-language prompt via Ollama.
   * @param {string} prompt
   * @param {number} numQubits
   * @param {object} [options]
   * @param {string} [options.model]
   * @param {number} [options.retries=3]
   * @returns {Promise<{ok: true, circuit, json, model} | {ok: false, error, json?, model?}>}
   */
  static build(prompt, numQubits, options = {}) {
    return build(prompt, numQubits, options);
  }
}
