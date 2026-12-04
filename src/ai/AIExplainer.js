// =============================================================================
// src/ai/AIExplainer.js
// -----------------------------------------------------------------------------
// Discardable feature leaf: LLM explainer consuming Flatten.js Instruction[]
// and Sparse Top-k state summaries. Imported exclusively by _main.js.
// Built strictly last (SOURCE_OF_TRUTH §8.1). DOM-free; runs in bare Node.js.
// =============================================================================

import { Cache } from './Cache.js';
import {
  DEFAULT_MODEL,
  checkProviderHealth,
  callProvider,
  healthErrorMessage,
  modelCandidates,
} from './_providerClient.js';

const PROMPT_VERSION = '2';

// Minimal standalone fallback; _main.js injects the full descriptions map (options.gateDescriptions).
const FALLBACK_DESCRIPTIONS = {
  H: 'Hadamard (creates superposition)',
  X: 'Pauli-X bit flip',
  CNOT: 'controlled-NOT (entangles two qubits)',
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
  lines.push(`The circuit acts on ${numQubits} qubit row(s) (row 0 is the top row). Basis-state kets are written |q_{n-1} ... q_1 q_0>, so row 0 is the RIGHTMOST digit (in a 2-row circuit, the ket |ab> has a on row 1 and b on row 0).`);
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

/**
 * Explain a raw prompt string via Ollama or an OpenAI-compatible provider, with the composed prompt itself as
 * the deterministic fallback when the provider is unreachable. Optionally consults
 * the content-addressed Cache (options.cache) keyed on options.canonicalJson
 * so repeated explanations skip the LLM.
 *
 * @param {string} prompt - fully composed explanation prompt
 * @param {object} [options]
 * @param {object} [options.provider] - { kind: 'ollama'|'openai', baseUrl, apiKey? }; default local Ollama
 * @param {string} [options.model]
 * @param {Cache} [options.cache]
 * @param {string} [options.canonicalJson]
 * @param {boolean} [options.healthCheck=true] - probe the provider before calling
 * @param {boolean} [options.stream=false] - stream chunks from the provider
 * @param {function} [options.onChunk] - called per streaming content chunk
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
  const models = modelCandidates(options.provider, model);
  for (const m of models) {
    try {
      if (healthCheck) {
        const healthy = await checkProviderHealth({ provider: options.provider, timeoutMs: 5000 });
        if (!healthy) {
          const err = new Error(healthErrorMessage(options.provider));
          err.code = 'PROVIDER_UNREACHABLE';
          throw err;
        }
      }
      const result = await callProvider(prompt, { model: m, ...options });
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
      `[AIExplainer] AI provider call failed, returning deterministic prompt: ${lastErr && lastErr.message}`
    );
  }
  return prompt;
}

/**
 * Deterministic template fallback explanation (no LLM required).
 * Describes each gate in order so the explainer flow never depends on an AI provider.
 *
 * @param {Array} instructions
 * @returns {string}
 */
function templateFallback(instructions, descriptions = FALLBACK_DESCRIPTIONS) {
  const lines = [];
  lines.push('Circuit explanation (template fallback; Ollama unavailable):');
  lines.push(`Total instructions: ${instructions.length}`);
  lines.push('');
  for (const instr of instructions) {
    const known = descriptions && Object.prototype.hasOwnProperty.call(descriptions, instr.gateId);
    const desc = known ? descriptions[instr.gateId] : `${instr.gateId} gate`;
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
  /** The prompt explain() sends (pure; lets callers show exactly what was asked). */
  static buildPrompt(instructions, summaries, numQubits) {
    return buildPrompt(instructions, summaries, numQubits);
  }

  /**
   * Explain a flattened circuit using the AI provider, with a deterministic template
   * fallback when the provider is unreachable or errors. Optionally consults a
   * content-addressed Cache (passed via options.cache) keyed on the canonical
   * circuit JSON (options.canonicalJson) so repeated explanations skip the LLM.
   *
   * Only successful provider responses are cached; template fallbacks are not.
   *
   * @param {Array} instructions - flattened Instruction[] from Flatten.js
   * @param {Array} summaries - sparse state summaries (one per virtual column)
   * @param {number} numQubits
   * @param {object} [options]
   * @param {object} [options.provider] - { kind: 'ollama'|'openai', baseUrl, apiKey? }; default local Ollama
   * @param {object} [options.provider] - { kind: 'ollama'|'openai', baseUrl, apiKey? }; default local Ollama
 * @param {string} [options.model]
   * @param {Cache} [options.cache]
   * @param {string} [options.canonicalJson]
   * @param {boolean} [options.strict] - rethrow provider failures instead of returning the template
   * @param {object} [options.gateDescriptions] - gate name -> blurb map injected via _main.js
   * @param {boolean} [options.stream=false] - stream chunks from the provider
   * @param {function} [options.onChunk] - called per streaming content chunk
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
    const k = options.k;
    const probThreshold = options.probThreshold;
    const sparseIdentity = `${numQubits}|${k === undefined ? '' : k}|${probThreshold === undefined ? '' : probThreshold}`;
    const cacheKeyInput =
      stateIdentity !== undefined && canonicalJson
        ? `${canonicalJson}|${stateIdentity}|${stateBoundary}|${selectedStep === undefined ? '' : selectedStep}|${promptVersion}|${model}|${sparseIdentity}`
        : `${canonicalJson}|${stateBoundary}|${promptVersion}|${model}|${sparseIdentity}`;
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
    const models = modelCandidates(options.provider, model);
    try {
      if (healthCheck) {
        const healthy = await checkProviderHealth({ provider: options.provider, timeoutMs: 5000 });
        if (!healthy) {
          throw new Error(healthErrorMessage(options.provider));
        }
      }
      for (const m of models) {
        try {
          const result = await callProvider(prompt, { provider: options.provider, model: m, num_ctx: options.num_ctx, stream: options.stream, onChunk: options.onChunk });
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
    // strict callers (the Insights panel) report the failure instead of showing a template.
    if (options.strict === true) throw lastErr;
    if (typeof console !== 'undefined') {
      console.error(
        `[AIExplainer] AI provider call failed, using template fallback: ${lastErr && lastErr.message}`
      );
    }
    return templateFallback(instructions, options.gateDescriptions);
  }

  /**
   * Explain a raw prompt string via Ollama or an OpenAI-compatible provider (delegates to the module-level
   * `explainPrompt`). Useful for callers that compose their own prompt, e.g.
   * the I/O Analyzer enrichment path which must feed the computed causal
   * chain back to the LLM.
   *
   * @param {string} prompt - fully composed explanation prompt
   * @param {object} [options]
   * @param {object} [options.provider] - { kind: 'ollama'|'openai', baseUrl, apiKey? }; default local Ollama
   * @param {object} [options.provider] - { kind: 'ollama'|'openai', baseUrl, apiKey? }; default local Ollama
 * @param {string} [options.model]
   * @param {Cache} [options.cache]
   * @param {string} [options.canonicalJson]
   * @param {boolean} [options.stream=false] - stream chunks from the provider
   * @param {function} [options.onChunk] - called per streaming content chunk
   * @returns {Promise<string>} explanation text
   */
  async explainPrompt(prompt, options = {}) {
    return explainPrompt(prompt, options);
  }

  /**
   * Pre-compute (warm) explanations for multiple circuit inputs, populating
   * the content-addressed cache so subsequent on-demand `explain()` calls hit
   * the cache and skip the LLM.
   *
   * Each job mirrors `explain()`'s input: { instructions, summaries, numQubits,
   *   ...explainOptions } where explainOptions may include cache, model,
   *   canonicalJson, k, probThreshold, stateBoundary, selectedStep, etc.
   * Defaults from `options` are merged into every job (per-job values win).
   *
   * Only successful provider responses are cached; template fallbacks and errors
   * are not. Per-job results report success or failure without aborting the
   * whole batch.
   *
   * @param {Array} jobs - warming jobs
   * @param {object} [options] - default explain options applied to every job
   * @returns {Promise<Array<{index:number, ok:true, explanation:string}|{index:number, ok:false, error:string}>>}
   */
  static async warmCache(jobs, options = {}) {
    if (!Array.isArray(jobs)) {
      throw new TypeError(
        `AIExplainer.warmCache expects a jobs array, got: ${typeof jobs}`,
      );
    }
    const explainer = new AIExplainer();
    const results = [];
    for (let i = 0; i < jobs.length; i += 1) {
      const job = jobs[i];
      if (!job || typeof job !== 'object' || Array.isArray(job)) {
        results.push({ index: i, ok: false, error: 'job must be a non-null object' });
        continue;
      }
      const merged = { ...options, ...job };
      const { instructions, summaries, numQubits } = merged;
      const explainOptions = { ...merged };
      delete explainOptions.instructions;
      delete explainOptions.summaries;
      delete explainOptions.numQubits;
      try {
        const explanation = await explainer.explain(
          instructions,
          summaries,
          numQubits,
          explainOptions,
        );
        results.push({ index: i, ok: true, explanation });
      } catch (err) {
        results.push({ index: i, ok: false, error: err && err.message });
      }
    }
    return results;
  }
}
