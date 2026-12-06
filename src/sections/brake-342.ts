// The brake search's section (slop/prototypes/section/NOTES.md): masses 3, 4, 2, zero angular
// momentum, energy E = −M^{5/3}/2. Initial conditions at rest: A = 3 at (−½, 0), B = 4 at (½, 0),
// C = 2 at (x, y), scaled to the energy. The section is the maxima of the moment of inertia I.

import { freeFallStart } from "../ics/free-fall.ts";
import { EventLocator } from "../integrate/events.ts";
import type { Stepper } from "../integrate/types.ts";
import { NBodySystem } from "../model/nbody.ts";
import { LemaitreThreeBody } from "../regularize/lemaitre.ts";
import { PhysicalTimeStepper } from "../regularize/physical-time.ts";
import { RegularizedStepper } from "../regularize/switching.ts";

export const MASSES = [3, 4, 2];
export const ENERGY = -(9 ** (5 / 3)) / 2;
export const TAU0 = 1.77894476749354; // the periodic brake orbit's period (crossing times)
export const X0 = 0.07700356293284; //   the periodic brake orbit's initial condition
export const system = new NBodySystem({ masses: MASSES });

/** Ivan Hristov's stable orbits (floquet/ivan-342.json): start, and crossings per period. */
export const IVAN = {
  H1: { x: 0.07730746661203507705, y: 0.01429022067121528296, crossings: 14 },
  H2: { x: 0.08554112710844177483, y: 0.00271129733943843144, crossings: 16 },
};

export type SectionPoint = [number, number, number, number]; // x′, y′, ẋ′, ẏ′

/** (x′, y′, ẋ′, ẏ′): the shape z = −½ + (q_C − q_A)/(q_B − q_A) and ż. At a rest, (x′, y′) is the start (x, y). */
export function shape(y: Float64Array): SectionPoint {
  const ux = y[2]! - y[0]!, uy = y[3]! - y[1]!, wx = y[4]! - y[0]!, wy = y[5]! - y[1]!;
  const dux = y[8]! - y[6]!, duy = y[9]! - y[7]!, dwx = y[10]! - y[6]!, dwy = y[11]! - y[7]!;
  const n = ux * ux + uy * uy;
  // w/u and d/dt (w/u) = (ẇ u − w u̇)/u², as complex numbers
  const zx = (wx * ux + wy * uy) / n, zy = (wy * ux - wx * uy) / n;
  const nx = dwx * ux - dwy * uy - (wx * dux - wy * duy), ny = dwx * uy + dwy * ux - (wx * duy + wy * dux);
  const u2x = ux * ux - uy * uy, u2y = 2 * ux * uy, m2 = u2x * u2x + u2y * u2y;
  return [-0.5 + zx, zy, (nx * u2x + ny * u2y) / m2, (ny * u2x - nx * u2y) / m2];
}

/**
 * The energy test of escape-engine/src/escape.jl for body k of the state s against the other two:
 * `bound` (the pair's own energy is negative), `radial` (k's outward speed from the pair's centre of
 * mass), and Λ = (E_out + ⟨W⟩)/U_t: k's energy against the pair as a point, plus the correction for
 * the pair's extent averaged over its orbit, in units of the tidal energy. Λ ≥ 1 makes E_out > 0
 * whatever the pair's phase. Λ is null when the pair is not bound. Like escape.jl, this does not
 * measure the numerical error of the state.
 */
export function escapeMargin(s: Float64Array, m: ArrayLike<number>, k: number): { bound: boolean; radial: number; lambda: number | null } {
  const i = (k + 1) % 3, j = (k + 2) % 3, mi = m[i]!, mj = m[j]!, mk = m[k]!, Mp = mi + mj, mPair = (mi * mj) / Mp, mOut = (Mp * mk) / (Mp + mk);
  const rx = s[2 * j]! - s[2 * i]!, ry = s[2 * j + 1]! - s[2 * i + 1]!, vx = s[6 + 2 * j]! - s[6 + 2 * i]!, vy = s[7 + 2 * j]! - s[7 + 2 * i]!;
  const Rx = s[2 * k]! - (mi * s[2 * i]! + mj * s[2 * j]!) / Mp, Ry = s[2 * k + 1]! - (mi * s[2 * i + 1]! + mj * s[2 * j + 1]!) / Mp;
  const Vx = s[6 + 2 * k]! - (mi * s[6 + 2 * i]! + mj * s[6 + 2 * j]!) / Mp, Vy = s[7 + 2 * k]! - (mi * s[7 + 2 * i]! + mj * s[7 + 2 * j]!) / Mp;
  const r = Math.hypot(rx, ry), R = Math.hypot(Rx, Ry), R3 = R * R * R, v2 = vx * vx + vy * vy;
  const Eout = (mOut * (Vx * Vx + Vy * Vy)) / 2 - (mk * Mp) / R, Epair = (mPair * v2) / 2 - (mi * mj) / r, radial = (Rx * Vx + Ry * Vy) / R;
  if (!(Epair < 0)) return { bound: false, radial, lambda: null };
  const rMax = (mi * mj) / -Epair, aP = rMax / 2, c = v2 - Mp / r, rv = rx * vx + ry * vy;
  const ex = (c * rx - rv * vx) / Mp, ey = (c * ry - rv * vy) / Mp, e2 = ex * ex + ey * ey, eR = (ex * Rx + ey * Ry) / R;
  const Wavg = (-mk * mPair * aP * aP * (1 - 6 * e2 + 15 * eR * eR)) / (4 * R3), Ut = (mk * mPair * rMax * rMax) / R3;
  return { bound: true, radial, lambda: (Eout + Wavg) / Ut };
}

