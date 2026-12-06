// The survey (NOTES.md §5): for every mass triple on a grid (m1 + m2 + m3 = 1, C = m3 the middle
// body, m1 ≤ m2 since swapping mirrors x → −x), the collinear brake orbits (collinear.ts), and for
// each its exact linear stability split along / off the line (stability.ts): stable both ways ⇔
// |T_along| < 2 and |T_off| < 2. (The first version used the 8-direction nudge test: §2.)
//   node slop/prototypes/mass-survey/survey.ts [--h=0.02] [--M=6] [--eps=1e-10]
//   node slop/prototypes/mass-survey/survey.ts --masses=3,4,2          one triple, printed
//   --k=2: orbits at rest again at the k-th major return (not earlier: the k = 1 orbits are dropped)
//   node slop/prototypes/mass-survey/survey.ts --m3=0.16,0.28 --h3=0.005 --h1=0.01 --name=band22
//        a band of middle masses m3 (step h3), m1 ≤ m2 in steps of h1; --m1=lo,hi limits m1
// Writes output/mass-survey/survey-h<h>.json.

import { mkdirSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import type { SectionPoint } from "../../../src/sections/brake-342.ts";
import { BrakeProblem } from "../periodic-newton/general.ts";
import { splitTraces } from "./stability.ts";
import { collinearOrbits, f, majorReturns } from "./collinear.ts";

type Orbit = { a: number; b: number; halfPeriod: number; period: number; along: number; off: number; closure: number };
type Result = { masses: number[]; orbits: Orbit[]; jumps: number; seconds: number };

const stable = (o: { along: number; off: number }) => Math.abs(o.along) < 2 && Math.abs(o.off) < 2;
const dist = (p: SectionPoint, q: SectionPoint) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2], p[3] - q[3]);

/** Nudge test of the collinear rest start x: median separation at the end of each of M periods. */
function nudge(p: BrakeProblem, x: number, M: number, eps: number): number[] {
  const n = 2 * M;
  const run = (u: number, v: number) => { try { return majorReturns(p, u, v, n).points; } catch { return []; } };
  const base = run(x, 0), seps: number[][] = [];
  for (let d = 0; d < 8; d++) {
    const th = (2 * Math.PI * d) / 8, pts = run(x + eps * Math.cos(th), eps * Math.sin(th));
    seps.push(Array.from({ length: M }, (_, m) => { const a = pts[2 * m + 1], b = base[2 * m + 1]; return a && b ? dist(a, b) : NaN; }));
  }
  return Array.from({ length: M }, (_, m) => { const v = seps.map((s) => s[m]!).filter(Number.isFinite).sort((a, b) => a - b); return v.length ? v[v.length >> 1]! : NaN; });
}

function survey(masses: number[], M: number, eps: number, k = 1): Result {
  const t0 = Date.now(), p = new BrakeProblem(masses), found = collinearOrbits(masses, { k }), jumps = found.jumps;
  // With k > 1 returns, drop the orbits that already rest at the first return (they are k = 1's).
  const roots = k === 1 ? found.roots : found.roots.filter((r) => !(Math.abs(f(p, r.x, 1)) < 1e-6));
  // Pair the zeros into orbits: a zero's other end (its first major return) is another zero, or itself.
  const orbits: Orbit[] = [], used = new Set<number>();
  roots.forEach((r, i) => {
    if (used.has(i)) return;
    used.add(i);
    let b = r.x;
    try { b = majorReturns(p, r.x, 0, k).points[k - 1]![0]; } catch { /* keep b = a */ }
    const j = roots.findIndex((q, jj) => !used.has(jj) && Math.abs(q.x - b) < 1e-7);
    if (j >= 0) used.add(j);
    const period = Math.abs(b - r.x) < 1e-7 ? r.halfPeriod : 2 * r.halfPeriod;
    let s = { along: NaN, off: NaN, closure: NaN };
    try { s = splitTraces(p, r.x, period); } catch { /* stays NaN */ }
    orbits.push({ a: r.x, b, halfPeriod: r.halfPeriod, period, along: s.along, off: s.off, closure: s.closure });
  });
  return { masses, orbits, jumps, seconds: (Date.now() - t0) / 1000 };
}

if (!isMainThread) {
  const { jobs, M, eps, k } = workerData as { jobs: number[][]; M: number; eps: number; k: number };
  parentPort!.postMessage(jobs.map((m) => survey(m, M, eps, k)));
} else {
  const args = process.argv.slice(2), flag = (n: string, d: string) => args.find((a) => a.startsWith(`--${n}=`))?.split("=")[1] ?? d;
  const h = Number(flag("h", "0.02")), M = Number(flag("M", "6")), eps = Number(flag("eps", "1e-10")), k = Number(flag("k", "1"));
  const one = args.find((a) => a.startsWith("--masses="));
  if (one) {
    const r = survey(one.slice(9).split(",").map(Number), M, eps, k);
    console.log(`masses ${r.masses.join(":")}: ${r.orbits.length} orbits, ${r.seconds} s`);
    for (const o of r.orbits) console.log(`  a ${o.a.toFixed(8).padStart(11)}  b ${o.b.toFixed(8).padStart(11)}  period ${o.period.toFixed(6)}  T_along ${o.along.toFixed(5)}  T_off ${o.off.toFixed(5)}  ${stable(o) ? "STABLE" : ""}`);
    process.exit(0);
  }
  // The grid: m1, m2, m3 = i h, j h, 1 − (i + j) h, all ≥ h, m1 ≤ m2. Or a band of m3 (--m3).
  const jobs: number[][] = [], N = Math.round(1 / h), band = flag("m3", "");
  if (band) {
    const [lo, hi] = band.split(",").map(Number) as [number, number], h3 = Number(flag("h3", "0.005")), h1 = Number(flag("h1", "0.01"));
    const [a1, b1] = (flag("m1", "") || `${h1},1`).split(",").map(Number) as [number, number];
    for (let k = 0; lo + k * h3 <= hi + 1e-9; k++) {
      const m3 = lo + k * h3;
      for (let i = 0; a1 + i * h1 <= Math.min(b1, (1 - m3) / 2) + 1e-9; i++) { const m1 = a1 + i * h1; jobs.push([m1, 1 - m3 - m1, m3].map((v) => +v.toFixed(6))); }
    }
  } else for (let i = 1; i < N; i++) for (let j = i; i + j < N; j++) jobs.push([i * h, j * h, 1 - (i + j) * h].map((v) => +v.toFixed(6)));
  console.log(`${jobs.length} mass triples (h = ${h}), M = ${M} periods, ε = ${eps}`);
  const t0 = Date.now(), w = availableParallelism();
  const parts = await Promise.all(Array.from({ length: w }, (_, q) => new Promise<Result[]>((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { jobs: jobs.filter((_, z) => z % w === q), M, eps, k } });
    worker.on("message", resolve); worker.on("error", reject);
  })));
  const results = parts.flat().sort((p, q) => p.masses[0]! - q.masses[0]! || p.masses[1]! - q.masses[1]!);
  const all = results.flatMap((r) => r.orbits), st = all.filter(stable);
  console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s: ${all.length} orbits, ${st.length} stable both ways, in ${results.filter((r) => r.orbits.some(stable)).length} triples`);
  mkdirSync("output/mass-survey", { recursive: true });
  const name = flag("name", `h${h}-split${k > 1 ? `-k${k}` : ""}`);
  writeFileSync(`output/mass-survey/survey-${name}.json`, JSON.stringify({ h: band ? Number(flag("h1", "0.01")) : h, M, eps, results }));
}
