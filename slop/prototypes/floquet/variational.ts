// Prototype: monodromy matrices and Floquet multipliers. See NOTES.md.
//
// Two ways to get the monodromy M = Dφ_T of a periodic orbit:
//   - Cartesian: y = [q | v] with the variational equation Φ′ = [[0, I], [H, 0]] Φ,
//     H = ∂a/∂q (exact, Newtonian). Breaks down near collisions.
//   - Lemaître: the globally regularized system (src/regularize/lemaitre.ts), x, ξ ∈ ℂ²
//     as 8 reals, with Φ′ = Df Φ, Df by central differences of the vector field. Smooth
//     through binary collisions. After one period the lift may come back to a different
//     lift of the start (one of 16): we find which, σ, and use σ⁻¹ Φ.
// Then the trace test reads off the two nontrivial pairs of multipliers.

import { Dop853 } from "../../../src/integrate/dop853.ts";
import type { OdeSystem } from "../../../src/integrate/types.ts";
import type { NBodySystem } from "../../../src/model/nbody.ts";
import { LemaitreThreeBody } from "../../../src/regularize/lemaitre.ts";
import { landAtTime, type RegularizedSystem } from "../../../src/regularize/physical-time.ts";

export type Matrix = number[][]; // row-major

// --- Cartesian -----------------------------------------------------------------------------------

/** [y (4N) | Φ (4N × 4N, row-major)]: the N-body flow and its linearization. Newtonian only. */
export class CartesianVariational implements OdeSystem {
  readonly dimension: number;
  readonly errorDimension: number;
  private readonly n: number; // 4N
  private readonly H: Float64Array; // 2N × 2N, ∂a/∂q
  readonly system: NBodySystem;

  constructor(system: NBodySystem) {
    this.system = system;
    if (system.exponent !== 1) throw new RangeError("Newtonian only");
    this.n = system.dimension;
    this.dimension = this.n + this.n * this.n;
    this.errorDimension = this.n;
    this.H = new Float64Array((this.n / 2) ** 2);
  }

  rhs(t: number, y: Float64Array, out: Float64Array): void {
    const n = this.n, d = n / 2;
    this.system.rhs(t, y.subarray(0, n), out.subarray(0, n));
    this.hessian(y);
    // Rows 0..d−1 of Φ′ are rows d..n−1 of Φ; rows d..n−1 are H times rows 0..d−1.
    for (let r = 0; r < d; r++) for (let c = 0; c < n; c++) out[n + r * n + c] = y[n + (r + d) * n + c]!;
    for (let r = 0; r < d; r++) for (let c = 0; c < n; c++) {
      let s = 0;
      for (let k = 0; k < d; k++) s += this.H[r * d + k]! * y[n + k * n + c]!;
      out[n + (r + d) * n + c] = s;
    }
  }

  /** H = ∂a/∂q at y: for each pair, a_i += m_j (q_j − q_i)/r³, so ∂a_i/∂q_j = m_j K, K = I/r³ − 3 d dᵀ/r⁵. */
  private hessian(y: Float64Array): void {
    const N = this.system.bodies, d = 2 * N, H = this.H, m = this.system.masses;
    H.fill(0);
    const add = (row: number, col: number, f: number, K: number[]) => {
      H[(2 * row) * d + 2 * col] += f * K[0]!; H[(2 * row) * d + 2 * col + 1] += f * K[1]!;
      H[(2 * row + 1) * d + 2 * col] += f * K[2]!; H[(2 * row + 1) * d + 2 * col + 1] += f * K[3]!;
    };
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      const dx = y[2 * j]! - y[2 * i]!, dy = y[2 * j + 1]! - y[2 * i + 1]!, r2 = dx * dx + dy * dy, r = Math.sqrt(r2);
      const r3 = r2 * r, r5 = r3 * r2;
      const K = [1 / r3 - (3 * dx * dx) / r5, -(3 * dx * dy) / r5, -(3 * dx * dy) / r5, 1 / r3 - (3 * dy * dy) / r5];
      add(i, j, m[j]!, K); add(i, i, -m[j]!, K);
      add(j, i, m[i]!, K); add(j, j, -m[i]!, K);
    }
  }
}

