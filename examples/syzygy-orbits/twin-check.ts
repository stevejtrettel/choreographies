// Can the live orbit be trusted? A first version, in this page, of
// docs/plans/two-formulation-trust.md: the live run P (switching Levi-Civita,
// viz/live-orbit.ts) is shadowed by a second integration Q of the same start in an
// independent formulation, Lemaître's global regularization (PhysicalTimeStepper +
// LemaitreThreeBody), at the same tolerance, kept up with P as it is drawn.
//   - At every drawn moment: the distance between the two configurations, as a
//     fraction of the size (the largest distance of a body from the center of mass).
//     Above DIVERGED: trust ends ("diverged").
//   - At every syzygy: Q has it too, with the same middle body ("disagree"
//     otherwise), and the gap rule of docs/plans/syzygy-trust.md §3 holds at the two
//     runs' own crossings ("doubtful" otherwise).
// Trust ends at the first failure; the page stops the orbit there.
// Not yet: the near-miss rule (a syzygy pair that one run finds and the other
// doesn't shows up here as "disagree", a little later).

import { LemaitreThreeBody, NBodySystem, PhysicalTimeStepper, SyzygyDetector, type Syzygy } from "../../src/index.ts";

const DIVERGED = 1e-3; // configurations further apart than this fraction of the size
const MARGIN = 10; //     the gap must exceed MARGIN × its error
const GAP_FLOOR = 1e-13; // × size: the least error a gap is credited with
const SLACK = 0.05; //    a syzygy of one run with none in the other this much later: "disagree"

export interface TrustEnd {
  readonly reason: "diverged" | "disagree" | "doubtful" | "failed";
  readonly t: number;
  /** Letters trusted (the first failing letter is letters + 1). */
  readonly letters: number;
  readonly detail: string;
}

const dist = (q: Float64Array, i: number, j: number) => Math.hypot(q[2 * i]! - q[2 * j]!, q[2 * i + 1]! - q[2 * j + 1]!);
const PAIRS = [[0, 1], [0, 2], [1, 2]] as const;
function size(q: Float64Array): number {
  let r = 0;
  for (let i = 0; i < 3; i++) r = Math.max(r, Math.hypot(q[2 * i]!, q[2 * i + 1]!));
  return r;
}

export class TwinCheck {
  private readonly system: NBodySystem;
  private readonly tolerance: number;
  private q: PhysicalTimeStepper | null = null;
  private detector = new SyzygyDetector();
  private qSyzygies: Syzygy[] = [];
  private pSyzygies: Syzygy[] = [];
  private checked = 0;
  private tP = 0;
  private readonly yQ = new Float64Array(12);
  private ended: TrustEnd | null = null;
  /** The latest distance between the runs, as a fraction of the size. */
  distance = 0;

  constructor(masses: readonly number[], tolerance: number) {
    this.system = new NBodySystem({ masses: [...masses] });
    this.tolerance = tolerance;
  }

  /** Start Q at the live run's initial state. */
  start(y0: Float64Array): void {
    const masses = [...this.system.masses];
    this.q = new PhysicalTimeStepper(this.system, (energy) => new LemaitreThreeBody({ masses, energy }), { rtol: this.tolerance, atol: this.tolerance });
    this.q.reset(0, y0);
    this.detector = new SyzygyDetector();
    this.detector.begin(0, y0);
    this.qSyzygies = []; this.pSyzygies = []; this.checked = 0; this.tP = 0;
    this.ended = null; this.distance = 0;
  }

  /** Letters checked and trusted so far. */
  get letters(): number { return this.ended?.letters ?? this.checked; }
  get end(): TrustEnd | null { return this.ended; }

  /** P is drawn at state y, time t: bring Q to t and compare. Returns the end of trust, if it ends here. */
  sample(y: Float64Array, t: number): TrustEnd | null {
    if (this.ended || this.q === null) return this.ended;
    this.tP = t;
    const q = this.q;
    while (q.t < t) {
      const status = q.step();
      if (status !== "ok") return this.stop("failed", t, `the Lemaître run stopped (${status})`);
      this.qSyzygies.push(...this.detector.scan(q));
    }
    if (t > 0) q.interpolate(t, this.yQ); else this.yQ.set(q.y);
    let d = 0;
    for (let i = 0; i < 6; i += 2) d = Math.max(d, Math.hypot(y[i]! - this.yQ[i]!, y[i + 1]! - this.yQ[i + 1]!));
    this.distance = d / size(y);
    if (this.distance > DIVERGED) return this.stop("diverged", t, `the two runs are ${this.distance.toExponential(1)} of the size apart`);
    return this.compare();
  }

  /** P has drawn a syzygy. */
  syzygy(z: Syzygy): TrustEnd | null {
    if (this.ended) return this.ended;
    this.pSyzygies.push(z);
    return this.compare();
  }

  /** Check the syzygies both runs have, in order; and one run's syzygy the other lacks. */
  private compare(): TrustEnd | null {
    const P = this.pSyzygies, Q = this.qSyzygies;
    while (this.checked < Math.min(P.length, Q.length)) {
      const a = P[this.checked]!, b = Q[this.checked]!;
      if (a.middle !== b.middle) return this.stop("disagree", a.t, `syzygy ${this.checked + 1}: middle body ${a.middle + 1} here, ${b.middle + 1} in the Lemaître run`);
      // The gap between the longest and second-longest pair, both runs at their own
      // crossing, the pairs ordered by P; its error estimated by the difference.
      const dp = PAIRS.map(([i, j]) => dist(a.y, i, j)), dq = PAIRS.map(([i, j]) => dist(b.y, i, j));
      const [L, S] = [0, 1, 2].sort((u, v) => dp[v]! - dp[u]!) as [number, number, number];
      const gP = dp[L]! - dp[S]!, gQ = dq[L]! - dq[S]!;
      const error = Math.max(Math.abs(gP - gQ), GAP_FLOOR * size(a.y));
      if (gP < MARGIN * error) return this.stop("doubtful", a.t, `syzygy ${this.checked + 1}: the middle body is decided by a gap of ${gP.toExponential(1)}, its error ${error.toExponential(1)}`);
      this.checked++;
    }
    const nextP = P[this.checked], nextQ = Q[this.checked];
    if (nextP && !nextQ && this.q !== null && this.q.t > nextP.t + SLACK) return this.stop("disagree", nextP.t, `syzygy ${this.checked + 1} at t = ${nextP.t.toFixed(3)} has no match in the Lemaître run`);
    if (nextQ && !nextP && this.tP > nextQ.t + SLACK) return this.stop("disagree", nextQ.t, `the Lemaître run has a syzygy ${this.checked + 1} at t = ${nextQ.t.toFixed(3)} that this run lacks`);
    return null;
  }

  private stop(reason: TrustEnd["reason"], t: number, detail: string): TrustEnd {
    this.ended = { reason, t, letters: this.checked, detail };
    return this.ended;
  }
}
