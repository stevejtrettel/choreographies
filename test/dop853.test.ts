// Tests for the DOP853 stepper, grouped by build step (docs/plans/integrator-build.md §6).
// A group is marked `todo` until its step is implemented: todo tests run and
// report, but don't fail the suite. Remove the marker when the step is done.
//
// Thresholds were calibrated on 2026-10-30 against a throwaway fixed-step
// implementation of the same tableau; see the comments on each test.

import assert from "node:assert/strict";
import test from "node:test";

import { Dop853, type Dop853Options } from "../src/core/integrate/dop853.ts";
import type { OdeProblem } from "./helpers/ode-problems.ts";
import { explicitTime, harmonicOscillator, withCounter } from "./helpers/ode-problems.ts";

const STEP_B = { todo: "build step B: fixed-step DOP853" };

const fixedOptions: Dop853Options = { rtol: 0, atol: 0, fixedStep: true };

/** Run `steps` fixed steps of size h from (t0, y0) in the given direction. */
function runFixed(p: OdeProblem, h: number, steps: number, direction: 1 | -1 = 1,
                  t0 = p.t0, y0 = p.y0): Dop853 {
  const stepper = new Dop853(p.system, fixedOptions);
  stepper.reset(t0, y0, direction, h);
  for (let k = 0; k < steps; k++) assert.equal(stepper.step(), "ok");
  return stepper;
}

function maxAbsDiff(a: Float64Array, b: Float64Array): number {
  let m = 0;
  for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i]! - b[i]!));
  return m;
}

// --- Step B: fixed-step DOP853 -------------------------------------------------

test("B: reset costs 1 evaluation and each fixed step costs 12", STEP_B, () => {
  const p = harmonicOscillator(), { system, count } = withCounter(p.system);
  const stepper = new Dop853(system, fixedOptions);
  stepper.reset(0, p.y0, 1, 0.1);
  assert.equal(count(), 1);
  for (let k = 1; k <= 5; k++) {
    assert.equal(stepper.step(), "ok");
    assert.equal(count(), 1 + 12 * k);
  }
  assert.equal(stepper.stats.evaluations, count());
  assert.equal(stepper.stats.accepted, 5);
  assert.equal(stepper.stats.rejected, 0);
});

test("B: time, previous time, and step size are tracked", STEP_B, () => {
  const p = harmonicOscillator(), h = 0.125;
  const stepper = runFixed(p, h, 3);
  assert.equal(stepper.t, 3 * h);        // exact: h is a power of two
  assert.equal(stepper.tPrev, 2 * h);
  assert.equal(stepper.hNext, h);
  const back = runFixed(p, h, 3, -1);
  assert.equal(back.t, -3 * h);
  assert.equal(back.hNext, -h);
});

test("B: stepper.y is the same buffer for the stepper's lifetime", STEP_B, () => {
  const p = harmonicOscillator();
  const stepper = new Dop853(p.system, fixedOptions);
  stepper.reset(0, p.y0, 1, 0.1);
  const ref = stepper.y;
  stepper.step();
  stepper.step();
  stepper.reset(1, p.y0, 1, 0.1);
  assert.equal(stepper.y, ref);
  assert.notEqual(stepper.y, p.y0, "reset must copy y0, not keep it");
});

test("B: global order 8 on the harmonic oscillator", STEP_B, () => {
  // Calibration (one period, N steps): N=8: 5.8e-8, N=16: 2.3e-10, N=32: 8.9e-13,
  // observed orders 7.99, 8.00.
  const p = harmonicOscillator(), exact = new Float64Array(2);
  const errs = [8, 16, 32].map((N) => {
    const stepper = runFixed(p, p.period! / N, N);
    p.exact!(stepper.t, exact);
    return maxAbsDiff(stepper.y, exact);
  });
  for (let k = 1; k < errs.length; k++) {
    const order = Math.log2(errs[k - 1]! / errs[k]!);
    assert.ok(order > 7.5 && order < 8.5, `observed order ${order} (errors ${errs})`);
  }
});

test("B: stage nodes c are used correctly (explicit time dependence)", STEP_B, () => {
  // One step from t0 = 0.7. Calibration: h=0.4: 3.0e-10, h=0.2: 8.7e-14 (local
  // order > 9). With any wrong node (even c9 off by 1e-3) the error at h=0.2 is
  // ~1e-5 and the observed order drops to ~2.
  const p = explicitTime(), t0 = 0.7, y0 = new Float64Array(1), exact = new Float64Array(1);
  p.exact!(t0, y0);
  const err = (h: number): number => {
    const stepper = runFixed(p, h, 1, 1, t0, y0);
    p.exact!(t0 + h, exact);
    return Math.abs(stepper.y[0]! - exact[0]!);
  };
  const e1 = err(0.4), e2 = err(0.2);
  assert.ok(e2 < 1e-11, `local error at h=0.2: ${e2}`);
  assert.ok(Math.log2(e1 / e2) > 8, `local order ${Math.log2(e1 / e2)}`);
});

test("B: fixed steps forward then backward return to the start", STEP_B, () => {
  // Calibration: 32 steps over one period and back: 1.3e-13.
  const p = harmonicOscillator(), N = 32, h = p.period! / N;
  const forward = runFixed(p, h, N);
  const back = runFixed(p, h, N, -1, forward.t, Float64Array.from(forward.y));
  assert.ok(Math.abs(back.t - p.t0) < 1e-14, `t = ${back.t}`);
  assert.ok(maxAbsDiff(back.y, p.y0) < 1e-12, `error ${maxAbsDiff(back.y, p.y0)}`);
});
