// =============================================================================
// src/sim/limits.js
// -----------------------------------------------------------------------------
// Qubit-ceiling thresholds governing StepTrace storage strategy and the size
// advisory shown to the user.
//
// Exports:
//   MAX_DENSE_QUBITS     = 12   (Dense Mode: snapshots at column boundaries)
//   MAX_EPHEMERAL_QUBITS = 20   (Ephemeral Replay Mode upper bound)
//   HARD_CLI_CAP         = 24   (bare Node CLI hard refusal above this)
//   sizeTier(n)          -> 0 (dense) | 1 (13-14) | 2 (15-19) | 3 (20)
//   sizeAdvisory(n)      -> null | { tier, label, detail, message }
//   evaluate(n)          -> { mode, advisory, numQubits }
//                           mode: 'dense' | 'ephemeral'
//                           advisory: sizeAdvisory(n).message, or null
//   isAllowed(n)         -> boolean (never throws; pre-allocation guard)
//
// Pure: no console output. The browser shows the advisory in the status bar and
// the Output log; the CLI may print it to stderr.
// =============================================================================

export const MAX_DENSE_QUBITS = 12;
export const MAX_EPHEMERAL_QUBITS = 20;
export const HARD_CLI_CAP = 24;

const SLOW_FROM_QUBITS = 15;

const TIER_TEXT = Object.freeze([
  null,
  {
    label: 'Ephemeral mode',
    detail: 'Above 12 qubits the step trace keeps one working state instead of a snapshot per step. Going back replays from step 0, and readouts for past steps are computed on demand.',
  },
  {
    label: 'slow',
    detail: 'Above 14 qubits each simulation of the whole circuit takes noticeably longer on the browser main thread. Per-step readouts are computed for the current step only.',
  },
  {
    label: 'browser limit',
    detail: 'At 20 qubits the state has 2^20 amplitudes (about 16 MB for the re and im buffers). Adding another row is refused.',
  },
]);

/**
 * Size tier of a circuit: 0 dense (n <= 12), 1 (13-14), 2 (15-19), 3 (n = 20).
 * Only tiers 1 to 3 produce an advisory.
 *
 * @param {number} n - qubit count
 * @returns {0 | 1 | 2 | 3}
 */
export function sizeTier(n) {
  if (n <= MAX_DENSE_QUBITS) return 0;
  if (n < SLOW_FROM_QUBITS) return 1;
  if (n < MAX_EPHEMERAL_QUBITS) return 2;
  return 3;
}

/**
 * Advisory for a qubit count, or null when the circuit is in the dense range or
 * above the browser limit (which is refused elsewhere). Never throws.
 *
 * @param {number} n - qubit count
 * @returns {{ tier: 1 | 2 | 3, label: string, detail: string, message: string } | null}
 */
export function sizeAdvisory(n) {
  if (!Number.isInteger(n) || n < 1 || n > MAX_EPHEMERAL_QUBITS) return null;
  const tier = sizeTier(n);
  if (tier === 0) return null;
  const { label, detail } = TIER_TEXT[tier];
  return {
    tier,
    label: `${n} qubits · ${label}`,
    detail,
    message: `Advisory: ${n} qubits (${label}). ${detail}`,
  };
}

/**
 * Return true when n is a positive integer within the hard CLI cap, false
 * otherwise. Never throws — safe for pre-allocation guards.
 *
 * @param {number} n - qubit count
 * @returns {boolean}
 */
export function isAllowed(n) {
  return Number.isInteger(n) && n >= 1 && n <= HARD_CLI_CAP;
}

/**
 * Evaluate qubit-count policy: the StepTrace storage mode and the advisory
 * message (null in the dense range). Throws above the hard CLI cap.
 *
 * @param {number} n - qubit count
 * @returns {{ mode: 'dense' | 'ephemeral', advisory: string | null, numQubits: number }}
 */
export function evaluate(n) {
  if (!Number.isInteger(n) || n < 1) {
    throw new TypeError(
      `limits.evaluate expects a positive integer qubit count, got: ${String(n)}`,
    );
  }
  if (n > HARD_CLI_CAP) {
    throw new Error(
      `limits.evaluate: qubit count ${n} exceeds hard cap ${HARD_CLI_CAP}`,
    );
  }

  const mode = n <= MAX_DENSE_QUBITS ? 'dense' : 'ephemeral';
  const advisory = sizeAdvisory(n);
  return { mode, advisory: advisory ? advisory.message : null, numQubits: n };
}

export const limits = Object.freeze({
  MAX_DENSE_QUBITS,
  MAX_EPHEMERAL_QUBITS,
  HARD_CLI_CAP,
  isAllowed,
  sizeTier,
  sizeAdvisory,
  evaluate,
});
