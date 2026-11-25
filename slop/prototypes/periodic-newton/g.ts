// G(x, y, t): how far the rest start (x, y) is from rest at time t. See NOTES.md §1.
//
//   G = (Re ż, Im ż, İ/(2I)) at time t,
//
// z = shape (C's position with A, B moved back to (−½, 0), (½, 0)), I = moment of inertia.
// With angular momentum 0, G = 0 exactly when every velocity is 0. All three components are
// in 1/time (crossing times).

import { freeFallStart } from "../../../src/ics/free-fall.ts";
import { RegularizedStepper } from "../../../src/regularize/switching.ts";
import { ENERGY, shape, system } from "../../../src/sections/brake-342.ts";

/** The state [q | v] at time t of the rest start (x, y). */
export function stateAt(x: number, y: number, t: number, tol = 1e-13): Float64Array {
  const st = new RegularizedStepper(system, { rtol: tol, atol: tol });
  st.reset(0, freeFallStart(system, x, y, ENERGY).y0);
  while (st.t !== t) {
    const status = st.step(t);
    if (status !== "ok") throw new Error(`(${x}, ${y}): integrator stopped at t = ${st.t} (${status})`);
  }
  return Float64Array.from(st.y);
}

/** (Re ż, Im ż, İ/(2I)) of a state. */
export function restResidual(s: Float64Array): [number, number, number] {
  const m = system.masses;
  let I = 0, Idot = 0;
  for (let i = 0; i < 3; i++) {
    const qx = s[2 * i]!, qy = s[2 * i + 1]!, vx = s[6 + 2 * i]!, vy = s[6 + 2 * i + 1]!;
    I += m[i]! * (qx * qx + qy * qy);
    Idot += 2 * m[i]! * (qx * vx + qy * vy);
  }
  const [, , zdx, zdy] = shape(s);
  return [zdx, zdy, Idot / (2 * I)];
}

/** G(x, y, t). */
export function G(x: number, y: number, t: number, tol = 1e-13): [number, number, number] {
  return restResidual(stateAt(x, y, t, tol));
}
