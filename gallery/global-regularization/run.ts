// One free-fall start, integrated twice to t = T_END:
//   - globally regularized: LemaitreThreeBody (all three binary collisions are
//     regular points) by DOP853 in the fictitious time s, dt = τ ds;
//   - plain: NBodySystem by DOP853 in physical time t, which stops at an exact
//     collision ("stepTooSmall").
// Everything the page draws is precomputed here: dense samples of the
// regularized orbit (positions, shape, t, s, τ), each integrator's steps, and
// where the plain one stopped. No DOM.

import { Dop853 } from "../../src/integrate/dop853.ts";
import { NBodySystem } from "../../src/model/nbody.ts";
import { ThreeBodyShape } from "../../src/coords/shape.ts";
import { LemaitreThreeBody } from "../../src/regularize/lemaitre.ts";

export const MASSES = [1, 1, 1];
export const TOL = 1e-12;
const SUB = 6; // samples per regularized step (dense output, evenly in s)
const MAX_STEPS = 40000;

export interface Step { s: number; t: number; ds: number; dt: number }

export interface Run {
  readonly x3: number; readonly y3: number;
  /** Center of mass of the start (fixed: everything starts at rest); positions below are in the start's frame. */
  readonly com: readonly [number, number];
  /** Samples: n of them, with t, s, τ, positions [x1 y1 x2 y2 x3 y3], unit shape vector. */
  readonly n: number;
  readonly t: Float64Array; readonly s: Float64Array; readonly tau: Float64Array;
  readonly q: Float64Array; readonly shape: Float64Array;
  readonly steps: Step[];
  readonly plainSteps: Step[];
  /** Where plain DOP853 gave up (null if it reached T_END). */
  readonly plainStop: { t: number; status: string; q: Float64Array } | null;
  readonly tEnd: number; readonly sEnd: number;
  /** Why the regularized run ended early, if it did. */
  readonly note: string | null;
  /** Checks: max |H − E0| over samples with τ > 1e-3 (away from collisions) and max |K| = |τ (H − E0)| over all. */
  readonly energyError: number; readonly constraintError: number;
  /** Close approaches (closest pair below 0.05 of the start's size), and the closest distance reached. */
  readonly encounters: number; readonly closest: number;
}

export function integrate(x3: number, y3: number, tEnd: number): Run {
  const nb = new NBodySystem({ masses: MASSES });
  const start = Float64Array.of(-0.5, 0, 0.5, 0, x3, y3, 0, 0, 0, 0, 0, 0);
  const comV = new Float64Array(2);
  nb.centerOfMass(start.subarray(0, 6), comV);
  const com: [number, number] = [comV[0]!, comV[1]!];
  const y = new Float64Array(12);
  nb.toCenterOfMassFrame(start, y);
  const E0 = nb.energy(y.subarray(0, 6), y.subarray(6));
  const sys = new LemaitreThreeBody({ masses: MASSES, energy: E0 });
  const shapeOf = new ThreeBodyShape(MASSES);
  const w = new Float64Array(9);
  sys.fromCartesian(y, 0, w);
  const dop = new Dop853(sys, { rtol: TOL, atol: TOL });
  dop.reset(0, w);

  const T: number[] = [], S: number[] = [], TAU: number[] = [], Q: number[] = [], SH: number[] = [];
  const c = new Float64Array(12), sh = new Float64Array(3);
  let energyError = 0, constraintError = 0, encounters = 0, closest = Infinity, close = false;
  const push = (ww: Float64Array, s: number) => {
    sys.toCartesian(ww, c);
    const tau = sys.timeRate(ww);
    T.push(ww[8]!); S.push(s); TAU.push(tau);
    for (let k = 0; k < 3; k++) { Q.push(c[2 * k]! + com[0]); Q.push(c[2 * k + 1]! + com[1]); }
    shapeOf.shape(c.subarray(0, 6), sh);
    SH.push(sh[0]!, sh[1]!, sh[2]!);
    constraintError = Math.max(constraintError, Math.abs(sys.constraint(ww)));
    if (tau > 1e-3) energyError = Math.max(energyError, Math.abs(nb.energy(c.subarray(0, 6), c.subarray(6)) - E0));
    const r = Math.min(Math.hypot(c[0]! - c[2]!, c[1]! - c[3]!), Math.hypot(c[0]! - c[4]!, c[1]! - c[5]!), Math.hypot(c[2]! - c[4]!, c[3]! - c[5]!));
    closest = Math.min(closest, r);
    if (r < 0.05 && !close) encounters++;
    close = r < 0.05;
  };
  push(w, 0);
  const steps: Step[] = [];
  const buf = new Float64Array(9);
  let note: string | null = null;
  while (dop.y[8]! < tEnd) {
    const s0 = dop.t, t0 = dop.y[8]!;
    const status = dop.step();
    if (status !== "ok") { note = `the regularized integration stopped (${status}), near a triple collision`; break; }
    steps.push({ s: dop.t, t: dop.y[8]!, ds: dop.t - s0, dt: dop.y[8]! - t0 });
    for (let k = 1; k <= SUB; k++) {
      if (k === SUB) { push(dop.y, dop.t); break; }
      const s = s0 + ((dop.t - s0) * k) / SUB;
      dop.interpolate(s, buf);
      push(buf, s);
    }
    if (steps.length >= MAX_STEPS) { note = "the run was cut short: too many steps (a near triple collision, or a tight binary)"; break; }
  }

  // Plain DOP853 in t, from the same start.
  const plain = new Dop853(nb, { rtol: TOL, atol: TOL });
  plain.reset(0, start);
  const plainSteps: Step[] = [];
  let plainStop: Run["plainStop"] = null;
  const tReg = T[T.length - 1]!;
  while (plain.t < tReg) {
    const t0 = plain.t;
    const status = plain.step();
    if (status !== "ok") { plainStop = { t: plain.t, status, q: Float64Array.from(plain.y.subarray(0, 6)) }; break; }
    plainSteps.push({ s: NaN, t: plain.t, ds: NaN, dt: plain.t - t0 });
    if (plainSteps.length > 400000) { plainStop = { t: plain.t, status: "too many steps", q: Float64Array.from(plain.y.subarray(0, 6)) }; break; }
  }
  const tA = Float64Array.from(T), sA = Float64Array.from(S);
  // Plain steps in s too, through the regularized t ↦ s (for the s-clock's chart).
  for (const st of plainSteps) st.s = sAt(tA, sA, st.t);

  return {
    x3, y3, com, n: T.length, t: tA, s: sA, tau: Float64Array.from(TAU), q: Float64Array.from(Q), shape: Float64Array.from(SH),
    steps, plainSteps, plainStop, tEnd: tReg, sEnd: S[S.length - 1]!, note, energyError, constraintError, encounters, closest,
  };
}

/** Index i with key[i] ≤ x < key[i+1] (key increasing), clamped. */
export function search(key: Float64Array, x: number): number {
  let lo = 0, hi = key.length - 1;
  if (x <= key[0]!) return 0;
  if (x >= key[hi]!) return hi;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (key[mid]! <= x) lo = mid; else hi = mid;
  }
  return lo;
}

/** s at physical time t (linear between samples). */
export function sAt(t: Float64Array, s: Float64Array, x: number): number {
  const i = search(t, x);
  if (i >= t.length - 1) return s[i]!;
  const f = (x - t[i]!) / (t[i + 1]! - t[i]! || 1);
  return s[i]! + f * (s[i + 1]! - s[i]!);
}
