// =============================================================================
// src/ui/details/formatComplex.js
// -----------------------------------------------------------------------------
// Pure display formatting for complex numbers: pi-fractions for exact phases
// (e^(iπ/4)), simple fractions such as 1/√2, decimal fallback otherwise.
// Core never formats; this lives in ui/. No DOM.
// =============================================================================

const EPS = 1e-9;
const SQRT2 = Math.SQRT2;
const PHASE_DENOMINATORS = [1, 2, 3, 4, 6, 8, 12, 16];

function gcd(a, b) {
  return b === 0 ? a : gcd(b, a % b);
}

function near(a, b) {
  return Math.abs(a - b) < EPS;
}

function decimal(value, digits) {
  const s = value.toFixed(digits).replace(/\.?0+$/, '');
  return s === '-0' || s === '' ? '0' : s;
}

// Non-negative magnitude: integer, p/q (q <= 8), p/(q√2), or decimal.
function formatMagnitude(m, digits) {
  if (near(m, Math.round(m))) return String(Math.round(m));
  for (let q = 2; q <= 8; q++) {
    const p = Math.round(m * q);
    if (p > 0 && near(m, p / q) && gcd(p, q) === 1) return `${p}/${q}`;
  }
  for (let q = 1; q <= 4; q++) {
    for (let p = 1; p <= 4; p++) {
      if (!near(m, p / (q * SQRT2)) || gcd(p, q) !== 1) continue;
      if (p === 2 && q === 1) return '√2';
      return p === 1 ? (q === 1 ? '1/√2' : `1/(${q}√2)`) : `${p}/(${q}√2)`;
    }
  }
  return decimal(m, digits);
}

export function formatReal(value, { digits = 3 } = {}) {
  if (!Number.isFinite(value)) return String(value);
  if (near(value, 0)) return '0';
  const body = formatMagnitude(Math.abs(value), digits);
  return value < 0 && body !== '0' ? `-${body}` : body;
}

// Exact phase as a pi-fraction ("π/4", "-3π/4", "0"), or null when not an exact fraction.
function exactPhase(rad) {
  const k = rad / Math.PI;
  if (near(k, 0)) return '0';
  for (const den of PHASE_DENOMINATORS) {
    const num = Math.round(k * den);
    if (num === 0 || !near(k * den, num) || gcd(Math.abs(num), den) !== 1) continue;
    const mag = Math.abs(num) === 1 ? 'π' : `${Math.abs(num)}π`;
    return `${num < 0 ? '-' : ''}${mag}${den === 1 ? '' : `/${den}`}`;
  }
  return null;
}

export function formatPhase(rad, { digits = 3 } = {}) {
  if (!Number.isFinite(rad)) return String(rad);
  return exactPhase(rad) ?? `${decimal(rad, digits)} rad`;
}

function imaginary(im, digits) {
  const body = formatMagnitude(Math.abs(im), digits);
  if (body === '0') return '0';
  const sign = im < 0 ? '-' : '';
  if (body === '1') return `${sign}i`;
  if (body.startsWith('1/')) return `${sign}i${body.slice(1)}`;
  return body.includes('/') || body.includes('\u221a') ? `${sign}(${body})i` : `${sign}${body}i`;
}

export function formatComplex(z, { digits = 3 } = {}) {
  const re = Number(z && z.re);
  const im = Number(z && z.im);
  if (!Number.isFinite(re) || !Number.isFinite(im)) return `${re}${im < 0 ? '-' : '+'}${Math.abs(im)}i`;
  if (near(im, 0)) return formatReal(re, { digits });
  if (near(re, 0)) return imaginary(im, digits);
  const reZero = formatMagnitude(Math.abs(re), digits) === '0';
  const imZero = formatMagnitude(Math.abs(im), digits) === '0';
  if (reZero && imZero) return '0';
  if (imZero) return formatReal(re, { digits });
  if (reZero) return imaginary(im, digits);
  const mod = Math.hypot(re, im);
  const phase = exactPhase(Math.atan2(im, re));
  if (phase !== null) {
    const exp = phase.startsWith('-') ? `e^(-i${phase.slice(1)})` : `e^(i${phase})`;
    return near(mod, 1) ? exp : `${formatMagnitude(mod, digits)}\u00b7${exp}`;
  }
  const reText = formatReal(re, { digits });
  return `${reText}${im < 0 ? '-' : '+'}${imaginary(Math.abs(im), digits)}`;
}
