// Self-tests for the test problems: exact solutions really solve their ODEs.

import assert from "node:assert/strict";
import test from "node:test";

import {
  arenstorf, blowUp, explicitTime, exponential, figureEight, harmonicOscillator,
  kepler, solveKepler, withCounter, type OdeProblem,
} from "./helpers/ode-problems.ts";

const withExact: OdeProblem[] = [
  exponential(), explicitTime(), harmonicOscillator(), kepler(0.5), kepler(0.9), blowUp(),
];
const sampleTimes = (p: OdeProblem) => (p.name.startsWith("blow-up") ? [0.1, 0.5, 0.9] : [0.3, 1.7, 4.1, 9.2]);

test("exact solutions start at y0", () => {
  for (const p of withExact) {
    const out = new Float64Array(p.system.dimension);
    p.exact!(p.t0, out);
    for (let i = 0; i < out.length; i++) assert.ok(Math.abs(out[i]! - p.y0[i]!) < 1e-15, `${p.name}[${i}]`);
  }
});

test("exact solutions satisfy the ODE (central differences)", () => {
  const delta = 1e-5;
  for (const p of withExact) {
    const n = p.system.dimension;
    const yp = new Float64Array(n), ym = new Float64Array(n), y = new Float64Array(n), f = new Float64Array(n);
    for (const t of sampleTimes(p)) {
      p.exact!(t + delta, yp);
      p.exact!(t - delta, ym);
      p.exact!(t, y);
      p.system.rhs(t, y, f);
      for (let i = 0; i < n; i++) {
        const fd = (yp[i]! - ym[i]!) / (2 * delta);
        assert.ok(Math.abs(fd - f[i]!) <= 1e-7 * (1 + Math.abs(f[i]!)), `${p.name} t=${t} [${i}]: ${fd} vs ${f[i]}`);
      }
    }
  }
});

test("exact flows agree with exact solutions", () => {
  for (const p of withExact.filter((q) => q.flow !== undefined)) {
    const n = p.system.dimension;
    const ys = new Float64Array(n), viaFlow = new Float64Array(n), direct = new Float64Array(n);
    p.exact!(1.3, ys);
    p.flow!(1.3, ys, 2.9, viaFlow);
    p.exact!(2.9, direct);
    for (let i = 0; i < n; i++) assert.ok(Math.abs(viaFlow[i]! - direct[i]!) < 1e-13, `${p.name}[${i}]`);
  }
});

test("Kepler: solver accuracy, conserved energy and angular momentum", () => {
  for (const e of [0, 0.5, 0.9, 0.99]) {
    for (const M of [-7, -1, 0, 0.001, 2, 3.1, 20]) {
      const E = solveKepler(M, e);
      assert.ok(Math.abs(E - e * Math.sin(E) - M) < 1e-14 * Math.max(1, Math.abs(M)), `e=${e} M=${M}`);
    }
  }
  for (const e of [0.5, 0.9]) {
    const p = kepler(e), y = new Float64Array(4);
    for (const t of [0, 1, 2.5, 5, 12]) {
      p.exact!(t, y);
      const energy = 0.5 * (y[2]! ** 2 + y[3]! ** 2) - 1 / Math.hypot(y[0]!, y[1]!);
      const J = y[0]! * y[3]! - y[1]! * y[2]!;
      assert.ok(Math.abs(energy + 0.5) < 1e-13, `e=${e} t=${t} energy ${energy}`);
      assert.ok(Math.abs(J - Math.sqrt(1 - e * e)) < 1e-13, `e=${e} t=${t} J ${J}`);
    }
  }
});

test("figure-eight: zero total momentum and force, zero angular momentum", () => {
  const p = figureEight(), f = new Float64Array(12);
  p.system.rhs(0, p.y0, f);
  let px = 0, py = 0, fx = 0, fy = 0, J = 0;
  for (let i = 0; i < 3; i++) {
    px += p.y0[6 + 2 * i]!; py += p.y0[6 + 2 * i + 1]!;
    fx += f[6 + 2 * i]!; fy += f[6 + 2 * i + 1]!;
    J += p.y0[2 * i]! * p.y0[6 + 2 * i + 1]! - p.y0[2 * i + 1]! * p.y0[6 + 2 * i]!;
  }
  for (const [label, v] of [["px", px], ["py", py], ["fx", fx], ["fy", fy]] as const) {
    assert.ok(Math.abs(v) < 1e-15, `${label} = ${v}`);
  }
  assert.ok(Math.abs(J) < 1e-15, `J = ${J}`);
});

test("Arenstorf right-hand side is finite at the start", () => {
  const p = arenstorf(), f = new Float64Array(4);
  p.system.rhs(0, p.y0, f);
  assert.ok(f.every(Number.isFinite));
});

test("withCounter counts calls and forwards results", () => {
  const p = harmonicOscillator(), { system, count } = withCounter(p.system), out = new Float64Array(2);
  system.rhs(0, p.y0, out);
  system.rhs(0, p.y0, out);
  assert.equal(count(), 2);
  assert.deepEqual([...out], [0, -1]);
});
