// One start of the syzygy census: a free-fall start (x, y), scaled to an energy,
// integrated twice, and its syzygy word kept for as long as we trust it.
// Shared by slop/syzygy-census.ts (uniform grids) and slop/refine-census.ts
// (boundary refinement).
//
// Equal masses at rest at (−1/2, 0), (1/2, 0), (x, y), in the center-of-mass
// frame, rescaled to energy E (NBodySystem.scaleToEnergy), so (x, y) only
// chooses the starting shape. The word lists the middle bodies (1-based).
// Other masses (`masses` in the options): censusState, from any brake state,
// e.g. a point of the escape engine's disk (slop/census-disc.ts).
//
// Trust: two integrations, at tolerances TOL_A (1e-10) and TOL_B (1e-13),
// advanced together and compared every CHECK_DT. The difference estimates the
// error of the looser run (and over-estimates that of the tighter one, whose
// word we keep). We stop at the first of:
//   diverged    max |q_A − q_B| > DIVERGE · size (size = largest pair distance)
//   disagree    the two runs' syzygy words differ
//   doubtful    a syzygy whose middle body is decided by a distance gap
//               (longest − second-longest pair distance) under MARGIN × error.
//               trust "position" (default): the error is max |q_A − q_B| at the
//               checks around it. trust "gap" (docs/plans/syzygy-trust.md): the
//               error is that of the gap itself, |g_A − g_B|, each run's gap taken
//               at its own crossing (pairs ordered by B), and at least GAP_FLOOR × size.
//               With trust "gap" also: a near miss, a turning point of the signed
//               area Δ (a zero of Δ̇) whose value Δ/size² is under MARGIN × its
//               difference between the runs (at least GAP_FLOOR), or a turning point
//               only one run has. Then the runs can't tell whether two syzygies
//               happen there or none (docs/plans/syzygy-trust.md §7).
//   collision   closest approach under COLLIDE · size (not when regularizing)
//   escape      a body escapes for good (then the word is a binary's ijij… forever)
//   failed      the integrator gave up, took more than MAX_STEPS steps, or
//               (with maxSeconds) ran out of wall-clock time
//   time limit  t = tMax
//   complete    `first` letters trusted
// and keep the tighter run's syzygies before the stopping time.

import { signedArea, signedAreaRate, SyzygyDetector, type Syzygy } from "../src/coords/syzygy.ts";
import { EventLocator } from "../src/integrate/events.ts";
import { Dop853 } from "../src/integrate/dop853.ts";
import type { Stepper } from "../src/integrate/types.ts";
import { NBodySystem } from "../src/model/nbody.ts";
import { RegularizedStepper } from "../src/regularize/switching.ts";

export const TOL_A = 1e-10, TOL_B = 1e-13, TOL_C = 1e-14;
export const CHECK_DT = 0.05;   // compare the two runs this often
// The word is what we trust, not the trajectory: errors may grow as long as no
// syzygy decision is in doubt. |q_A − q_B| bounds the error of the kept (tighter)
// run. DIVERGE caps it where the linear picture of error growth stops being
// believable; COLLIDE is where double precision itself gives out. (A first try
// with DIVERGE = 1e-6, MARGIN = 100, COLLIDE = 1e-4 stopped almost every start
// within t ≈ 4, at the first few close encounters.)
export const DIVERGE = 1e-3;    // relative difference that ends trust
export const MARGIN = 10;       // middle-body gap must exceed MARGIN × error estimate
export const COLLIDE = 1e-7;    // relative closest approach that ends trust
// Trust "gap": the two runs' gaps could agree closely by chance, so their
// difference is not taken below this times the size (about B's tolerance).
export const GAP_FLOOR = 1e-13;
// A run that neither fails nor gets anywhere (seen with regularization) would
// hold up its worker forever; normal runs take 10³–10⁴ steps.
export const MAX_STEPS = 1e6;

export const REASONS = ["complete", "time limit", "escape", "diverged", "disagree", "doubtful", "collision", "failed"] as const;
export type Reason = (typeof REASONS)[number];

