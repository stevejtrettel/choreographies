// Tests for the shape sphere (src/coords/shape.ts).
//
// Bounds (measured 2026-12-02). Identities and round trips: rounding, a few units in the last place
// of the values involved: 1e-15 and 1e-14 on shapes (|s| = 1, unit 2.2e-16), 1e-14 and 1e-13 on I,
// U, Û and accelerations up to 18 (unit 3.6e-15). Literature values: one unit in the last printed
// place. The integrated collapse, at tolerance 1e-12: about 10× the largest error measured.

import assert from "node:assert/strict";
import test from "node:test";

import { ThreeBodyShape, type Vec3 } from "../src/coords/shape.ts";
import { brakeState } from "../src/ics/brake.ts";
import { Dop853 } from "../src/integrate/dop853.ts";
import { sampleAt } from "../src/integrate/sample.ts";
import { NBodySystem } from "../src/model/nbody.ts";

const close = (a: number, b: number, tol: number, msg: string) =>
  assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b} (diff ${Math.abs(a - b)})`);
const closeVec = (a: ArrayLike<number>, b: ArrayLike<number>, tol: number, msg: string) => {
  for (let k = 0; k < b.length; k++) close(a[k]!, b[k]!, tol, `${msg}[${k}]`);
};
const MASSES = [[1, 1, 1], [1, 2, 10], [3, 4, 5]];
const Q = Float64Array.of(0.3, -0.7, 1.1, 0.4, -0.5, 0.9); // a generic triangle (counterclockwise)

function centered(q: Float64Array, m: readonly number[]): Float64Array {
  const M = m[0]! + m[1]! + m[2]!, out = Float64Array.from(q);
  const cx = (m[0]! * q[0]! + m[1]! * q[2]! + m[2]! * q[4]!) / M, cy = (m[0]! * q[1]! + m[1]! * q[3]! + m[2]! * q[5]!) / M;
  for (let i = 0; i < 3; i++) { out[2 * i] = out[2 * i]! - cx; out[2 * i + 1] = out[2 * i + 1]! - cy; }
  return out;
}
const dist = (q: ArrayLike<number>, i: number, j: number) => Math.hypot(q[2 * i]! - q[2 * j]!, q[2 * i + 1]! - q[2 * j + 1]!);

test("Hopf vector: |w| = I/2, I is the moment of inertia, w3 ∝ signed area", () => {
  for (const m of MASSES) {
    const shape = new ThreeBodyShape(m), sys = new NBodySystem({ masses: m }), w: Vec3 = [0, 0, 0];
    const I = shape.hopf(Q, w), qc = centered(Q, m);
    // Measured: |w| 8.9e-16, I 3.6e-15, w3 8.9e-16.
    close(Math.hypot(...w), I / 2, 1e-14, `m=${m} |w|`);
    close(I, sys.momentOfInertia(qc), 1e-13, `m=${m} I`);
    close(w[2], shape.areaToW3 * shape.signedArea(Q), 1e-14, `m=${m} w3`);
    assert.ok(w[2] > 0, "counterclockwise triangle is in the upper hemisphere");
  }
});

test("shape is invariant under translation, rotation, and scaling; reflection flips s3", () => {
  const shape = new ThreeBodyShape([1, 2, 3]), s0: Vec3 = [0, 0, 0], s1: Vec3 = [0, 0, 0];
  shape.shape(Q, s0);
  const th = 1.234, c = Math.cos(th), sn = Math.sin(th), moved = new Float64Array(6), mirror = new Float64Array(6);
  for (let i = 0; i < 3; i++) {
    const x = Q[2 * i]!, y = Q[2 * i + 1]!;
    moved[2 * i] = 2.5 * (c * x - sn * y) + 7;
    moved[2 * i + 1] = 2.5 * (sn * x + c * y) - 3;
    mirror[2 * i] = x;
    mirror[2 * i + 1] = -y;
  }
  shape.shape(moved, s1);
  // Measured: 2.2e-16 after the rigid motion, 0 after the reflection.
  closeVec(s1, s0, 1e-14, "rigid motion + scaling");
  shape.shape(mirror, s1);
  closeVec(s1, [s0[0], s0[1], -s0[2]], 1e-14, "reflection");
});

test("configuration(s, I) has shape s, moment of inertia I, center of mass 0, same triangle", () => {
  for (const m of MASSES) {
    const shape = new ThreeBodyShape(m), sys = new NBodySystem({ masses: m });
    const s: Vec3 = [0, 0, 0], back: Vec3 = [0, 0, 0], q = new Float64Array(6), com = new Float64Array(2);
    const I = shape.shape(Q, s);
    shape.configuration(s, I, q);
    // Measured: I 8.9e-16, center of mass 7.4e-17, round trip 2.2e-16, distances 4.4e-16.
    close(sys.momentOfInertia(q), I, 1e-13, `m=${m} I`);
    sys.centerOfMass(q, com);
    closeVec(com, [0, 0], 1e-14, `m=${m} center of mass`);
    shape.shape(q, back);
    closeVec(back, s, 1e-14, `m=${m} round trip`);
    for (const [i, j] of [[0, 1], [0, 2], [1, 2]] as const) close(dist(q, i, j), dist(Q, i, j), 1e-13, `m=${m} r${i}${j}`);
  }
});

test("equal masses: special points are where the plan says", () => {
  const sp = new ThreeBodyShape([1, 1, 1]).specialPoints(), h = Math.sqrt(3) / 2;
  // Measured: 2.2e-16 (L±), 1.1e-16 (collisions; Euler points, whose bisection runs to the last bit).
  const coll = Object.fromEntries(sp.collisions.map((c) => [c.pair.join(""), c.s]));
  closeVec(coll["01"]!, [-1, 0, 0], 1e-15, "B12");
  closeVec(coll["12"]!, [0.5, -h, 0], 1e-15, "B23");
  closeVec(coll["02"]!, [0.5, h, 0], 1e-15, "B13");
  const euler = Object.fromEntries(sp.euler.map((e) => [e.middle, e.s]));
  closeVec(euler[2]!, [1, 0, 0], 1e-15, "E3");
  closeVec(euler[0]!, [-0.5, h, 0], 1e-15, "E1");
  closeVec(euler[1]!, [-0.5, -h, 0], 1e-15, "E2");
  closeVec(sp.lagrange.find((l) => l.orientation === 1)!.s, [0, 0, 1], 1e-15, "L+");
  closeVec(sp.lagrange.find((l) => l.orientation === -1)!.s, [0, 0, -1], 1e-15, "L−");
});

test("Euler and Lagrange points are central configurations; Û matches the literature (masses 1, 2, 3)", () => {
  // Û from literature.md §4 (10 decimal places): Lagrange 14.8940704085; Euler with
  // body 2 (mass 2) in the middle 17.1108237257, mass 1 in the middle
  // 17.5365203583, mass 3 in the middle 16.7733133931. Bound 1e-10, one unit in the last place.
  // Measured: Û 3.5e-11 (inside the printed rounding, 5e-11), CC equation 1.3e-14, closed form 1.8e-15.
  const m = [1, 2, 3], shape = new ThreeBodyShape(m), sys = new NBodySystem({ masses: m }), sp = shape.specialPoints();
  const expected: Record<number, number> = { 1: 17.1108237257, 0: 17.5365203583, 2: 16.7733133931 };
  const q = new Float64Array(6), A = new Float64Array(6);
  const checkCC = (s: Vec3, Uhat: number, label: string) => {
    shape.configuration(s, 1, q);
    close(shape.shapePotential(s), Uhat, 1e-10, `${label} Û`);
    const U = sys.forceFunction(q), I = sys.momentOfInertia(q);
    sys.accelerations(q, A);
    for (let k = 0; k < 6; k++) close(A[k]!, -(U / I) * q[k]!, 1e-13, `${label} CC equation [${k}]`);
  };
  for (const e of sp.euler) checkCC(e.s, expected[e.middle]!, `Euler (middle ${e.middle})`);
  for (const l of sp.lagrange) checkCC(l.s, 14.8940704085, `Lagrange ${l.orientation}`);
  // General-mass Lagrange value (Σ m_i m_j)^{3/2} / √M.
  close(shape.shapePotential(sp.lagrange[0]!.s), 11 ** 1.5 / Math.sqrt(6), 1e-14, "Lagrange closed form");
});

test("unequal masses: collision points are on the equator; Lagrange points are not at the poles", () => {
  const sp = new ThreeBodyShape([1, 2, 10]).specialPoints();
  // Measured: on the equator to 0.
  for (const c of sp.collisions) close(c.s[2], 0, 1e-15, `collision ${c.pair} on equator`);
  for (const e of sp.euler) close(e.s[2], 0, 1e-15, `Euler ${e.middle} on equator`);
  // literature.md §1 [num]: L+ = (−0.45833, 0.16796, 0.87277) for masses 1, 2, 10. Printed to 5
  // decimals: bound 1e-5, one unit in the last place. Measured 5.0e-6 (0.8727650 printed as 0.87277).
  closeVec(sp.lagrange[0]!.s, [-0.45833, 0.16796, 0.87277], 1e-5, "L+ (1, 2, 10)");
});

test("brake states: at rest, on the Hill boundary, energy −h, zero angular momentum", () => {
  const sys = new NBodySystem({ masses: [1, 1, 1] }), shape = new ThreeBodyShape([1, 1, 1]), y = new Float64Array(12);
  for (const s of [[0.3, 0.2, 0.9], [0.9, -0.1, 0.4], [0, 0, 1]] as Vec3[]) {
    for (const E of [-1, -2.5]) {
      const I = brakeState(sys, shape, s, E, y);
      // Measured: E 0, U 0, I 5.3e-15, shape 2.2e-16.
      const q = y.subarray(0, 6), v = y.subarray(6);
      assert.ok(v.every((x) => x === 0));
      close(sys.energy(q, v), E, 1e-14 * Math.abs(E) * 10, `E for s=${s}`);
      close(sys.forceFunction(q), -E, 1e-13, "on the Hill boundary U = h");
      close(sys.momentOfInertia(q), I, 1e-13, "returned I");
      const back: Vec3 = [0, 0, 0];
      shape.shape(q, back);
      const n = Math.hypot(...s);
      closeVec(back, s.map((x) => x / n), 1e-14, "shape");
    }
  }
});

test("brake from the Lagrange point collapses homothetically, on schedule", () => {
  // Equal masses, h = 1: Û = 3, r0 = √I = 3. Radial Kepler problem
  // r̈ = −Û/r²: r = r0 (1 + cos θ)/2, t = √(r0³/(8Û)) (θ + sin θ); collision at
  // T = (π/2) r0^{3/2} / √(2Û).
  const sys = new NBodySystem({ masses: [1, 1, 1] }), shape = new ThreeBodyShape([1, 1, 1]), y0 = new Float64Array(12);
  brakeState(sys, shape, [0, 0, 1], -1, y0);
  const Uhat = 3, r0 = 3, T = (Math.PI / 2) * r0 ** 1.5 / Math.sqrt(2 * Uhat);
  const stepper = new Dop853(sys, { rtol: 1e-12, atol: 1e-12 });
  stepper.reset(0, y0);
  const y = new Float64Array(12), s: Vec3 = [0, 0, 0];
  const t = 0.9 * T;
  assert.equal(sampleAt(stepper, t, y), "ok");
  // Solve t = √(r0³/(8Û)) (θ + sin θ) for θ.
  const c = Math.sqrt(r0 ** 3 / (8 * Uhat));
  let th = Math.PI / 2;
  for (let k = 0; k < 50; k++) th -= (c * (th + Math.sin(th)) - t) / (c * (1 + Math.cos(th)));
  const rExact = (r0 * (1 + Math.cos(th))) / 2;
  // Measured: size 2.2e-12. The shape is held at L+ by symmetry, so only rounding moves it: 5.0e-16.
  close(Math.sqrt(sys.momentOfInertia(y.subarray(0, 6))), rExact, 2e-11, "size at t = 0.9 T");
  shape.shape(y.subarray(0, 6), s);
  closeVec(s, [0, 0, 1], 1e-14, "shape stays at L+");
});
