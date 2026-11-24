// Two frequencies of a torus by tone subtraction (NOTES.md §14), in the spirit of Laskar's NAFF:
// find the strongest tone of a complex signal z_k (one per return of the map), fit its amplitude,
// subtract it, and repeat. The first tone is ν₁; the first later tone that is not an integer
// combination k·ν₁ (mod 1) is ν₂. Frequencies in turns per return, in (−½, ½].
//
// The signal is centered (its mean removed) and Hann-windowed; each tone's frequency is the peak of a
// zero-padded FFT, refined by golden section on |Σ w_k r_k e^{−2πiνk}|; its amplitude is that sum
// divided by Σ w_k (exact for a pure tone). Tones are not orthogonalized against each other (Laskar
// does): enough to identify ν₁ and ν₂, not for high-precision amplitudes.

/** In-place radix-2 FFT (length a power of 2); copied from ../section/frequency.ts, which keeps it private. */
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

export interface Tone { nu: number; re: number; im: number; amp: number }

function hann(n: number): Float64Array {
  const w = new Float64Array(n);
  for (let k = 0; k < n; k++) w[k] = 0.5 * (1 - Math.cos((2 * Math.PI * (k + 0.5)) / n));
  return w;
}

/** Σ w_k z_k e^{−2πiνk} of the residual (re, im). */
function project(re: Float64Array, im: Float64Array, w: Float64Array, nu: number): [number, number] {
  let sr = 0, si = 0;
  const c0 = Math.cos(2 * Math.PI * nu), s0 = Math.sin(2 * Math.PI * nu);
  let c = 1, s = 0; // e^{2πiνk} by recurrence (renormalized now and then)
  for (let k = 0; k < re.length; k++) {
    sr += w[k]! * (re[k]! * c + im[k]! * s); si += w[k]! * (im[k]! * c - re[k]! * s);
    const c1 = c * c0 - s * s0; s = s * c0 + c * s0; c = c1;
    if ((k & 1023) === 1023) { const r = Math.hypot(c, s); c /= r; s /= r; }
  }
  return [sr, si];
}

/** The strongest `count` tones of the signal (re, im), strongest first. */
export function tones(re0: ArrayLike<number>, im0: ArrayLike<number>, count: number): Tone[] {
  const n = re0.length, w = hann(n), W = w.reduce((s, x) => s + x, 0);
  const re = Float64Array.from(re0), im = Float64Array.from(im0);
  const mr = re.reduce((s, x) => s + x, 0) / n, mi = im.reduce((s, x) => s + x, 0) / n;
  for (let k = 0; k < n; k++) { re[k] = re[k]! - mr; im[k] = im[k]! - mi; }
  let m = 1;
  while (m < 4 * n) m <<= 1;
  const out: Tone[] = [];
  for (let t = 0; t < count; t++) {
    const fr = new Float64Array(m), fi = new Float64Array(m);
    for (let k = 0; k < n; k++) { fr[k] = w[k]! * re[k]!; fi[k] = w[k]! * im[k]!; }
    fft(fr, fi);
    let best = 0, bestP = -1;
    for (let j = 0; j < m; j++) { const p = fr[j]! * fr[j]! + fi[j]! * fi[j]!; if (p > bestP) { bestP = p; best = j; } }
    const power = (nu: number) => { const [a, b] = project(re, im, w, nu); return a * a + b * b; };
    let lo = (best - 1) / m, hi = (best + 1) / m;
    const g = (Math.sqrt(5) - 1) / 2;
    let x1 = hi - g * (hi - lo), x2 = lo + g * (hi - lo), f1 = power(x1), f2 = power(x2);
    for (let it = 0; it < 50; it++) {
      if (f1 > f2) { hi = x2; x2 = x1; f2 = f1; x1 = hi - g * (hi - lo); f1 = power(x1); }
      else { lo = x1; x1 = x2; f1 = f2; x2 = lo + g * (hi - lo); f2 = power(x2); }
    }
    const nu = (lo + hi) / 2, [a, b] = project(re, im, w, nu), ar = a / W, ai = b / W;
    out.push({ nu: nu - Math.round(nu), re: ar, im: ai, amp: Math.hypot(ar, ai) });
    // Subtract the tone from the residual.
    for (let k = 0; k < n; k++) {
      const c = Math.cos(2 * Math.PI * nu * k), s = Math.sin(2 * Math.PI * nu * k);
      re[k] = re[k]! - (ar * c - ai * s); im[k] = im[k]! - (ar * s + ai * c);
    }
  }
  return out;
}

/** Distance of x to the nearest integer. */
const frac = (x: number) => Math.abs(x - Math.round(x));

/**
 * ν₁ = the strongest tone; ν₂ = the first later tone with no |k| ≤ K such that ν ≈ k·ν₁ (mod 1)
 * within `tol`. Also how each tone was explained (k for combinations of ν₁ alone).
 */
export function twoFrequencies(ts: Tone[], K = 20, tol = 1e-6): { nu1: number; nu2: number | null; explained: (string | null)[] } {
  const nu1 = ts[0]!.nu;
  let nu2: number | null = null;
  const explained: (string | null)[] = ["ν₁"];
  for (const t of ts.slice(1)) {
    let why: string | null = null;
    for (let k = -K; k <= K && !why; k++) if (frac(t.nu - k * nu1) < tol) why = `${k}ν₁`;
    if (!why && nu2 !== null)
      for (let k = -K; k <= K && !why; k++) for (let j = -K; j <= K && !why; j++) if (j !== 0 && frac(t.nu - k * nu1 - j * nu2) < tol) why = `${k}ν₁${j >= 0 ? "+" : ""}${j}ν₂`;
    if (!why && nu2 === null) { nu2 = t.nu; why = "ν₂"; }
    explained.push(why);
  }
  return { nu1, nu2, explained };
}

/**
 * A torus' two frequencies are only defined up to integer recombination ((ν₁, ν₂) and (ν₁, ν₁ − ν₂)
 * describe the same torus). Convention: slow = the smallest in size of ±ν₁, ±ν₂, ν₁ ± ν₂ (mod 1);
 * fast = the larger of |ν₁|, |ν₂|. Both reported as |ν| in [0, ½].
 */
export function fastSlow(nu1: number, nu2: number): { fast: number; slow: number } {
  const wrap = (x: number) => Math.abs(x - Math.round(x));
  const slow = Math.min(wrap(nu1), wrap(nu2), wrap(nu1 - nu2), wrap(nu1 + nu2));
  return { fast: Math.max(wrap(nu1), wrap(nu2)), slow };
}
