// Linear stability of a collinear periodic orbit, split by the line's symmetry (NOTES.md §3).
// The motion stays on the line, so the monodromy M (12 × 12, Cartesian [q | v]) is block diagonal:
// the x components (positions and velocities along the line) and the y components (off the line)
// do not mix. Each 6 × 6 block has 4 trivial multipliers 1 and one nontrivial pair λ, 1/λ:
//   along: centre of mass (x) ×2, energy and the shift along the flow ×2 → tr = 4 + T_along
//   off:   centre of mass (y) ×2, rotation and angular momentum ×2      → tr = 4 + T_off
// with T = λ + 1/λ (stable ⇔ |T| < 2, then ν = arccos(T/2)/2π). The blocks' traces come from
// central differences of the regularized flow over one period (12 directions, 24 runs).
//   node slop/prototypes/mass-survey/stability.ts            check: P at 3:4:2 (Lemaître: −0.73197, 1.79316)

import { freeFallStart, RegularizedStepper } from "../../../src/index.ts";
import { BrakeProblem } from "../periodic-newton/general.ts";

/** The state after time T from y0 (regularized, landing exactly at T). */
export function flow(p: BrakeProblem, y0: Float64Array, T: number, tol = 1e-13): Float64Array {
  const st = new RegularizedStepper(p.system, { rtol: tol, atol: tol });
  st.reset(0, y0);
  while (st.t < T) { const s = st.step(T); if (s !== "ok") throw new Error(`flow stopped at t = ${st.t} (${s})`); }
  return Float64Array.from(st.y);
}

export type Split = { along: number; off: number; nuAlong: number; nuOff: number; closure: number };
const nu = (T: number) => (Math.abs(T) < 2 ? Math.acos(T / 2) / (2 * Math.PI) : NaN);

/** T_along and T_off for the orbit from the collinear rest start x, period T. h: relative step. */
export function splitTraces(p: BrakeProblem, x: number, T: number, { h = 1e-6, tol = 1e-13 } = {}): Split {
  const y0 = freeFallStart(p.system, x, 0, p.energy).y0, yT = flow(p, y0, T, tol);
  const closure = Math.max(...Array.from(y0, (v, i) => Math.abs(yT[i]! - v)));
  // Scales: positions ~ the size of the triangle, velocities ~ the typical speed along the orbit.
  const L = Math.hypot(y0[2]! - y0[0]!, y0[4]! - y0[0]!), V = Math.sqrt(-2 * p.energy / p.masses.reduce((a, b) => a + b, 0));
  // Index of component c ∈ {x, y} of body i: position 2i + c, velocity 6 + 2i + c.
  const blockTrace = (c: 0 | 1) => {
    let tr = 0;
    for (const base of [0, 6]) for (let i = 0; i < 3; i++) {
      const j = base + 2 * i + c, d = h * (base === 0 ? L : V);
      const up = Float64Array.from(y0), dn = Float64Array.from(y0);
      up[j]! += d; dn[j]! -= d;
      tr += (flow(p, up, T, tol)[j]! - flow(p, dn, T, tol)[j]!) / (2 * d);
    }
    return tr;
  };
  const along = blockTrace(0) - 4, off = blockTrace(1) - 4;
  return { along, off, nuAlong: nu(along), nuOff: nu(off), closure };
}

if (import.meta.main) {
  const p = new BrakeProblem([3, 4, 2]);
  for (const h of [1e-5, 1e-6, 1e-7]) {
    const t0 = Date.now(), s = splitTraces(p, 0.07700356293284, 1.77894476749354, { h });
    console.log(`P, h = ${h}: T_along ${s.along.toFixed(8)} (ν ${s.nuAlong.toFixed(6)})  T_off ${s.off.toFixed(8)} (ν ${s.nuOff.toFixed(6)})  closure ${s.closure.toExponential(1)}  ${Date.now() - t0} ms`);
  }
  console.log("Lemaître (floquet NOTES §4): T = −0.73196972 (in-line, ν 0.3096339), 1.79316205 (transverse, ν 0.0730216)");
}
