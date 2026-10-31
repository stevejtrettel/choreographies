import assert from "node:assert/strict";
import test from "node:test";

import { suvakovEnergy, threeBodyOrbits } from "../src/core/catalog/three-body.ts";
import { Dop853 } from "../src/core/integrate/dop853.ts";
import { nBodySystem } from "../src/core/model/nbody.ts";

// Closure after one period at tol 1e-12, measured 2026-10-30: figure-eight 2e-13,
// the Li–Liao orbits 5e-11 … 7e-8 (limited by their 10-digit initial conditions;
// tightening the tolerance to 1e-14 barely changes them).
const CLOSURE = 2e-7;

for (const orbit of threeBodyOrbits) {
  test(`${orbit.name}: closes after one period`, () => {
    const sys = nBodySystem({ masses: [...orbit.masses] });
    const y0 = Float64Array.from([...orbit.q0, ...orbit.v0]);
    const stepper = new Dop853(sys.odeSystem(), { rtol: 1e-12, atol: 1e-12 });
    stepper.reset(0, y0);
    while (stepper.t !== orbit.period) assert.equal(stepper.step(orbit.period), "ok");
    let err = 0;
    for (let k = 0; k < y0.length; k++) err = Math.max(err, Math.abs(stepper.y[k]! - y0[k]!));
    assert.ok(err < CLOSURE, `closure ${err}`);
  });
}

test("catalogue orbits: bound, zero momentum, zero angular momentum; plane coordinates consistent", () => {
  const ids = new Set<string>();
  for (const orbit of threeBodyOrbits) {
    assert.ok(!ids.has(orbit.id), `duplicate id ${orbit.id}`);
    ids.add(orbit.id);
    const sys = nBodySystem({ masses: [...orbit.masses] });
    const q = Float64Array.from(orbit.q0), v = Float64Array.from(orbit.v0), P = new Float64Array(2);
    const E = sys.energy(q, v);
    assert.ok(E < 0, `${orbit.name}: energy ${E}`);
    sys.linearMomentum(v, P);
    assert.ok(Math.abs(P[0]!) < 1e-15 && Math.abs(P[1]!) < 1e-15, `${orbit.name}: momentum`);
    assert.ok(Math.abs(sys.angularMomentum(q, v)) < 1e-15, `${orbit.name}: angular momentum`);
    if (orbit.plane) assert.ok(Math.abs(E - suvakovEnergy(orbit.plane.vx, orbit.plane.vy)) < 1e-14, `${orbit.name}: E formula`);
  }
});
