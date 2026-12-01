// Collinear brake orbits for any masses (NOTES.md §1). A (mass m1) at (−½, 0), B (m2) at (½, 0),
// C (m3) at (x, 0) between them, all at rest: the motion stays on the line (collisions passed
// through by the regularized integrator). A periodic brake orbit is a zero of
//     f(x) = ẋ′ at the k-th major return (peak of I with I > 0.6 I(0))
// Only major peaks count: a return to rest is near the orbit's largest I, while small extra peaks
// of I come and go between rest and collision (equal masses: one is born at x ≈ −0.0863, next to the
// Schubart orbit), and counting them makes f jump there (NOTES.md §1).
// (ẏ′ = 0 by symmetry): one equation, one unknown. Scan x over (−½, ½) for sign changes of f, refine
// each by bracketed secant (Illinois); a sign change where |f| does not go to 0 is a jump, not a zero.
//   node slop/prototypes/mass-survey/collinear.ts            checks: 3:4:2 (P) and equal masses

import { EventLocator, freeFallStart, RegularizedStepper } from "../../../src/index.ts";
import { shape } from "../../../src/sections/brake-342.ts";
import { BrakeProblem } from "../periodic-newton/general.ts";

export type Root = { x: number; f: number; halfPeriod: number; steps: number };

/** The first k major returns (peaks of I with I > frac · I(0)) of the rest start (x, y): section
 *  points and times. Throws if the run stops first. As BrakeProblem.returns, plus the filter. */
export function majorReturns(p: BrakeProblem, x: number, y: number, k: number, { tol = 1e-13, frac = 0.6 } = {}) {
  const sys = p.system, m = sys.masses;
  const st = new RegularizedStepper(sys, { rtol: tol, atol: tol });
  const I = (s: Float64Array) => { let v = 0; for (let i = 0; i < 3; i++) v += m[i]! * (s[2 * i]! ** 2 + s[2 * i + 1]! ** 2); return v; };
  const Idot = (_: number, s: Float64Array) => { let d = 0; for (let i = 0; i < 3; i++) d += m[i]! * (s[2 * i]! * s[6 + 2 * i]! + s[2 * i + 1]! * s[6 + 2 * i + 1]!); return 2 * d; };
  const Iddot = (_: number, s: Float64Array) => 4 * sys.kineticEnergy(s.subarray(6)) - 2 * sys.forceFunction(s.subarray(0, 6));
  const events = new EventLocator({ g: Idot, slope: Iddot }, 12);
  const y0 = freeFallStart(sys, x, y, p.energy).y0, I0 = I(y0);
  const size0 = Math.hypot(y0[2]! - y0[0]!, y0[3]! - y0[1]!);
  st.reset(0, y0);
  events.begin(0, st.y);
  const points: ReturnType<typeof shape>[] = [], times: number[] = [];
  const tMax = 6 * k + 6;
  while (points.length < k) {
    if (st.t >= tMax) throw new Error(`(${x}, ${y}): ${points.length} returns by t = ${tMax}`);
    if (st.step(tMax) !== "ok") throw new Error(`(${x}, ${y}): integrator stopped at t = ${st.t}`);
    const q = st.y;
    const far = Math.max(Math.hypot(q[2]! - q[0]!, q[3]! - q[1]!), Math.hypot(q[4]! - q[0]!, q[5]! - q[1]!), Math.hypot(q[4]! - q[2]!, q[5]! - q[3]!));
    if (far > 20 * size0) throw new Error(`(${x}, ${y}): escape after ${points.length} returns`);
    for (const c of events.scan(st)) if (c.direction === -1 && I(c.y) > frac * I0 && points.length < k) { points.push(shape(c.y)); times.push(c.t); }
  }
  return { points, times };
}

/** f(x) = ẋ′ at the k-th major return of the collinear rest start x; NaN if the run stops first. */
export function f(p: BrakeProblem, x: number, k = 1): number {
  try { return majorReturns(p, x, 0, k).points[k - 1]![2]; } catch { return NaN; }
}

/** The zeros of f on (−½, ½) for the masses: scan n + 1 points, refine every sign change. */
export function collinearOrbits(masses: number[], { k = 1, n = 200, edge = 0.01 } = {}): { roots: Root[]; jumps: number } {
  const p = new BrakeProblem(masses);
  const xs = Array.from({ length: n + 1 }, (_, i) => -0.5 + edge + ((1 - 2 * edge) * i) / n), fs = xs.map((x) => f(p, x, k));
  const roots: Root[] = [];
  let jumps = 0;
  for (let i = 0; i < n; i++) {
    let a = xs[i]!, b = xs[i + 1]!, fa = fs[i]!, fb = fs[i + 1]!;
    if (!(fa * fb < 0)) continue;
    // Illinois: regula falsi, halving the stale end's value when one end repeats.
    let side = 0, steps = 0, x = a, fx = fa;
    while (steps++ < 80) {
      x = (a * fb - b * fa) / (fb - fa);
      fx = f(p, x, k);
      if (!Number.isFinite(fx) || fx === 0 || Math.abs(b - a) < 1e-15) break;
      if (fx * fb < 0) { a = b; fa = fb; b = x; fb = fx; if (side === -1) fa /= 2; side = -1; }
      else { b = x; fb = fx; if (side === 1) fa /= 2; side = 1; }
      if (Math.abs(fx) < 1e-12) break;
    }
    if (Math.abs(fx) < 1e-9) roots.push({ x, f: fx, halfPeriod: majorReturns(p, x, 0, k).times[k - 1]!, steps });
    else jumps++;
  }
  return { roots, jumps };
}

if (import.meta.main) {
  for (const masses of [[3, 4, 2], [1, 1, 1], [4, 3, 2]]) {
    const t0 = Date.now(), { roots, jumps } = collinearOrbits(masses);
    console.log(`masses ${masses.join(":")} (C = ${masses[2]} in the middle): ${roots.length} zeros, ${jumps} jumps, ${Date.now() - t0} ms`);
    for (const r of roots) console.log(`  x = ${r.x.toFixed(14)}   f = ${r.f.toExponential(1)}   half period ${r.halfPeriod.toFixed(11)}   (${r.steps} steps)`);
  }
}
