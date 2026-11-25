// One published orbit, integrated over a fundamental piece and extended by its
// symmetry. Shared by the page (main.ts) and the index builder (build-index.ts).
//
// The integrator is the repo's: RegularizedStepper (DOP853, switching to
// Levi-Civita coordinates for a close pair; identical to plain DOP853 while the
// bodies are apart), rtol = atol = 1e-14, started from initialState() of the
// published numbers, in the center-of-mass frame.
//
// Each orbit is integrated over the shortest piece its symmetry allows, and the
// rest of the period is that piece moved by the symmetry:
//   choreo    τ = T/3, y(T/3) = P y(0) for a cyclic relabelling P of the bodies,
//             so q_i(t + T/3) = q_{σ(i)}(t). (data-sources.md checks this too.)
//   brake     τ = T/2, free fall: the bodies are at rest again at T/2 and retrace
//             their paths, q(T/2 + s) = q(T/2 − s).
//   relative  τ = T, y(T) = R(θ) y(0): drawn turned by θ each period (inertial
//             frame), or as R(−θ t/T) q(t), where it closes (rotating frame).
//   periodic  τ = T.
// Unstable orbits lose digits exponentially in time, so the short piece is what
// lets the long Hristov, Simó and free-fall orbits close in double precision.
// `closure` is measured on the piece: max |y(τ) − g y(0)| / max |y(0)|.

import { initialState, runLength, type InitialCondition, type InitialConditionSet } from "../../src/ics/initial-conditions.ts";
import { TraceState, traceTo } from "../../src/integrate/trace.ts";
import { NBodySystem } from "../../src/model/nbody.ts";
import { RegularizedStepper } from "../../src/regularize/switching.ts";

export type Mode = "choreo" | "brake" | "relative" | "periodic";
export type Perm = readonly [number, number, number];
export const TOLERANCE = 1e-14;

export interface Symmetry {
  readonly mode: Mode;
  /** choreo: q_i(T/3) = q_{perm[i]}(0). */
  readonly perm?: Perm;
}

export class Orbit {
  readonly system: NBodySystem;
  readonly masses: number[];
  readonly y0: Float64Array;
  readonly T: number;
  readonly theta: number;
  readonly mode: Mode;
  readonly perm: Perm;
  /** Length of the fundamental piece. */
  readonly tau: number;
  /** Time after which the drawn picture repeats (Infinity: relative, inertial frame). */
  get repeat(): number {
    if (this.mode === "choreo") return 3 * this.tau;
    if (this.mode === "brake") return 2 * this.tau;
    if (this.mode === "relative" && !this.rotating) return Infinity;
    return this.tau;
  }
  /** Relative periodic orbits: draw in the frame turning by θ per period. */
  rotating = true;

  // The piece, sampled by distance travelled: times and body positions (6 per sample).
  private ts = new Float64Array(2048);
  private qs = new Float64Array(2048 * 6);
  count = 0;
  done = false;
  failure: string | null = null;
  closure = Number.NaN;

  private readonly stepper: RegularizedStepper;
  private readonly trace: TraceState;
  private readonly ds: number;

  constructor(set: InitialConditionSet, ic: InitialCondition, symmetry: Symmetry, span: number) {
    const { masses, y0 } = initialState(set, ic);
    this.masses = masses;
    this.system = new NBodySystem({ masses });
    this.system.toCenterOfMassFrame(y0, y0);
    this.y0 = y0;
    const { period, rotation } = runLength(ic);
    if (period === undefined) throw new Error(`${ic.name}: no period`);
    this.T = period;
    this.theta = rotation ?? 0;
    this.mode = symmetry.mode;
    this.perm = symmetry.perm ?? [0, 1, 2];
    this.tau = this.mode === "choreo" ? period / 3 : this.mode === "brake" ? period / 2 : period;
    this.stepper = new RegularizedStepper(this.system, { rtol: TOLERANCE, atol: TOLERANCE });
    this.stepper.reset(0, y0);
    this.trace = new TraceState(12);
    this.trace.begin(0, y0);
    this.ds = 0.0012 * span;
    this.push(0, y0);
  }

  private push(t: number, y: Float64Array): void {
    if (this.count === this.ts.length) {
      const ts = new Float64Array(this.ts.length * 2), qs = new Float64Array(this.qs.length * 2);
      ts.set(this.ts); qs.set(this.qs);
      this.ts = ts; this.qs = qs;
    }
    this.ts[this.count] = t;
    for (let k = 0; k < 6; k++) this.qs[6 * this.count + k] = y[k]!;
    this.count++;
  }

  /** Time of the piece integrated so far. */
  get reached(): number { return this.ts[this.count - 1]!; }

  /** Integrate the piece up to time min(t, τ). */
  advance(t: number): void {
    if (this.done || this.failure !== null) return;
    const end = Math.min(t, this.tau);
    if (end <= this.reached) return;
    let status: string;
    try {
      status = traceTo(this.stepper, end, this.trace, (tt, y) => this.push(tt, y), {
        ds: this.ds, dtMax: this.tau / 400, positions: 6,
      });
    } catch (err) {
      status = err instanceof Error ? err.message : String(err);
    }
    if (status !== "ok") { this.failure = status; return; }
    if (end === this.tau) this.finish();
  }

