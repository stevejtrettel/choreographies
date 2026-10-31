import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

import { initialState, runLength, type InitialConditionSet } from "../src/ics/initial-conditions.ts";
import { Dop853 } from "../src/integrate/dop853.ts";
import { nBodySystem } from "../src/model/nbody.ts";

const DIR = new URL("../data/ics/", import.meta.url);
const sets: InitialConditionSet[] = readdirSync(DIR)
  .filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(readFileSync(new URL(f, DIR), "utf8")) as InitialConditionSet);

test("every data file parses into valid states", () => {
  assert.ok(sets.length > 0, "no data files found");
  const ids = new Set<string>();
  for (const set of sets) {
    assert.ok(!ids.has(set.id), `duplicate set id ${set.id}`);
    ids.add(set.id);
    assert.ok(set.source.length > 0, `${set.id}: source required`);
    for (const ic of set.orbits) {
      const { masses, y0 } = initialState(set, ic);
      assert.equal(y0.length, 4 * masses.length);
      assert.ok(y0.every(Number.isFinite), `${set.id} / ${ic.name}`);
    }
  }
});

test("Alex's Orbit: collinear start, E = −1, J = 0, center of mass at rest at the origin", () => {
  const set = sets.find((s) => s.id === "alexs-orbit")!;
  const { masses, y0 } = initialState(set, set.orbits[0]!);
  const sys = nBodySystem({ masses }), q = y0.subarray(0, 6), v = y0.subarray(6), c = new Float64Array(2), P = new Float64Array(2);
  for (let i = 0; i < 3; i++) {
    assert.equal(q[2 * i + 1], 0, "y_i = 0");
    assert.equal(v[2 * i], 0, "xdot_i = 0");
  }
  // In doubles K and U are ~1370 and cancel to E, so E carries ~1e-13 relative rounding.
  assert.ok(Math.abs(sys.energy(q, v) + 1) < 1e-11, `E = ${sys.energy(q, v)}`);
  assert.ok(Math.abs(sys.angularMomentum(q, v)) < 1e-14, `J = ${sys.angularMomentum(q, v)}`);
  sys.centerOfMass(q, c);
  sys.linearMomentum(v, P);
  assert.ok(Math.abs(c[0]!) < 1e-17 && Math.abs(P[1]!) < 1e-13, `center of mass ${c[0]}, momentum ${P[1]}`);
});

test("Li–Liao free-fall Table A1: 30 orbits F1…F30, at rest, bound; a well-behaved one closes", () => {
  const set = sets.find((s) => s.id === "li-liao-free-fall-a1")!;
  assert.deepEqual(set.orbits.map((o) => o.name), Array.from({ length: 30 }, (_, k) => `F${k + 1}`));
  const sys = nBodySystem({ masses: [1, 1, 1] });
  for (const ic of set.orbits) {
    const { y0 } = initialState(set, ic);
    assert.ok(y0.subarray(6).every((v) => v === 0), `${ic.name} at rest`);
    assert.ok(sys.energy(y0.subarray(0, 6), y0.subarray(6)) < 0, `${ic.name} bound`);
  }
  // F15 has no close encounter (min distance 3.7e-4); measured closure 6.1e-8 at tol 1e-12.
  const f15 = set.orbits.find((o) => o.name === "F15")!, { y0 } = initialState(set, f15), T = runLength(f15).period!;
  const stepper = new Dop853(sys.odeSystem(), { rtol: 1e-12, atol: 1e-12 });
  stepper.reset(0, y0);
  while (stepper.t !== T) assert.equal(stepper.step(T), "ok");
  let e = 0;
  for (let k = 0; k < 12; k++) e += (stepper.y[k]! - y0[k]!) ** 2;
  assert.ok(Math.sqrt(e) < 1e-6, `F15 return proximity ${Math.sqrt(e)}`);
});