export interface CensusOptions {
  /** Every start is scaled to this energy. */
  readonly energy: number;
  /** Stop once this many syzygies are trusted ("complete"). */
  readonly first: number;
  /** Stop at this time ("time limit"). */
  readonly tMax: number;
  /** Integrate with RegularizedStepper (Levi-Civita for a close pair); drops the collision rule. */
  readonly regularize: boolean;
  /** Also integrate at TOL_C and report whether it contradicts the trusted word. */
  readonly validate: boolean;
  /** Wall-clock budget per start, in seconds; past it the start is "failed". Default: none. */
  readonly maxSeconds?: number;
  /** The error a middle-body gap is compared with: "position" (default) or "gap" (see above). */
  readonly trust?: "position" | "gap";
  /** The masses (default 1, 1, 1). */
  readonly masses?: readonly [number, number, number];
}

export interface Result {
  word: string; tTrust: number; reason: Reason; rMin: number;
  /** With validate: letters of the word the TOL_C run reached, and whether they all agree. */
  check?: { letters: number; agree: boolean };
}

// One system per mass triple (a worker keeps using the same one).
const systems = new Map<string, NBodySystem>();
function systemOf(masses: readonly number[] = [1, 1, 1]): NBodySystem {
  const key = masses.join(",");
  let s = systems.get(key);
  if (!s) { s = new NBodySystem({ masses: [...masses] }); systems.set(key, s); }
  return s;
}

/** The free-fall region: x ≥ 0, y ≥ 0, (x + 1/2)² + y² ≤ 1. */
export const inRegion = (x: number, y: number) => x >= 0 && y >= 0 && (x + 0.5) ** 2 + y * y <= 1;

// --- one run: a stepper with its syzygies and closest approach -------------------------------------

class Track {
  readonly stepper: Stepper;
  readonly detector = new SyzygyDetector();
  readonly syzygies: Syzygy[] = [];
  /** Turning points of Δ (zeros of Δ̇): time and Δ / size². Watched only if asked. */
  readonly turns: { t: number; v: number }[] = [];
  private readonly turnLocator: EventLocator | null;
  rMin = Infinity;
  failed = false;
  steps = 0;
  private readonly out = new Float64Array(12);
  private readonly deadline: number; // performance.now() past which the run counts as failed

  constructor(system: NBodySystem, y0: Float64Array, tol: number, regularize: boolean, deadline: number, watchTurns = false) {
    this.deadline = deadline;
    this.turnLocator = watchTurns ? new EventLocator({ g: (_t, y) => signedAreaRate(y) }, 12) : null;
    this.turnLocator?.begin(0, y0);
    const tols = { rtol: tol, atol: tol };
    this.stepper = regularize ? new RegularizedStepper(system, tols) : new Dop853(system, tols);
    this.stepper.reset(0, y0);
    this.detector.begin(0, y0); // a brake start is never collinear (y > 0)
  }

  /** Step until the last step contains t; return the state at t (shared buffer). */
  advance(t: number): Float64Array {
    while (!this.failed && this.stepper.t < t) {
      if (this.stepper.step() !== "ok" || ++this.steps > MAX_STEPS) { this.failed = true; break; }
      if ((this.steps & 255) === 0 && performance.now() > this.deadline) { this.failed = true; break; }
      this.syzygies.push(...this.detector.scan(this.stepper));
      if (this.turnLocator !== null) for (const c of this.turnLocator.scan(this.stepper)) this.turns.push({ t: c.t, v: signedArea(c.y) / size(c.y) ** 2 });
      const q = this.stepper.y;
      this.rMin = Math.min(this.rMin, dist(q, 0, 1), dist(q, 0, 2), dist(q, 1, 2));
    }
    if (this.failed) this.out.set(this.stepper.y); else this.stepper.interpolate(t, this.out);
    return this.out;
  }
}

const dist = (q: Float64Array, i: number, j: number) => Math.hypot(q[2 * i]! - q[2 * j]!, q[2 * i + 1]! - q[2 * j + 1]!);
const size = (q: Float64Array) => Math.max(dist(q, 0, 1), dist(q, 0, 2), dist(q, 1, 2));

/** Gap between the longest and second-longest pair distance: how clearly the middle body is decided. */
function middleGap(q: Float64Array): number {
  const d = [dist(q, 0, 1), dist(q, 0, 2), dist(q, 1, 2)].sort((a, b) => b - a);
  return d[0]! - d[1]!;
}