  private finish(): void {
    this.done = true;
    const y = new Float64Array(12), target = new Float64Array(12);
    this.stepper.interpolate(this.tau, y);
    if (this.mode === "choreo") {
      for (let i = 0; i < 3; i++) {
        const j = this.perm[i]!;
        target[2 * i] = this.y0[2 * j]!; target[2 * i + 1] = this.y0[2 * j + 1]!;
        target[6 + 2 * i] = this.y0[6 + 2 * j]!; target[7 + 2 * i] = this.y0[7 + 2 * j]!;
      }
    } else if (this.mode === "brake") {
      target.set(this.y0.subarray(0, 6)); // positions are free; velocities must vanish
      for (let k = 0; k < 6; k++) y[k] = target[k]!;
    } else {
      this.system.rotateAboutCenterOfMass(this.y0, this.theta, target);
    }
    let e = 0, scale = 0;
    for (let k = 0; k < 12; k++) { e = Math.max(e, Math.abs(y[k]! - target[k]!)); scale = Math.max(scale, Math.abs(this.y0[k]!)); }
    this.closure = e / scale;
  }

  // --- positions at any time, from the piece and the symmetry -----------------------------

  /** Body index read for body i in piece n (choreographies relabel by σ^n). */
  private source(n: number, i: number): number {
    if (this.mode !== "choreo") return i;
    let j = i;
    for (let r = ((n % 3) + 3) % 3; r > 0; r--) j = this.perm[j]!;
    return j;
  }

  /** Angle to turn piece n's positions by at local time s. */
  private angle(n: number, s: number): number {
    if (this.mode !== "relative") return 0;
    return this.rotating ? (-this.theta * s) / this.T : this.theta * n;
  }

  /** Positions on the piece at local time s, by linear interpolation of the samples. */
  private local(s: number, out: Float64Array): void {
    let lo = 0, hi = this.count - 1;
    if (s >= this.ts[hi]!) { for (let k = 0; k < 6; k++) out[k] = this.qs[6 * hi + k]!; return; }
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (this.ts[mid]! <= s) lo = mid; else hi = mid; }
    const a = this.ts[lo]!, b = this.ts[hi]!, w = b > a ? (s - a) / (b - a) : 0;
    for (let k = 0; k < 6; k++) out[k] = this.qs[6 * lo + k]! * (1 - w) + this.qs[6 * hi + k]! * w;
  }

  private readonly tmp = new Float64Array(6);

  /** Write the drawn positions of piece n at local time s (as integrated) into out. */
  private place(n: number, s: number, raw: Float64Array, out: Float64Array, o = 0): void {
    const a = this.angle(n, s), c = Math.cos(a), sn = Math.sin(a);
    for (let i = 0; i < 3; i++) {
      const j = this.source(n, i), x = raw[2 * j]!, y = raw[2 * j + 1]!;
      out[o + 2 * i] = c * x - sn * y;
      out[o + 2 * i + 1] = sn * x + c * y;
    }
  }

  /** Piece index and local (integration) time of global time t. */
  private split(t: number): [number, number] {
    const n = Math.floor(t / this.tau);
    let s = t - n * this.tau;
    if (this.mode === "brake" && n % 2 !== 0) s = this.tau - s;
    return [n, s];
  }

  /** Positions [x1, y1, x2, y2, x3, y3] at global time t (needs the piece integrated that far). */
  positionsAt(t: number, out: Float64Array): void {
    const [n, s] = this.split(t);
    this.local(s, this.tmp);
    this.place(n, s, this.tmp, out);
  }

  /**
   * The drawn paths between global times a < b: per sample, the six coordinates
   * (all three bodies), appended to `out` as a flat list. Endpoints are interpolated.
   */
  path(a: number, b: number, out: number[] = []): number[] {
    const buf = new Float64Array(6), raw = new Float64Array(6);
    const emitAt = (n: number, s: number) => {
      this.local(s, raw); this.place(n, s, raw, buf);
      for (let k = 0; k < 6; k++) out.push(buf[k]!);
    };
    const emitSample = (n: number, idx: number) => {
      this.place(n, this.ts[idx]!, this.qs.subarray(6 * idx, 6 * idx + 6), buf);
      for (let k = 0; k < 6; k++) out.push(buf[k]!);
    };
    for (let n = Math.floor(a / this.tau); n * this.tau < b; n++) {
      const la = Math.max(a, n * this.tau) - n * this.tau, lb = Math.min(b, (n + 1) * this.tau) - n * this.tau;
      if (!(lb > la)) continue;
      const reversed = this.mode === "brake" && n % 2 !== 0;
      const s0 = reversed ? this.tau - la : la, s1 = reversed ? this.tau - lb : lb;
      const lo = Math.min(s0, s1), hi = Math.max(s0, s1);
      const i0 = this.firstAfter(lo), i1 = this.firstAfter(hi); // samples strictly inside (lo, hi)
      emitAt(n, s0);
      if (!reversed) for (let i = i0; i < i1 && this.ts[i]! < hi; i++) emitSample(n, i);
      else for (let i = i1 - 1; i >= i0; i--) if (this.ts[i]! < hi) emitSample(n, i);
      emitAt(n, s1);
    }
    return out;
  }

  /** Index of the first sample with time > s. */
  private firstAfter(s: number): number {
    let lo = 0, hi = this.count;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (this.ts[mid]! <= s) lo = mid + 1; else hi = mid; }
    return lo;
  }
}