test("Li–Liao free-fall Table A2: 29 orbits, masses 1, 0.8, 0.8; a well-behaved one closes", () => {
  const set = sets.find((s) => s.id === "li-liao-free-fall-a2")!;
  assert.deepEqual(set.orbits.map((o) => o.name), Array.from({ length: 29 }, (_, k) => `F${k + 1}`));
  // F6: min distance 6e-4; measured closure 5.4e-8 at tol 1e-12.
  const f6 = set.orbits.find((o) => o.name === "F6")!, { masses, y0 } = initialState(set, f6), T = runLength(f6).period!;
  assert.deepEqual(masses, [1, 0.8, 0.8]);
  const stepper = new Dop853(nBodySystem({ masses }).odeSystem(), { rtol: 1e-12, atol: 1e-12 });
  stepper.reset(0, y0);
  while (stepper.t !== T) assert.equal(stepper.step(T), "ok");
  let e = 0;
  for (let k = 0; k < 12; k++) e += (stepper.y[k]! - y0[k]!) ** 2;
  assert.ok(Math.sqrt(e) < 1e-6, `F6 return proximity ${Math.sqrt(e)}`);
});

// Sets of known periodic orbits that should close after one period (tol 1e-12).
// Measured 2026-10-30: figure-eight 2e-13; the Šuvakov orbits 5e-11 … 7e-8,
// limited by their 10-digit initial conditions.
for (const id of ["figure-eight", "suvakov-li-liao"]) {
  test(`${id}: every orbit is bound, has zero momentum and angular momentum, and closes after one period`, () => {
    const set = sets.find((s) => s.id === id)!;
    for (const ic of set.orbits) {
      const { masses, y0 } = initialState(set, ic), T = runLength(ic).period!;
      const sys = nBodySystem({ masses }), q = y0.subarray(0, 6), v = y0.subarray(6), P = new Float64Array(2);
      const E = sys.energy(q, v);
      assert.ok(E < 0, `${ic.name}: energy ${E}`);
      sys.linearMomentum(v, P);
      assert.ok(Math.abs(P[0]!) < 1e-15 && Math.abs(P[1]!) < 1e-15, `${ic.name}: momentum`);
      assert.ok(Math.abs(sys.angularMomentum(q, v)) < 1e-15, `${ic.name}: angular momentum`);
      if (ic.kind === "suvakov") {
        const vx = Number(ic.vx), vy = Number(ic.vy);
        assert.ok(Math.abs(E - (-2.5 + 3 * (vx * vx + vy * vy))) < 1e-14, `${ic.name}: E = −5/2 + 3|v|²`);
      }
      const stepper = new Dop853(sys.odeSystem(), { rtol: 1e-12, atol: 1e-12 });
      stepper.reset(0, y0);
      while (stepper.t !== T) assert.equal(stepper.step(T), "ok");
      let err = 0;
      for (let k = 0; k < 12; k++) err = Math.max(err, Math.abs(stepper.y[k]! - y0[k]!));
      assert.ok(err < 2e-7, `${ic.name}: closure ${err}`);
    }
  });
}

test("the entry kinds produce the documented states", () => {
  const set: InitialConditionSet = {
    id: "t", title: "t", source: "unit test", masses: [1, 1, 1],
    orbits: [
      { name: "c", kind: "cartesian", q: [1, 2, 3, 4, 5, 6], v: ["0.5", -1, 0, 0, 0, 0] },
      { name: "l", kind: "collinear-vertical", x: [-1, 0, 1], ydot: [0.5, -1, 0.5] },
      { name: "s", kind: "suvakov", vx: 0.3, vy: "0.4" },
      { name: "f", kind: "free-fall", x: "0.25", y: 0.5 },
    ],
  };
  assert.deepEqual([...initialState(set, set.orbits[0]!).y0], [1, 2, 3, 4, 5, 6, 0.5, -1, 0, 0, 0, 0]);
  assert.deepEqual([...initialState(set, set.orbits[1]!).y0], [-1, 0, 0, 0, 1, 0, 0, 0.5, 0, -1, 0, 0.5]);
  assert.deepEqual([...initialState(set, set.orbits[2]!).y0], [-1, 0, 1, 0, 0, 0, 0.3, 0.4, 0.3, 0.4, -0.6, -0.8]);
  assert.deepEqual([...initialState(set, set.orbits[3]!).y0], [-0.5, 0, 0.5, 0, 0.25, 0.5, 0, 0, 0, 0, 0, 0]);
  assert.throws(() => initialState(set, { name: "bad", kind: "collinear-vertical", x: [1, 2], ydot: [0, 0, 0] }), RangeError);
});
