// The planar Kepler problem q̈ = −q/|q|³ (μ = 1) on the energy level h = −½
// (semi-major axis 1), in closed form through Levi-Civita's q = z², dt = |q| ds.
//
// On that level z″ = (h/2) z = −z/4, so z is a harmonic oscillator of frequency ½.
// Starting at apocenter q = 1 + e on the positive real axis, moving counterclockwise:
//   z(s) = √(1+e) cos(s/2) + i √(1−e) sin(s/2),
//   q(s) = z² = (e + cos s) + i √(1−e²) sin s       (s is the eccentric anomaly, from apocenter),
//   t(s) = ∫|z|² ds = s + e sin s                  (Kepler's equation).
// At e = 1, z = √2 cos(s/2) runs straight through 0 at s = π, where q = 1 + cos s
// touches 0 and returns: the regularized collision, an elastic bounce.

export interface LcState { zx: number; zy: number; dzx: number; dzy: number; qx: number; qy: number; t: number }

export function lcAt(e: number, s: number, out: LcState): LcState {
  const A = Math.sqrt(1 + e), B = Math.sqrt(Math.max(0, 1 - e));
  const c = Math.cos(s / 2), sn = Math.sin(s / 2);
  out.zx = A * c; out.zy = B * sn;
  out.dzx = -0.5 * A * sn; out.dzy = 0.5 * B * c;
  out.qx = out.zx * out.zx - out.zy * out.zy;
  out.qy = 2 * out.zx * out.zy;
  out.t = s + e * Math.sin(s);
  return out;
}

/** The s with s + e sin s = t (monotone in s; safeguarded Newton, fine at e = 1). */
export function sAtTime(e: number, t: number): number {
  const P = 2 * Math.PI, k = Math.floor(t / P), tr = t - k * P; // t(s + 2π) = t(s) + 2π
  let lo = 0, hi = P, s = tr;
  for (let i = 0; i < 60; i++) {
    const f = s + e * Math.sin(s) - tr;
    if (Math.abs(f) < 1e-14) break;
    if (f < 0) lo = s; else hi = s;
    let next = s - f / (1 + e * Math.cos(s));
    if (!(next > lo && next < hi)) next = 0.5 * (lo + hi);
    s = next;
  }
  return s + k * P;
}