/**
 * Trust "gap": the gap of configuration b and its error |g_a − g_b|, with
 * the longest and second-longest pairs those of b (each run's state at its own
 * crossing of the same syzygy).
 */
function gapAndError(a: Float64Array, b: Float64Array): { gap: number; error: number } {
  const da = [dist(a, 0, 1), dist(a, 0, 2), dist(a, 1, 2)], db = [dist(b, 0, 1), dist(b, 0, 2), dist(b, 1, 2)];
  const [L, S] = [0, 1, 2].sort((u, v) => db[v]! - db[u]!) as [number, number, number];
  const gap = db[L]! - db[S]!;
  return { gap, error: Math.abs(da[L]! - da[S]! - gap) };
}

/**
 * Body that has escaped for good (hyperbolic relative to a bound pair, far and
 * leaving), or −1. "Far" is relative to the starting size L0.
 */
function escapedBody(y: Float64Array, L0: number, m: Float64Array): number {
  for (let k = 0; k < 3; k++) {
    const i = (k + 1) % 3, j = (k + 2) % 3;
    const mi = m[i]!, mj = m[j]!, mk = m[k]!, Mij = mi + mj;
    const cx = (mi * y[2 * i]! + mj * y[2 * j]!) / Mij, cy = (mi * y[2 * i + 1]! + mj * y[2 * j + 1]!) / Mij;
    const ux = (mi * y[6 + 2 * i]! + mj * y[6 + 2 * j]!) / Mij, uy = (mi * y[6 + 2 * i + 1]! + mj * y[6 + 2 * j + 1]!) / Mij;
    const Rx = y[2 * k]! - cx, Ry = y[2 * k + 1]! - cy, Vx = y[6 + 2 * k]! - ux, Vy = y[6 + 2 * k + 1]! - uy;
    const R = Math.hypot(Rx, Ry), rij = dist(y, i, j);
    if (R < 5 * L0 || R < 10 * rij || Rx * Vx + Ry * Vy <= 0) continue;
    // Jacobi energies: body k against the pair's center of mass, and the pair itself (equal masses:
    // μ = 2/3, m_k·M_ij = 2; μ_ij = 1/2, m_i·m_j = 1).
    const mu = (mk * Mij) / (mk + Mij), Eout = 0.5 * mu * (Vx * Vx + Vy * Vy) - (mk * Mij) / R;
    const vx = y[6 + 2 * i]! - y[6 + 2 * j]!, vy = y[6 + 2 * i + 1]! - y[6 + 2 * j + 1]!;
    const Epair = 0.5 * ((mi * mj) / Mij) * (vx * vx + vy * vy) - (mi * mj) / rij;
    if (Eout > 0 && Epair < 0) return k;
  }
  return -1;
}

/** The trusted syzygy word of the start (x, y) (y > 0, inside the region). */
export function censusStart(x: number, y: number, options: CensusOptions): Result {
  const system = systemOf(options.masses);
  const y0 = Float64Array.of(-0.5, 0, 0.5, 0, x, y, 0, 0, 0, 0, 0, 0);
  system.toCenterOfMassFrame(y0, y0);
  system.scaleToEnergy(y0, options.energy, y0);
  return censusState(y0, options);
}

