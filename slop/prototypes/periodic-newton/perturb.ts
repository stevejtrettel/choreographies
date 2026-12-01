// Stability by nudging: a cheap guess (the exact test is slop/prototypes/floquet/). For each orbit,
// run its start and 8 starts nudged by ε in 8 directions of (x, y). At the end of each period (every
// 2k-th return) take the separation from the exact run in the section, |Δ(x′, y′, ẋ′, ẏ′)|, median
// over the directions.
// - Growth per period: the geometric mean of the period-to-period factors while the separation is
//   still small (< 1e-4; beyond that it saturates). Unstable: a steady factor (the largest Floquet
//   multiplier, roughly). Stable: the separation stays near ε.
// - Rate per unit time: ln(growth) / period, comparable across k.
// - Late growth: per period over the last 3 small periods. A stable orbit's separation drifts at
//   first and then levels off (H2: 4e-9 → 2e-8, then flat), which the mean from ε reads as ~2× per
//   period; the late growth reads ~1. Stable-looking: late < 1.5 (NOTES §15).
//   node slop/prototypes/periodic-newton/perturb.ts window-K22 [--outside] [--eps=1e-10] [--M=8]
// Pilot (NOTES §15): P and H1 stay at ε; the unstable k = 7 island orbit grows 27–29× per period, the
// same at ε = 1e-9 and 1e-10.

import { writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { sectionRun, type SectionPoint } from "../../../src/sections/brake-342.ts";
import { allOrbits, lateGrowth } from "./island.ts";

type Job = { k: number; x: number; y: number; period: number };
type Row = Job & { growth: number; rate: number; late: number; seps: number[] };
const DIRS = 8, SMALL = 1e-4;
const dist = (p: SectionPoint, q: SectionPoint) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2], p[3] - q[3]);

/** One orbit: the exact start and DIRS nudged ones, M periods; the median separation per period. */
function measure({ k, x, y, period }: Job, EPS: number, M: number): Row {
  const n = 2 * k * M;
  const run = (u: number, v: number) => { try { return sectionRun(u, v, n, { tol: 1e-13 }).points; } catch { return []; } };
  const base = run(x, y);
  const seps: number[][] = [];
  for (let d = 0; d < DIRS; d++) {
    const th = (2 * Math.PI * d) / DIRS, pts = run(x + EPS * Math.cos(th), y + EPS * Math.sin(th));
    seps.push(Array.from({ length: M }, (_, m) => { const a = pts[2 * k * (m + 1)], b = base[2 * k * (m + 1)]; return a && b ? dist(a, b) : NaN; }));
  }
  const med = Array.from({ length: M }, (_, m) => { const v = seps.map((s) => s[m]!).filter(Number.isFinite).sort((a, b) => a - b); return v.length ? v[v.length >> 1]! : NaN; });
  // Growth: from ε to the last period still small, as a geometric mean per period.
  let last = -1;
  for (let m = 0; m < M && Number.isFinite(med[m]!) && med[m]! < SMALL; m++) last = m;
  const growth = last >= 0 ? (med[last]! / EPS) ** (1 / (last + 1)) : Infinity;
  return { k, x, y, period, growth, rate: Math.log(growth) / period, late: lateGrowth(med, SMALL), seps: med };
}

if (!isMainThread) {
  const { jobs, EPS, M } = workerData as { jobs: Job[]; EPS: number; M: number };
  parentPort!.postMessage(jobs.map((j) => measure(j, EPS, M)));
} else {
  const args = process.argv.slice(2), flag = (n: string, d: string) => args.find((a) => a.startsWith(`--${n}=`))?.split("=")[1] ?? d;
  const runs = args.filter((a) => !a.startsWith("--")), outside = args.includes("--outside");
  const EPS = Number(flag("eps", "1e-10")), M = Number(flag("M", "8"));
  const jobs: Job[] = allOrbits(runs).filter((o) => o.island !== outside).map((o) => ({ k: o.k, x: o.a[0], y: o.a[1], period: 2 * o.halfPeriod }));
  // Spread over the cores (interleaved, so each worker gets a mix of k).
  const t0 = Date.now(), w = availableParallelism();
  const parts = await Promise.all(Array.from({ length: w }, (_, j) => new Promise<Row[]>((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { jobs: jobs.filter((_, q) => q % w === j), EPS, M } });
    worker.on("message", resolve); worker.on("error", reject);
  })));
  const rows = parts.flat().sort((p, q) => p.k - q.k || p.x - q.x);
  console.log(`${rows.length} orbits, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  console.log(` k  start                     period    growth/period  late growth  rate/time   separation at the end of each period (median of ${DIRS}, ε = ${EPS})`);
  const g = (v: number) => (Number.isFinite(v) ? v.toPrecision(3) : "> 1e6").padStart(9);
  for (const r of rows)
    console.log(`${String(r.k).padStart(2)}  (${r.x.toFixed(6)}, ${r.y.toFixed(6)})  ${r.period.toFixed(3).padStart(7)}   ${g(r.growth)}   ${g(r.late)}   ${Number.isFinite(r.rate) ? r.rate.toFixed(4).padStart(8) : "       —"}    ${r.seps.map((v) => (Number.isFinite(v) ? v.toExponential(0) : "  —  ")).join(" ")}`);
  writeFileSync(`output/periodic-newton/perturb-${runs.join("-")}${outside ? "-outside" : ""}.json`, JSON.stringify({ eps: EPS, M, rows }));
}
