// Frequency analysis of section sequences (NOTES.md §7): the main frequency of a complex signal
// (Hann window, zero-padded FFT peak, golden-section refinement), and per-orbit summaries.

import { X0, type SectionPoint } from "./core.ts";

/** In-place radix-2 FFT (length a power of 2). */
function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j]!, re[i]!]; [im[i], im[j]] = [im[j]!, im[i]!]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ar = re[i + k + len / 2]! * cr - im[i + k + len / 2]! * ci, ai = re[i + k + len / 2]! * ci + im[i + k + len / 2]! * cr;
        re[i + k + len / 2] = re[i + k]! - ar; im[i + k + len / 2] = im[i + k]! - ai;
        re[i + k] = re[i + k]! + ar; im[i + k] = im[i + k]! + ai;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

/**
 * The main frequency (turns per step, in (−½, ½]) of the complex signal a + i b: Hann window,
 * the peak of a zero-padded FFT, then golden-section refinement of |Σ w_k z_k e^{−2πiνk}|.
 */
export function mainFrequency(a: Float64Array, b: Float64Array): number {
  const n = a.length;
  const w = new Float64Array(n);
  for (let k = 0; k < n; k++) w[k] = 0.5 * (1 - Math.cos((2 * Math.PI * (k + 0.5)) / n));
  let m = 1;
  while (m < 4 * n) m <<= 1;
  const re = new Float64Array(m), im = new Float64Array(m);
  for (let k = 0; k < n; k++) { re[k] = w[k]! * a[k]!; im[k] = w[k]! * b[k]!; }
  fft(re, im);
  let best = 0, bestP = -1;
  for (let j = 0; j < m; j++) { const p = re[j]! * re[j]! + im[j]! * im[j]!; if (p > bestP) { bestP = p; best = j; } }
  const power = (nu: number) => {
    let sr = 0, si = 0;
    for (let k = 0; k < n; k++) {
      const c = Math.cos(2 * Math.PI * nu * k), s = Math.sin(2 * Math.PI * nu * k);
      sr += w[k]! * (a[k]! * c + b[k]! * s); si += w[k]! * (b[k]! * c - a[k]! * s);
    }
    return sr * sr + si * si;
  };
  let lo = (best - 1) / m, hi = (best + 1) / m;
  const g = (Math.sqrt(5) - 1) / 2;
  let x1 = hi - g * (hi - lo), x2 = lo + g * (hi - lo), f1 = power(x1), f2 = power(x2);
  for (let it = 0; it < 40; it++) {
    if (f1 > f2) { hi = x2; x2 = x1; f2 = f1; x1 = hi - g * (hi - lo); f1 = power(x1); }
    else { lo = x1; x1 = x2; f1 = f2; x2 = lo + g * (hi - lo); f2 = power(x2); }
  }
  let nu = (lo + hi) / 2;
  nu -= Math.round(nu);
  return nu;
}

/** The two signals of section points [from, to): (z₁, ż₁) and (z₂, ż₂), each with its own average over
 *  [from, to) subtracted (so the constant part, frequency 0, is gone), and the rate scaled so position
 *  and rate weigh equally. (Until 2026-12-07 the in-line signal subtracted the fixed x0 instead of the
 *  average; an orbit whose z₁ is centred away from x0 and moves little along the line could then have
 *  its in-line "main frequency" stuck near 0. NOTES §14.) */
function signals(P: SectionPoint[], from: number, to: number) {
  const n = to - from;
  const ai = new Float64Array(n), bi = new Float64Array(n), at = new Float64Array(n), bt = new Float64Array(n);
  for (let k = 0; k < n; k++) { const p = P[from + k]!; ai[k] = p[0]; bi[k] = p[2]; at[k] = p[1]; bt[k] = p[3]; }
  for (const v of [ai, bi, at, bt]) { const m = v.reduce((s, x) => s + x, 0) / n; for (let k = 0; k < n; k++) v[k] = v[k]! - m; }
  const rms = (v: Float64Array) => Math.sqrt(v.reduce((s, x) => s + x * x, 0) / v.length) || 1;
  const si = rms(ai) / rms(bi), st = rms(at) / rms(bt);
  for (let k = 0; k < n; k++) { bi[k] = bi[k]! * si; bt[k] = bt[k]! * st; }
  return { ai, bi, at, bt };
}

export interface Analysis {
  nuIn: number | null; nuTr: number | null; ampIn: number | null; ampTr: number | null;
  diffusion: number | null; minSpeed: number | null; minSpeedAt: number | null;
}

/** Frequencies (|main frequency| of each signal), drift between halves (log10), amplitudes, closest return to rest.
 *  x0: the centre orbit's rest point, used only for the in-line amplitude ampIn (default 3:4:2's X0). */
export function analyze(P: SectionPoint[], x0 = X0): Analysis {
  const n = P.length;
  let minSpeed = Infinity, minSpeedAt = -1, ampIn = 0, ampTr = 0;
  for (let k = 0; k < n; k++) {
    const p = P[k]!;
    ampIn = Math.max(ampIn, Math.abs(p[0] - x0)); ampTr = Math.max(ampTr, Math.abs(p[1]));
    if (k > 0) { const s = Math.hypot(p[2], p[3]); if (s < minSpeed) { minSpeed = s; minSpeedAt = k; } }
  }
  if (n < 200) return { nuIn: null, nuTr: null, ampIn, ampTr, diffusion: null, minSpeed: n > 1 ? minSpeed : null, minSpeedAt: n > 1 ? minSpeedAt : null };
  const all = signals(P, 0, n), h = n >> 1, A = signals(P, 0, h), B = signals(P, h, 2 * h);
  const nuIn = mainFrequency(all.ai, all.bi), nuTr = mainFrequency(all.at, all.bt);
  const dIn = Math.abs(mainFrequency(A.ai, A.bi) - mainFrequency(B.ai, B.bi));
  const dTr = Math.abs(mainFrequency(A.at, A.bt) - mainFrequency(B.at, B.bt));
  return { nuIn: Math.abs(nuIn), nuTr: Math.abs(nuTr), ampIn, ampTr, diffusion: Math.log10(Math.max(dIn, dTr, 1e-16)), minSpeed, minSpeedAt };
}