export interface Monodromy {
  readonly M: Matrix;
  /** How well the orbit closes: max |y(T) − y(0)| (Cartesian), or |w(T) − σ w(0)| (Lemaître). */
  readonly closure: number;
  /** ‖M f − f‖ / ‖f‖ for the vector field f at the start: f must be an eigenvector with eigenvalue 1. */
  readonly flowCheck: number;
}

/** Monodromy of the orbit through y0 = [q | v] with period T, by Cartesian variational equations. */
export function monodromyCartesian(system: NBodySystem, y0: Float64Array, T: number, tol = 1e-13): Monodromy {
  const sys = new CartesianVariational(system), n = system.dimension;
  const s0 = new Float64Array(sys.dimension);
  s0.set(y0);
  for (let k = 0; k < n; k++) s0[n + k * n + k] = 1;
  const st = new Dop853(sys, { rtol: tol, atol: tol });
  st.reset(0, s0);
  while (st.t !== T) {
    const status = st.step(T);
    if (status !== "ok") throw new Error(`monodromyCartesian: ${status} at t = ${st.t}`);
  }
  const M = Array.from({ length: n }, (_, r) => Array.from(st.y.subarray(n + r * n, n + (r + 1) * n)));
  let closure = 0;
  for (let k = 0; k < n; k++) closure = Math.max(closure, Math.abs(st.y[k]! - y0[k]!));
  const f = new Float64Array(n);
  system.rhs(0, y0, f);
  return { M, closure, flowCheck: eigenCheck(M, Array.from(f)) };
}

// --- Lemaître ------------------------------------------------------------------------------------

/** [w (9) | Φ (8 × 8)]: the Lemaître flow in s and the linearization of its x, ξ part. */
export class LemaitreVariational implements RegularizedSystem {
  readonly dimension = 9 + 64;
  readonly errorDimension = 9;
  readonly timeIndex = 8;
  private readonly f = new Float64Array(9);
  private readonly fp = new Float64Array(9);
  private readonly fm = new Float64Array(9);
  private readonly wk = new Float64Array(9);
  private readonly J = new Float64Array(64);
  readonly lem: LemaitreThreeBody;

  constructor(lem: LemaitreThreeBody) { this.lem = lem; }

  timeRate(w: Float64Array): number { return this.lem.timeRate(w.subarray(0, 9)); }
  fromCartesian(y: Float64Array, t: number, out: Float64Array): void { this.lem.fromCartesian(y, t, out); }
  toCartesian(w: Float64Array, out: Float64Array): void { this.lem.toCartesian(w.subarray(0, 9), out); }

  rhs(s: number, y: Float64Array, out: Float64Array): void {
    const w = y.subarray(0, 9);
    this.lem.rhs(s, w, out.subarray(0, 9));
    this.jacobian(s, w);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      let sum = 0;
      for (let k = 0; k < 8; k++) sum += this.J[r * 8 + k]! * y[9 + k * 8 + c]!;
      out[9 + r * 8 + c] = sum;
    }
  }

  /**
   * Df (8 × 8) of the x, ξ part by central differences, step h = ε^{1/3} times the size of
   * the block (x or ξ) the component belongs to: the vector field is a polynomial over
   * S³, so the error is ~h² + ε/h ≈ 1e-10 relative.
   */
  private jacobian(s: number, w: Float64Array): void {
    const nx = Math.hypot(w[0]!, w[1]!, w[2]!, w[3]!), nxi = Math.hypot(w[4]!, w[5]!, w[6]!, w[7]!);
    for (let k = 0; k < 8; k++) {
      const h = 6e-6 * Math.max(k < 4 ? nx : nxi, 1e-300);
      this.wk.set(w);
      this.wk[k] = w[k]! + h;
      this.lem.rhs(s, this.wk, this.fp);
      this.wk[k] = w[k]! - h;
      this.lem.rhs(s, this.wk, this.fm);
      for (let r = 0; r < 8; r++) this.J[r * 8 + k] = (this.fp[r]! - this.fm[r]!) / (2 * h);
    }
  }

  /** The vector field of the x, ξ part at w. */
  field(w: Float64Array): number[] {
    this.lem.rhs(0, w.subarray(0, 9), this.f);
    return Array.from(this.f.subarray(0, 8));
  }
}

