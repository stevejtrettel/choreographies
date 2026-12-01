// Language bench, JS side: the double stage of slop/escape-sphere.ts (switching Levi-Civita + DOP853,
// trust pair 1e-13 / 1e-14) on a fixed seeded sample of wedge starts, single-threaded.
// The Julia side (bench.jl) is a line-for-line port and reads the same starts and tableau.
//
//   node slop/langbench/bench.ts dump  <N> <seed>          writes output/langbench/starts.txt, tableau.txt
//   node slop/langbench/bench.ts run   <tag> [slice k n]   writes output/langbench/js-<tag>.txt
//
// The only change from classifyShape: no wall-clock deadline (it is not deterministic). MAX_STEPS stays.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

import { ThreeBodyShape } from "../../src/coords/shape.ts";
import { brakeState } from "../../src/ics/brake.ts";
import { dop853Tableau as T } from "../../src/integrate/dop853-coefficients.ts";
import { NBodySystem } from "../../src/model/nbody.ts";
// LB_SQRT8=1: the bench copy whose only change is an eighth root by three square roots (exact/).
const { RegularizedStepper } = await import(process.env.LB_SQRT8 === "1" ? "./exact/switching.ts" : "../../src/regularize/switching.ts") as typeof import("../../src/regularize/switching.ts");
import { escapedBody, lambertToShape } from "../escape-sphere.ts";

const ROOT = new URL("../../output/langbench/", import.meta.url);
const CHECK_DT = 0.05, DIVERGE = 1e-3, T_MAX = 1000, MAX_STEPS = 2e6, ENERGY = -1;
const DIVERGED = 3, DISAGREE = 4, FAILED = 5, NO_ESCAPE = 6;
const MASSES = [1, 1, 1];

const dist = (q: Float64Array, i: number, j: number) => Math.hypot(q[2 * i]! - q[2 * j]!, q[2 * i + 1]! - q[2 * j + 1]!);
const size = (q: Float64Array) => Math.max(dist(q, 0, 1), dist(q, 0, 2), dist(q, 1, 2));
function outerR(y: Float64Array, m: readonly number[], k: number): number {
  const i = (k + 1) % 3, j = (k + 2) % 3, Mij = m[i]! + m[j]!;
  return Math.hypot(y[2 * k]! - (m[i]! * y[2 * i]! + m[j]! * y[2 * j]!) / Mij, y[2 * k + 1]! - (m[i]! * y[2 * i + 1]! + m[j]! * y[2 * j + 1]!) / Mij);
}

/** mulberry32: a fixed, seeded generator. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function dump(N: number, seed: number): void {
  mkdirSync(ROOT, { recursive: true });
  const system = new NBodySystem({ masses: MASSES }), shape = new ThreeBodyShape(MASSES), rand = rng(seed);
  const lines: string[] = [];
  for (let n = 0; n < N; n++) {
    // Uniform in the wedge of the Lambert disk (equal area): radius √2 √U, angle in (−60°, 0°).
    const rho = Math.SQRT2 * Math.sqrt(rand()), th = -(Math.PI / 3) * rand();
    const u = rho * Math.cos(th), v = rho * Math.sin(th);
    const y0 = new Float64Array(12);
    brakeState(system, shape, lambertToShape(u, v), ENERGY, y0);
    system.toCenterOfMassFrame(y0, y0);
    lines.push([n, u, v, ...y0].join(" "));
  }
  writeFileSync(new URL("starts.txt", ROOT), lines.join("\n") + "\n");
  const tab = [`c ${T.c.join(" ")}`, ...T.a.map((row) => `a ${row.join(" ")}`), `b ${T.b.join(" ")}`, `bhh ${T.bhh.join(" ")}`, `er ${T.er.join(" ")}`, ...T.d.map((row) => `d ${row.join(" ")}`)];
  writeFileSync(new URL("tableau.txt", ROOT), tab.join("\n") + "\n");
  console.log(`${N} starts, seed ${seed}`);
}

interface Result { code: number; t: number; tDiv: number; bodyP: number; stepsP: number; stepsQ: number; evals: number; out: Float64Array }

function classify(system: NBodySystem, y0: Float64Array): Result {
  const masses = MASSES, L0 = size(y0);
  const runs = [1e-13, 1e-14].map((tol) => {
    const st = new RegularizedStepper(system, { rtol: tol, atol: tol });
    st.reset(0, y0);
    return { st, out: new Float64Array(12), body: -1, steps: 0, lastClose: [0, 0, 0] };
  });
  let tDiv: number | null = null, rmin = Infinity, code = NO_ESCAPE, t = 0;
  outer: for (t = CHECK_DT; t <= T_MAX + 1e-9; t += CHECK_DT) {
    for (const r of runs) {
      while (r.st.t < t) {
        if (r.st.step() !== "ok" || ++r.steps > MAX_STEPS) { code = FAILED; break outer; }
        if (r === runs[0]) { const q = r.st.y; rmin = Math.min(rmin, dist(q, 0, 1), dist(q, 0, 2), dist(q, 1, 2)); }
      }
      r.st.interpolate(t, r.out);
      for (let k = 0; k < 3; k++) if (outerR(r.out, masses, k) < 2 * L0) r.lastClose[k] = t;
      if (r.body < 0) r.body = escapedBody(r.out, masses, L0);
    }
    const a = runs[0]!, b = runs[1]!;
    let e = 0;
    for (let k = 0; k < 6; k++) e = Math.max(e, Math.abs(a.out[k]! - b.out[k]!));
    if (tDiv === null && e > DIVERGE * size(b.out)) tDiv = t;
    if (tDiv !== null) { code = DIVERGED; break; }
    if (a.body >= 0 && b.body >= 0) { code = a.body === b.body ? a.body : DISAGREE; break; }
  }
  const P = runs[0]!, Q = runs[1]!;
  return { code, t, tDiv: tDiv ?? -1, bodyP: P.body, stepsP: P.steps, stepsQ: Q.steps, evals: P.st.stats.evaluations + Q.st.stats.evaluations, out: P.out };
}

function run(tag: string, k: number, n: number): void {
  const system = new NBodySystem({ masses: MASSES });
  const starts = readFileSync(new URL("starts.txt", ROOT), "utf8").trim().split("\n").map((l) => l.split(" ").map(Number)).filter((_, idx) => idx % n === k);
  for (const s of starts.slice(0, 20)) classify(system, Float64Array.from(s.slice(3))); // warm-up, discarded
  const lines: string[] = [], t0 = performance.now();
  for (const s of starts) {
    const y0 = Float64Array.from(s.slice(3)), a = performance.now(), r = classify(system, y0), ms = performance.now() - a;
    lines.push([s[0], r.code, r.t, r.tDiv, r.bodyP, r.stepsP, r.stepsQ, r.evals, ms.toFixed(3), ...r.out].join(" "));
  }
  const total = (performance.now() - t0) / 1000;
  writeFileSync(new URL(`js-${tag}.txt`, ROOT), lines.join("\n") + "\n");
  console.log(`js ${tag}: ${starts.length} starts, ${total.toFixed(2)} s`);
}

const [cmd, a1, a2, a3, a4] = process.argv.slice(2);
if (cmd === "dump") dump(Number(a1), Number(a2));
else if (cmd === "run") run(a1!, a2 === "slice" ? Number(a3) : 0, a2 === "slice" ? Number(a4) : 1);
else console.log("usage: bench.ts dump <N> <seed> | run <tag> [slice k n]");
