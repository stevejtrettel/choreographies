// Per-orbit summary of the eight's Poincaré map (every 6th passage): two frequencies and a chaos
// indicator, as for the island (../section/frequency.ts, whose mainFrequency this reuses).
// Signals: body 2's and body 3's section velocities about their means, each component scaled to
// unit rms: a = (ẋ2 + i ẏ2), b = (ẋ3 + i ẏ3). On a torus both frequencies are fixed; the drift
// between the two halves of the run is the chaos indicator.

import { mainFrequency } from "../section/frequency.ts";
import type { SectionPoint } from "./core.ts";

export interface Analysis {
  nuA: number | null; nuB: number | null; // |main frequency| of body 2's and body 3's signal (turns per map iterate)
  spread: number | null; // largest coordinate range of the section points: the torus' size
  diffusion: number | null; // log10 max |Δν| between the halves
}

function signal(P: SectionPoint[], from: number, to: number, i: number, j: number): [Float64Array, Float64Array] {
  const n = to - from, a = new Float64Array(n), b = new Float64Array(n);
  for (let k = 0; k < n; k++) { a[k] = P[from + k]![i]!; b[k] = P[from + k]![j]!; }
  for (const v of [a, b]) {
    const m = v.reduce((s, x) => s + x, 0) / n;
    let r = 0;
    for (let k = 0; k < n; k++) { v[k] = v[k]! - m; r += v[k]! * v[k]!; }
    r = Math.sqrt(r / n) || 1;
    for (let k = 0; k < n; k++) v[k] = v[k]! / r;
  }
  return [a, b];
}

export function analyze(P: SectionPoint[]): Analysis {
  const n = P.length;
  let spread = 0;
  for (let i = 0; i < 4; i++) { let lo = Infinity, hi = -Infinity; for (const p of P) { lo = Math.min(lo, p[i]!); hi = Math.max(hi, p[i]!); } spread = Math.max(spread, hi - lo); }
  if (n < 200) return { nuA: null, nuB: null, spread: n > 1 ? spread : null, diffusion: null };
  const h = n >> 1;
  const nu = (from: number, to: number, i: number, j: number) => Math.abs(mainFrequency(...signal(P, from, to, i, j)));
  const nuA = nu(0, n, 0, 1), nuB = nu(0, n, 2, 3);
  const d = Math.max(Math.abs(nu(0, h, 0, 1) - nu(h, 2 * h, 0, 1)), Math.abs(nu(0, h, 2, 3) - nu(h, 2 * h, 2, 3)));
  return { nuA, nuB, spread, diffusion: Math.log10(Math.max(d, 1e-16)) };
}