/**
 * The deck transformations: linear maps (x, ξ) ↦ (Lx, Lξ) with L = diag(a, b) or
 * antidiag(a, b), a, b ∈ {±1, ±i}, that leave the Cartesian state unchanged. (If
 * Φ(Lx) = Φ(x) for the holomorphic covering map Φ, then ξ = (DΦ)*P becomes L^{−*}ξ, and
 * L^{−*} = L for these unitary L.) Found by testing all 32 candidates on a state w.
 */
export function deckTransformations(lem: LemaitreThreeBody, w: Float64Array): Matrix[] {
  const units: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const out: Matrix[] = [];
  const ref = new Float64Array(12), test = new Float64Array(12), v = new Float64Array(9);
  lem.toCartesian(w, ref);
  for (const anti of [false, true]) for (const a of units) for (const b of units) {
    // L as a real 8 × 8 matrix acting on (Re x1, Im x1, Re x2, Im x2, Re ξ1, …).
    const S = Array.from({ length: 8 }, () => new Array<number>(8).fill(0));
    const place = (row: number, col: number, u: [number, number]) => {
      for (const off of [0, 4]) { // x block, ξ block
        S[off + 2 * row]![off + 2 * col] = u[0]; S[off + 2 * row]![off + 2 * col + 1] = -u[1];
        S[off + 2 * row + 1]![off + 2 * col] = u[1]; S[off + 2 * row + 1]![off + 2 * col + 1] = u[0];
      }
    };
    if (anti) { place(0, 1, a); place(1, 0, b); } else { place(0, 0, a); place(1, 1, b); }
    const sw = apply(S, Array.from(w.subarray(0, 8)));
    v.set(sw); v[8] = w[8]!;
    lem.toCartesian(v, test);
    let diff = 0;
    for (let k = 0; k < 12; k++) diff = Math.max(diff, Math.abs(test[k]! - ref[k]!));
    if (diff < 1e-10 * Math.max(1, ...Array.from(ref, Math.abs))) out.push(S);
  }
  return out;
}

export interface LemaitreMonodromy extends Monodromy {
  /** How many deck transformations were found (should be 16), and which one closed the orbit. */
  readonly decks: number;
  readonly deckIndex: number;
  readonly sEnd: number;
}

