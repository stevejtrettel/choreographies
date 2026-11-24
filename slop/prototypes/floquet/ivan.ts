// Ivan Hristov's two stable 3–4–2 orbits (ivan-342.json), checked with our code. NOTES.md §7.
// Run: node slop/prototypes/floquet/ivan.ts [--periods=100]
//   1. units: his T/2 (bodies at ±½, G = 1) against his T* (crossing times) and our τ formula
//   2. what the orbit does at T*/2: at rest? where? (and the brake residual G there)
//   3. Newton (refineBrakeOrbit) from his start: how far does our solution move?
//   4. closure after 1, 10, … periods (switching Levi-Civita, tol 1e-13), and closest approach
//   5. Floquet multipliers (Lemaître monodromy, trace test) at three tolerances
// Our energy is E = −M^{5/3}/2, so our times are in crossing times and T* is our period.

import { readFileSync } from "node:fs";
import { brakeResidual, freeFallStart, NBodySystem, refineBrakeOrbit, RegularizedStepper } from "../../../src/index.ts";
import { monodromyLemaitre, traceTest } from "./variational.ts";

const data = JSON.parse(readFileSync(new URL("./ivan-342.json", import.meta.url), "utf8"));
const periodsArg = process.argv.find((a) => a.startsWith("--periods="));
const maxPeriods = periodsArg ? Number(periodsArg.slice(10)) : 100;

const masses = data.masses as number[], M = masses.reduce((a, b) => a + b, 0);
const system = new NBodySystem({ masses });
const ENERGY = -(M ** (5 / 3)) / 2;
const pairSum = masses[0]! * masses[1]! + masses[0]! * masses[2]! + masses[1]! * masses[2]!;
const sizeD = pairSum / Math.abs(ENERGY); // Ivan's average size d = G Σ m_i m_j / |E|, at our energy

const e = (v: number, d = 2) => v.toExponential(d);

for (const o of data.orbits as { name: string; x: string; y: string; halfPeriod: string; periodCrossingTimes: string; closestApproach: number }[]) {
  const x = Number(o.x), y = Number(o.y), Tstar = Number(o.periodCrossingTimes), half = Number(o.halfPeriod);
  console.log(`\n=== ${o.name}: start (${x.toFixed(12)}, ${y.toFixed(12)}), T* = ${Tstar.toFixed(12)} crossing times`);

  // 1. Units. Unscaled start (bodies at ±½, at rest): H = −U; τ = M^{5/2} / (2|H|)^{3/2}.
  const raw = Float64Array.of(-0.5, 0, 0.5, 0, x, y, 0, 0, 0, 0, 0, 0);
  system.toCenterOfMassFrame(raw, raw);
  const H = system.energy(raw.subarray(0, 6), raw.subarray(6));
  const tauRaw = M ** 2.5 / (2 * Math.abs(H)) ** 1.5;
  console.log(`  1. units: 2·(T/2)/τ = ${((2 * half) / tauRaw).toFixed(12)}  vs  T* = ${Tstar.toFixed(12)}  (diff ${e((2 * half) / tauRaw - Tstar)})`);

  // 2. At T*/2.
  const { y0, scale } = freeFallStart(system, x, y, ENERGY);
  const st = new RegularizedStepper(system, { rtol: 1e-13, atol: 1e-13 });
  st.reset(0, y0);
  // Closest approach over the first period: step ends can skip a close pass, so sample each step densely.
  let closest = Infinity;
  const yi = new Float64Array(12);
  const advance = (t: number) => {
    while (st.t !== t) {
      st.step(t);
      if (st.t > Tstar) continue;
      // A close pass fills a tiny part of an LC step's physical time: sample, then ternary-search
      // around the best sample.
      const a = st.tPrev, b = st.t, N = 64;
      const dist = (t: number) => { st.interpolate(t, yi); return system.closestPair(yi.subarray(0, 6)).distance; };
      let jBest = 0, dBest = Infinity;
      for (let j = 0; j <= N; j++) { const d = dist(a + ((b - a) * j) / N); if (d < dBest) { dBest = d; jBest = j; } }
      let lo = a + ((b - a) * Math.max(0, jBest - 1)) / N, hi = a + ((b - a) * Math.min(N, jBest + 1)) / N;
      for (let it = 0; it < 200 && hi - lo > 0; it++) {
        const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
        if (dist(m1) < dist(m2)) hi = m2; else lo = m1;
      }
      closest = Math.min(closest, dBest, dist((lo + hi) / 2));
    }
  };
  advance(Tstar / 2);
  const q = st.y, v = st.y.subarray(6);
  let K = 0;
  for (let i = 0; i < 3; i++) K += 0.5 * masses[i]! * (v[2 * i]! ** 2 + v[2 * i + 1]! ** 2);
  const ux = q[2]! - q[0]!, uy = q[3]! - q[1]!, vx = q[4]! - q[0]!, vy = q[5]! - q[1]!, n = ux * ux + uy * uy;
  const end = { x: -0.5 + (vx * ux + vy * uy) / n, y: (vy * ux - vx * uy) / n };
  const G = brakeResidual(system, { x, y, tau: Tstar / 2 }, { energy: ENERGY });
  console.log(`  2. at T*/2: K/|E| = ${e(K / Math.abs(ENERGY))}, shape (${end.x.toFixed(10)}, ${end.y.toFixed(10)}), |G| = ${e(Math.max(...G.map(Math.abs)))}`);

  // 3. Newton from his start (brake orbit with half-period T*/2).
  const r = refineBrakeOrbit(system, { x, y, tau: Tstar / 2 }, { energy: ENERGY });
  console.log(`  3. Newton: converged ${r.converged} in ${r.iterates.length - 1} steps, |G| ${e(r.iterates[0]!.residual)} → ${e(r.residual)}; moved Δx = ${e(r.x - x)}, Δy = ${e(r.y - y)}, Δ(T*/2) = ${e(r.tau - Tstar / 2)}`);

  // 4. Closure after k periods, from his start (positions and velocities, max component, our units).
  const marks = [1, 10, 100, 1000].filter((k) => k <= maxPeriods);
  const t0 = performance.now(), closures: string[] = [];
  for (const k of marks) {
    advance(k * Tstar);
    let d = 0;
    for (let i = 0; i < 12; i++) d = Math.max(d, Math.abs(st.y[i]! - y0[i]!));
    closures.push(`${k}: ${e(d)}`);
  }
  console.log(`  4. closure |y(kT*) − y(0)|  ${closures.join(",  ")}   (${((performance.now() - t0) / 1000).toFixed(1)} s)`);
  console.log(`     closest approach ${e(closest / scale, 3)} (bodies-at-±½ units; Ivan ${e(o.closestApproach, 3)}), ${e(closest / sizeD, 3)} of d`);

  // 5. Floquet.
  for (const tol of [1e-12, 1e-13, 1e-14]) {
    const L = monodromyLemaitre(system, y0, Tstar, tol);
    const tt = traceTest(L.M, 4);
    const T = tt.T ? tt.T.map((t) => t.toFixed(10)).join(", ") : "complex";
    console.log(`  5. tol ${e(tol, 0)}: T = ${T}  ${tt.stable ? `STABLE ν = ${tt.nu!.map((u) => u.toFixed(9)).join(", ")}` : "unstable"}  (closure ${e(L.closure, 1)}, flow check ${e(L.flowCheck, 1)})`);
  }
}
