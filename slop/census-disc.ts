// Starts on the escape engine's disk, for a syzygy census at any masses (slop/refine-census.ts,
// chart "disc"). A port of the engine's start map (escape-engine/src/startmap.jl, branch
// escape-engine), so a census start and an escape start with the same (u, v) and masses are the
// same orbit:
//
// 1. (u, v), u² + v² < 2, is a point of the mass-weighted shape sphere by the inverse Lambert
//    equal-area projection about the pole: s = (u φ, v φ, 1 − (u² + v²)/2), φ = √(1 − (u² + v²)/4).
// 2. The triangle with moment of inertia 1: Z₁ = √μ₁ (q₁ − q₂), Z₂ = √μ₂ (q₃ − c₁₂) as complex
//    numbers, Z₁ = √((1 + s₁)/2) (real), Z₂ = (s₂ − i s₃) / (2 Z₁); center of mass at the origin.
// 3. Positions times the potential U of that triangle, so at rest H = −1.
//
// The masses are scaled to total 3 first (the engine's convention). Body k of the word is mass k.
// For equal masses the pole is the equilateral triangle; for others it is not.

/** The masses as the engine uses them: scaled to total 3. */
export const engineMasses = (m: readonly number[]): [number, number, number] => {
  const t = 3 / (m[0]! + m[1]! + m[2]!);
  return [m[0]! * t, m[1]! * t, m[2]! * t];
};

/** The brake state [q | 0] (12 numbers, energy −1) of the disk point (u, v) for these (engine) masses. */
export function discState(u: number, v: number, masses: readonly [number, number, number], out = new Float64Array(12)): Float64Array {
  const w = (u * u + v * v) / 2;
  if (!(w < 1)) throw new RangeError(`(${u}, ${v}) is not inside the disk u² + v² < 2`);
  const xi = u / Math.SQRT2, eta = v / Math.SQRT2, root = Math.sqrt(2 - w);
  const s1 = xi * root, s2 = eta * root, s3 = 1 - w;
  const [m1, m2, m3] = masses, Mp = m1 + m2, M = Mp + m3;
  const mu1 = (m1 * m2) / Mp, mu2 = (m3 * Mp) / M;
  const Z1 = Math.sqrt((1 + s1) / 2), Z2x = s2 / (2 * Z1), Z2y = -s3 / (2 * Z1);
  const d = Z1 / Math.sqrt(mu1), ex = Z2x / Math.sqrt(mu2), ey = Z2y / Math.sqrt(mu2);
  const cx = -(m3 / M) * ex, cy = -(m3 / M) * ey;
  out.fill(0);
  out[0] = cx + (m2 / Mp) * d; out[1] = cy;
  out[2] = cx - (m1 / Mp) * d; out[3] = cy;
  out[4] = cx + ex; out[5] = cy + ey;
  let U = 0;
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) U += (masses[i]! * masses[j]!) / Math.hypot(out[2 * j]! - out[2 * i]!, out[2 * j + 1]! - out[2 * i + 1]!);
  for (let k = 0; k < 6; k++) out[k] = out[k]! * U;
  return out;
}

/**
 * The smallest part of the disk that holds every distinct start (the engine's start_domain):
 * the lower half v < 0 when m₁ = m₂ (the reflection v → −v swaps bodies 1 and 2), else the
 * whole open disk. (Equal masses: use the Anosova chart instead.)
 */
export function inStartDomain(u: number, v: number, masses: readonly number[]): boolean {
  if (!(u * u + v * v < 2)) return false;
  if (masses[0] === masses[1]) return v < 0;
  return !(u === 0 && v === 0);
}

/** The shortest side over the longest of the start's triangle (small near a binary collision). */
export function sideRatio(y: Float64Array): number {
  const d = [0, 1, 2].map((k) => { const i = k, j = (k + 1) % 3; return Math.hypot(y[2 * i]! - y[2 * j]!, y[2 * i + 1]! - y[2 * j + 1]!); });
  return Math.min(...d) / Math.max(...d);
}