/** Monodromy (8 × 8, x, ξ coordinates) of the orbit through the Cartesian y0 (center-of-mass frame) with period T. */
export function monodromyLemaitre(system: NBodySystem, y0: Float64Array, T: number, tol = 1e-13): LemaitreMonodromy {
  const energy = system.energy(y0.subarray(0, 6), y0.subarray(6));
  const lem = new LemaitreThreeBody({ masses: Array.from(system.masses), energy });
  const sys = new LemaitreVariational(lem);
  const s0 = new Float64Array(sys.dimension);
  lem.fromCartesian(y0, 0, s0);
  for (let k = 0; k < 8; k++) s0[9 + k * 8 + k] = 1;
  const w0 = Float64Array.from(s0.subarray(0, 9));
  const st = new Dop853(sys, { rtol: tol, atol: tol });
  st.reset(0, s0);
  const scratch = new Float64Array(sys.dimension);
  for (;;) {
    const status = st.step();
    if (status !== "ok") throw new Error(`monodromyLemaitre: ${status} at s = ${st.t}, t = ${st.y[8]}`);
    if (st.y[8]! >= T) {
      const landed = landAtTime(st, sys, T, scratch);
      if (landed !== "landed") throw new Error(`monodromyLemaitre: landing ${landed}`);
      break;
    }
  }
  const wT = Array.from(st.y.subarray(0, 8));
  const Phi = Array.from({ length: 8 }, (_, r) => Array.from(st.y.subarray(9 + r * 8, 9 + (r + 1) * 8)));
  // Which lift of the start did the orbit come back to?
  const decks = deckTransformations(lem, w0);
  let best = -1, closure = Infinity;
  decks.forEach((S, k) => {
    const sw = apply(S, Array.from(w0.subarray(0, 8)));
    const d = Math.max(...sw.map((v, i) => Math.abs(v - wT[i]!)));
    if (d < closure) { closure = d; best = k; }
  });
  // M = σ⁻¹ Φ; σ is orthogonal (a unitary L as a real matrix), so σ⁻¹ = σᵀ.
  const S = decks[best]!, St = S.map((_, r) => S.map((row) => row[r]!));
  const M = multiply(St, Phi);
  return { M, closure, flowCheck: eigenCheck(M, sys.field(w0)), decks: decks.length, deckIndex: best, sEnd: st.t };
}

// --- linear algebra and the trace test -------------------------------------------------------------

export function multiply(A: Matrix, B: Matrix): Matrix {
  return A.map((row) => B[0]!.map((_, c) => row.reduce((s, a, k) => s + a * B[k]![c]!, 0)));
}

function apply(A: Matrix, v: number[]): number[] {
  return A.map((row) => row.reduce((s, a, k) => s + a * v[k]!, 0));
}

/** ‖M f − f‖ / ‖f‖. */
function eigenCheck(M: Matrix, f: number[]): number {
  const Mf = apply(M, f);
  return Math.hypot(...Mf.map((v, k) => v - f[k]!)) / Math.hypot(...f);
}

const trace = (A: Matrix) => A.reduce((s, row, k) => s + row[k]!, 0);

export interface TraceTest {
  /** T1, T2: λ + 1/λ for the two nontrivial pairs (complex: Krein quartet). */
  readonly T: readonly [number, number] | null;
  readonly complex: boolean;
  readonly stable: boolean;
  /** For a stable pair, λ = e^{±2πiν}; ν ∈ [0, 1/2]. */
  readonly nu: readonly [number, number] | null;
  /** For an unstable pair, the larger |λ|. */
  readonly growth: readonly [number, number] | null;
}

/**
 * The nontrivial multipliers of a symplectic monodromy with `trivial` eigenvalues 1
 * (4 for the 8 × 8 Lemaître one, 8 for the 12 × 12 Cartesian one) and two reciprocal pairs
 * (λ, 1/λ). With T = λ + 1/λ: tr M = trivial + T1 + T2 and
 * tr M² = trivial + (T1² − 2) + (T2² − 2), so T1, T2 solve a quadratic (Kapela–Simó).
 * A pair is on the unit circle iff its T is real with |T| < 2.
 */
export function traceTest(M: Matrix, trivial: number): TraceTest {
  const sum = trace(M) - trivial, sumSq = trace(multiply(M, M)) - trivial + 4;
  const product = (sum * sum - sumSq) / 2, disc = sum * sum - 4 * product;
  if (disc < 0) return { T: null, complex: true, stable: false, nu: null, growth: null };
  const T: [number, number] = [(sum + Math.sqrt(disc)) / 2, (sum - Math.sqrt(disc)) / 2];
  const stable = T.every((t) => Math.abs(t) < 2);
  const nu = stable ? (T.map((t) => Math.acos(t / 2) / (2 * Math.PI)) as [number, number]) : null;
  const growth = T.map((t) => (Math.abs(t) < 2 ? 1 : (Math.abs(t) + Math.sqrt(t * t - 4)) / 2)) as [number, number];
  return { T, complex: false, stable, nu, growth };
}
