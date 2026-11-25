// H_k and Newton for any three masses (h.ts and newton.ts are hard-wired to 3:4:2 through
// src/sections/brake-342.ts). Same setup: A at (−½, 0), B at (½, 0), C at (x, y), all at rest,
// energy E = −M^{5/3}/2 so times are in crossing times. The section is the peaks of I.

import { EventLocator, freeFallStart, NBodySystem, RegularizedStepper } from "../../../src/index.ts";
import { shape, type SectionPoint } from "../../../src/sections/brake-342.ts"; // shape() uses no masses

export class BrakeProblem {
  readonly system: NBodySystem;
  readonly energy: number;
  readonly masses: number[];
  constructor(masses: number[]) {
    this.masses = masses;
    this.system = new NBodySystem({ masses });
    this.energy = -(masses.reduce((a, b) => a + b, 0) ** (5 / 3)) / 2;
  }

  /** The first k returns (peaks of I) of the rest start (x, y): section points and times. Throws if the run stops first. */
  returns(x: number, y: number, k: number, tol = 1e-13): { points: SectionPoint[]; times: number[] } {
    const sys = this.system, m = sys.masses;
    const st = new RegularizedStepper(sys, { rtol: tol, atol: tol });
    const Idot = (_: number, s: Float64Array) => { let d = 0; for (let i = 0; i < 3; i++) d += m[i]! * (s[2 * i]! * s[6 + 2 * i]! + s[2 * i + 1]! * s[6 + 2 * i + 1]!); return 2 * d; };
    const Iddot = (_: number, s: Float64Array) => 4 * sys.kineticEnergy(s.subarray(6)) - 2 * sys.forceFunction(s.subarray(0, 6));
    const events = new EventLocator({ g: Idot, slope: Iddot }, 12);
    const y0 = freeFallStart(sys, x, y, this.energy).y0;
    const size0 = Math.hypot(y0[2]! - y0[0]!, y0[3]! - y0[1]!);
    st.reset(0, y0);
    events.begin(0, st.y);
    const points: SectionPoint[] = [], times: number[] = [];
    const tMax = 6 * k + 6; // crossing times; returns come about every 1–2
    while (points.length < k) {
      if (st.t >= tMax) throw new Error(`(${x}, ${y}): ${points.length} returns by t = ${tMax}`);
      if (st.step(tMax) !== "ok") throw new Error(`(${x}, ${y}): integrator stopped at t = ${st.t}`);
      const q = st.y;
      const far = Math.max(Math.hypot(q[2]! - q[0]!, q[3]! - q[1]!), Math.hypot(q[4]! - q[0]!, q[5]! - q[1]!), Math.hypot(q[4]! - q[2]!, q[5]! - q[3]!));
      if (far > 20 * size0) throw new Error(`(${x}, ${y}): escape after ${points.length} returns`);
      for (const c of events.scan(st)) if (c.direction === -1 && points.length < k) { points.push(shape(c.y)); times.push(c.t); }
    }
    return { points, times };
  }

  /** H_k(x, y) = (ẋ′, ẏ′) at the k-th return. */
  H(x: number, y: number, k: number): [number, number] {
    const p = this.returns(x, y, k).points[k - 1]!;
    return [p[2], p[3]];
  }

  /** Newton on H_k, as in newton.ts. */
  newton(x: number, y: number, k: number, { h = 1e-6, target = 1e-11, maxSteps = 15 } = {}) {
    const size = (v: number[]) => Math.max(Math.abs(v[0]!), Math.abs(v[1]!));
    let f = this.H(x, y, k);
    const iterates = [{ x, y, residual: size(f) }];
    while (size(f) >= target && iterates.length <= maxSteps) {
      const px = this.H(x + h, y, k), mx = this.H(x - h, y, k), py = this.H(x, y + h, k), my = this.H(x, y - h, k);
      const a = (px[0] - mx[0]) / (2 * h), b = (py[0] - my[0]) / (2 * h);
      const c = (px[1] - mx[1]) / (2 * h), d = (py[1] - my[1]) / (2 * h);
      const det = a * d - b * c;
      x += (-f[0] * d + b * f[1]) / det;
      y += (-a * f[1] + c * f[0]) / det;
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error("Newton step not finite");
      f = this.H(x, y, k);
      iterates.push({ x, y, residual: size(f) });
    }
    const last = iterates[iterates.length - 1]!;
    return { ...last, converged: last.residual < target, iterates };
  }
}