/** The trusted syzygy word of a start given as its state [q | v] (12 numbers, energy options.energy, not collinear). */
export function censusState(y0: Float64Array, options: CensusOptions): Result {
  const { first: FIRST, tMax, regularize, validate } = options;
  const system = systemOf(options.masses);
  const deadline = options.maxSeconds === undefined ? Infinity : performance.now() + 1000 * options.maxSeconds;
  const L0 = size(y0);
  const gapRule = options.trust === "gap";
  const A = new Track(system, y0, TOL_A, regularize, deadline, gapRule), B = new Track(system, y0, TOL_B, regularize, deadline, gapRule);
  const C = validate ? new Track(system, y0, TOL_C, regularize, deadline) : null;
  let tTrust = tMax, reason: Reason = "time limit";
  let errPrev = 0, tPrev = 0, checked = 0; // B's syzygies before index `checked` have been vetted
  let turnsChecked = 0; //                     likewise B's turning points of Δ (trust "gap")

  for (let t = CHECK_DT; ; t = Math.min(tMax, t + CHECK_DT)) {
    const a = A.advance(t), b = B.advance(t);
    C?.advance(t); // only checks; its failure stops nothing
    if (A.failed || B.failed) { tTrust = Math.min(A.stepper.t, B.stepper.t); reason = "failed"; break; }
    let err = 0;
    for (let k = 0; k < 6; k++) err = Math.max(err, Math.abs(a[k]! - b[k]!));
    const L = size(b);
    // Vet the syzygies up to t (each run's last step may reach past t, and may
    // already hold later ones: those wait for the next check), using the larger
    // error estimate of the two ends of (tPrev, t].
    let stop: { t: number; reason: Reason } | null = null;
    const nA = A.syzygies.filter((z) => z.t <= t).length, nB = B.syzygies.filter((z) => z.t <= t).length;
    for (; checked < Math.min(FIRST, Math.max(nA, nB)) && stop === null; checked++) { // letters past FIRST don't matter
      const z = B.syzygies[checked], twin = A.syzygies[checked], e = Math.max(err, errPrev);
      // The letters must agree in order (crossing times may drift as errors grow; that doesn't change the word).
      if (z === undefined || twin === undefined || checked >= nA || checked >= nB || twin.middle !== z.middle) {
        stop = { t: Math.min(z?.t ?? Infinity, twin?.t ?? Infinity), reason: "disagree" };
      } else if (options.trust === "gap") {
        const { gap, error } = gapAndError(twin.y, z.y);
        if (gap < MARGIN * Math.max(error, GAP_FLOOR * size(z.y))) stop = { t: z.t, reason: "doubtful" };
      } else if (middleGap(z.y) < MARGIN * e) stop = { t: z.t, reason: "doubtful" };
    }
    // Near misses (trust "gap"): turning points of Δ up to t, matched in order.
    if (gapRule) {
      const mA = A.turns.filter((u) => u.t <= t).length, mB = B.turns.filter((u) => u.t <= t).length;
      for (; turnsChecked < Math.max(mA, mB); turnsChecked++) {
        const u = B.turns[turnsChecked], twin = A.turns[turnsChecked];
        let near: number | null = null;
        if (u === undefined || twin === undefined || turnsChecked >= mA || turnsChecked >= mB) near = Math.min(u?.t ?? Infinity, twin?.t ?? Infinity);
        else if (Math.abs(u.v) < MARGIN * Math.max(Math.abs(u.v - twin.v), GAP_FLOOR)) near = u.t;
        if (near !== null) { if (stop === null || near < stop.t) stop = { t: near, reason: "doubtful" }; break; }
      }
    }
    // A stop after the FIRST-th syzygy doesn't matter: the word is complete.
    const last = checked >= FIRST ? B.syzygies[FIRST - 1] : undefined; // (a stop in the loop above still advances `checked`)
    if (stop !== null && !(last !== undefined && stop.t > last.t)) { tTrust = stop.t; reason = stop.reason; break; }
    if (checked >= FIRST) { tTrust = B.syzygies[FIRST - 1]!.t; reason = "complete"; break; }
    if (err > DIVERGE * L) { tTrust = tPrev; reason = "diverged"; break; }
    if (!regularize && B.rMin < COLLIDE * L) { tTrust = tPrev; reason = "collision"; break; }
    if (escapedBody(b, L0, system.masses) >= 0) { tTrust = t; reason = "escape"; break; }
    if (t >= tMax) break;
    errPrev = err; tPrev = t;
  }
  // Keep the tighter run's syzygies strictly before the stopping time (all FIRST if complete).
  const kept = reason === "complete" ? B.syzygies.slice(0, FIRST) : B.syzygies.filter((z) => z.t < tTrust);
  const word = kept.map((z) => String(z.middle + 1)).join("");
  const result: Result = { word, tTrust: Math.round(tTrust * 1000) / 1000, reason, rMin: B.rMin };
  if (C !== null) {
    const cw = C.syzygies.map((z) => String(z.middle + 1)).join(""), n = Math.min(word.length, cw.length);
    result.check = { letters: n, agree: word.slice(0, n) === cw.slice(0, n) };
  }
  return result;
}