/**
 * On "escape" (the largest separation passed 20 times the start's): `escaper` is the body outside the
 * closest pair when the run stopped (0, 1, 2 = A, B, C, masses 3, 4, 2); `pairRatio` is that pair's
 * separation over the largest one; `lambda` is escapeMargin's Λ for that body at that state (null:
 * pair not bound); `certain` says the energy test holds there (pair bound, body moving out, Λ ≥ 1).
 * Not `certain` means far but not shown to be leaving for good.
 */
export interface SectionRun { x: number; y: number; points: SectionPoint[]; stopped: "returns" | "time" | "integrator" | "escape"; seconds: number; escaper?: number; pairRatio?: number; lambda?: number | null; certain?: boolean }

/**
 * The integrator: "switching" = RegularizedStepper (Cartesian DOP853, Levi-Civita for the close pair
 * near a close pass; the default), or "lemaitre" = the global Lemaître regularization (all pairs at
 * once, one smooth system in a fictitious time).
 */
export type Integrator = "switching" | "lemaitre";
export function makeStepper(kind: Integrator, tol: number): Stepper {
  return kind === "lemaitre"
    ? new PhysicalTimeStepper(system, (energy) => new LemaitreThreeBody({ masses: MASSES, energy }), { rtol: tol, atol: tol })
    : new RegularizedStepper(system, { rtol: tol, atol: tol });
}

/** The section points (maxima of I) of the rest start (x, y): the start itself, then up to `count` more. */
/** Options: `tol` (default 1e-12), `integrator` (default switching Levi-Civita), and `onPoint`, which sees each section point as it is found (for drawing a torus as it grows). */
export function sectionRun(x: number, y: number, count: number, { tol = 1e-12, integrator = "switching", onPoint }: { tol?: number; integrator?: Integrator; onPoint?: ((p: SectionPoint) => void) | undefined } = {}): SectionRun {
  const t0 = Date.now();
  const st = makeStepper(integrator, tol), m = system.masses;
  // İ = 2 Σ m q·v; Ï = 4K − 2U (Lagrange–Jacobi).
  const Idot = (_: number, s: Float64Array) => { let d = 0; for (let i = 0; i < 3; i++) d += m[i]! * (s[2 * i]! * s[6 + 2 * i]! + s[2 * i + 1]! * s[6 + 2 * i + 1]!); return 2 * d; };
  const Iddot = (_: number, s: Float64Array) => 4 * system.kineticEnergy(s.subarray(6)) - 2 * system.forceFunction(s.subarray(0, 6));
  const events = new EventLocator({ g: Idot, slope: Iddot }, 12);
  const y0 = freeFallStart(system, x, y, ENERGY).y0;
  const size0 = Math.hypot(y0[2]! - y0[0]!, y0[3]! - y0[1]!);
  st.reset(0, y0);
  events.begin(0, st.y);
  const out: SectionRun = { x, y, points: [shape(y0)], stopped: "returns", seconds: 0 };
  const tMax = 4 * count * TAU0;
  while (out.points.length <= count) {
    if (st.t >= tMax) { out.stopped = "time"; break; }
    if (st.step(tMax) !== "ok") { out.stopped = "integrator"; break; }
    const q = st.y, dAB = Math.hypot(q[2]! - q[0]!, q[3]! - q[1]!), dAC = Math.hypot(q[4]! - q[0]!, q[5]! - q[1]!), dBC = Math.hypot(q[4]! - q[2]!, q[5]! - q[3]!);
    const far = Math.max(dAB, dAC, dBC);
    if (far > 20 * size0) {
      const near = Math.min(dAB, dAC, dBC);
      out.stopped = "escape"; out.escaper = near === dBC ? 0 : near === dAC ? 1 : 2; out.pairRatio = near / far;
      const e = escapeMargin(q, m, out.escaper);
      out.lambda = e.lambda; out.certain = e.bound && e.radial > 0 && e.lambda! >= 1;
      break;
    }
    for (const c of events.scan(st)) if (c.direction === -1) { const p = shape(c.y); out.points.push(p); onPoint?.(p); }
  }
  out.seconds = (Date.now() - t0) / 1000;
  return out;
}

