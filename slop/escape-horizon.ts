// Horizon test for an escape census (docs/plans/escape-census.md §6, tests A, B, D).
//
// Random free-fall starts (energy −1, as in the syzygy census), each integrated
// three ways in lockstep:
//   P   switching Levi-Civita, tol 1e-13
//   Q   Lemaître (global regularization), tol 1e-13
//   P14 switching Levi-Civita, tol 1e-14
// Every CHECK_DT we compare P with Q and with P14, and run the present snapshot
// escape test (census-core's escapedBody) on each run. We record:
//   - when P and Q diverge (relative position difference > 1e-3 of the size), and
//     when the close pair's relative vector differs by > 10% (binary phase lost);
//   - each run's snapshot escapes, and whether the body later came back
//     (R fell below half its value at detection): a false escape (test B);
//   - when each run's escape "settles" (R > SETTLE × L0 and the snapshot test holds);
//   - the error history by phase, hierarchical or not (test D);
//   - steps, milliseconds and energy drift per run.
//
//   node slop/escape-horizon.ts [starts=500] [--tmax=1000] [--seed=1] [--workers=18]
//
// Writes output/escape-horizon/<starts>-<seed>.json and prints a summary.

import { availableParallelism } from "node:os";
import { mkdirSync, writeFileSync } from "node:fs";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";

import type { Stepper } from "../src/integrate/types.ts";
import { NBodySystem } from "../src/model/nbody.ts";
import { LemaitreThreeBody } from "../src/regularize/lemaitre.ts";
import { PhysicalTimeStepper } from "../src/regularize/physical-time.ts";
import { RegularizedStepper } from "../src/regularize/switching.ts";

const CHECK_DT = 0.05;
const SAMPLE_DT = 0.5;        // error history resolution
const DIVERGE = 1e-3;         // relative position difference that ends trust (census rule)
const INNER_LOST = 0.1;       // relative difference of the close pair's vector: binary phase lost
const SETTLE = 100;           // R > SETTLE · L0 with the snapshot test holding: settled escape
const MAX_STEPS = 5e6;
const MAX_SECONDS = 120;      // per run
const masses = [1, 1, 1];
const system = new NBodySystem({ masses });

const dist = (q: Float64Array, i: number, j: number) => Math.hypot(q[2 * i]! - q[2 * j]!, q[2 * i + 1]! - q[2 * j + 1]!);
const size = (q: Float64Array) => Math.max(dist(q, 0, 1), dist(q, 0, 2), dist(q, 1, 2));
const inRegion = (x: number, y: number) => x >= 0 && y > 0 && (x + 0.5) ** 2 + y * y <= 1 && Math.hypot(x - 0.5, y) > 0.05;

/** Distance of body k from the centre of mass of the other two. */
function outerR(y: Float64Array, k: number): number {
  const i = (k + 1) % 3, j = (k + 2) % 3;
  return Math.hypot(y[2 * k]! - (y[2 * i]! + y[2 * j]!) / 2, y[2 * k + 1]! - (y[2 * i + 1]! + y[2 * j + 1]!) / 2);
}

/** census-core's snapshot test (equal masses). */
function escapedBody(y: Float64Array, L0: number): number {
  for (let k = 0; k < 3; k++) {
    const i = (k + 1) % 3, j = (k + 2) % 3;
    const cx = (y[2 * i]! + y[2 * j]!) / 2, cy = (y[2 * i + 1]! + y[2 * j + 1]!) / 2;
    const ux = (y[6 + 2 * i]! + y[6 + 2 * j]!) / 2, uy = (y[6 + 2 * i + 1]! + y[6 + 2 * j + 1]!) / 2;
    const Rx = y[2 * k]! - cx, Ry = y[2 * k + 1]! - cy, Vx = y[6 + 2 * k]! - ux, Vy = y[6 + 2 * k + 1]! - uy;
    const R = Math.hypot(Rx, Ry), rij = dist(y, i, j);
    if (R < 5 * L0 || R < 10 * rij || Rx * Vx + Ry * Vy <= 0) continue;
    const Eout = 0.5 * (2 / 3) * (Vx * Vx + Vy * Vy) - 2 / R;
    const vx = y[6 + 2 * i]! - y[6 + 2 * j]!, vy = y[6 + 2 * i + 1]! - y[6 + 2 * j + 1]!;
    const Epair = 0.25 * (vx * vx + vy * vy) - 1 / rij;
    if (Eout > 0 && Epair < 0) return k;
  }
  return -1;
}

/** Closest pair [i, j] and its ratio ρ = r_ij / min(r_ik, r_jk). */
function closestPair(q: Float64Array): { i: number; j: number; rho: number } {
  const d = [dist(q, 1, 2), dist(q, 0, 2), dist(q, 0, 1)]; // index = the third body k
  const k = d.indexOf(Math.min(...d)), i = (k + 1) % 3, j = (k + 2) % 3;
  return { i: Math.min(i, j), j: Math.max(i, j), rho: d[k]! / Math.min(d[i]!, d[j]!) };
}

// --- one run -----------------------------------------------------------------------------------

interface RunRecord {
  status: "settled" | "running" | "failed";
  /** Every snapshot escape: time, body, R at detection, and the time it came back (null if never). */
  escapes: { t: number; body: number; R: number; back: number | null }[];
  tSettle: number | null; body: number; tEnd: number;
  steps: number; ms: number; dH: number;
}

class Run {
  readonly stepper: Stepper;
  readonly out = new Float64Array(12);
  readonly rec: RunRecord = { status: "running", escapes: [], tSettle: null, body: -1, tEnd: 0, steps: 0, ms: 0, dH: 0 };
  private readonly H0: number;
  private readonly deadline: number;
  private open: { t: number; body: number; R: number; back: number | null } | null = null;

  readonly L0: number;

  constructor(y0: Float64Array, make: () => Stepper, L0: number) {
    this.L0 = L0;
    this.stepper = make();
    this.stepper.reset(0, y0);
    this.H0 = system.energy(y0.subarray(0, 6), y0.subarray(6));
    this.deadline = performance.now() + 1000 * MAX_SECONDS;
  }

  get active() { return this.rec.status === "running"; }

  /** Advance to t; returns the state at t (or null if this run is done or failed). */
  advance(t: number): Float64Array | null {
    if (!this.active) return null;
    const t0 = performance.now();
    while (this.stepper.t < t) {
      if (this.stepper.step() !== "ok" || ++this.rec.steps > MAX_STEPS || ((this.rec.steps & 255) === 0 && performance.now() > this.deadline)) {
        this.rec.status = "failed"; this.finish(this.stepper.t, this.stepper.y); this.rec.ms += performance.now() - t0; return null;
      }
    }
    this.stepper.interpolate(t, this.out);
    this.rec.ms += performance.now() - t0;
    this.watch(t, this.out);
    return this.out;
  }

  private watch(t: number, y: Float64Array): void {
    if (this.open !== null) {
      const R = outerR(y, this.open.body);
      if (R < 0.5 * this.open.R) { this.open.back = t; this.open = null; }
      else if (R > SETTLE * this.L0 && escapedBody(y, this.L0) === this.open.body) {
        this.rec.status = "settled"; this.rec.tSettle = t; this.rec.body = this.open.body; this.finish(t, y); return;
      }
    }
    if (this.open === null) {
      const k = escapedBody(y, this.L0);
      if (k >= 0) { this.open = { t, body: k, R: outerR(y, k), back: null }; this.rec.escapes.push(this.open); }
    }
  }

  finish(t: number, y: Float64Array): void {
    this.rec.tEnd = t;
    this.rec.dH = Math.abs(system.energy(y.subarray(0, 6), y.subarray(6)) - this.H0);
  }
}

// --- one start ---------------------------------------------------------------------------------

interface StartRecord {
  x: number; y: number;
  P: RunRecord; Q: RunRecord; P14: RunRecord;
  /** First time P and Q (resp. P and P14) differ by more than DIVERGE × size; null if never while both ran. */
  tDivPQ: number | null; tDivP14: number | null;
  /** First time the close pair's vector differs by more than INNER_LOST (relative), P vs Q. */
  tInnerPQ: number | null;
  /** Error history, P vs Q, every SAMPLE_DT until divergence: [t, log10 absolute position err, log10 relative inner err, ρ]. */
  hist: [number, number, number, number][];
}

function relErr(a: Float64Array, b: Float64Array): number {
  let e = 0;
  for (let k = 0; k < 6; k++) e = Math.max(e, Math.abs(a[k]! - b[k]!));
  return e / size(a);
}

function innerErr(a: Float64Array, b: Float64Array): { e: number; rho: number } {
  const { i, j, rho } = closestPair(a);
  const ax = a[2 * j]! - a[2 * i]!, ay = a[2 * j + 1]! - a[2 * i + 1]!, bx = b[2 * j]! - b[2 * i]!, by = b[2 * j + 1]! - b[2 * i + 1]!;
  return { e: Math.hypot(ax - bx, ay - by) / Math.hypot(ax, ay), rho };
}

function runStart(x: number, y: number, tMax: number): StartRecord {
  const y0 = Float64Array.of(-0.5, 0, 0.5, 0, x, y, 0, 0, 0, 0, 0, 0);
  system.toCenterOfMassFrame(y0, y0);
  system.scaleToEnergy(y0, -1, y0);
  const L0 = size(y0);
  const P = new Run(y0, () => new RegularizedStepper(system, { rtol: 1e-13, atol: 1e-13 }), L0);
  const Q = new Run(y0, () => new PhysicalTimeStepper(system, (energy) => new LemaitreThreeBody({ masses, energy }), { rtol: 1e-13, atol: 1e-13 }), L0);
  const P14 = new Run(y0, () => new RegularizedStepper(system, { rtol: 1e-14, atol: 1e-14 }), L0);
  const rec: StartRecord = { x, y, P: P.rec, Q: Q.rec, P14: P14.rec, tDivPQ: null, tDivP14: null, tInnerPQ: null, hist: [] };
  let nextSample = 0;
  for (let n = 1; ; n++) {
    const t = Math.min(tMax, n * CHECK_DT);
    const a = P.advance(t), b = Q.advance(t), c = P14.advance(t);
    if (a !== null && b !== null) {
      const e = relErr(a, b), { e: ei, rho } = innerErr(a, b);
      if (rec.tDivPQ === null && e > DIVERGE) rec.tDivPQ = t;
      if (rec.tInnerPQ === null && ei > INNER_LOST) rec.tInnerPQ = t;
      if (t >= nextSample && e < 0.1) {
        rec.hist.push([t, Math.round(100 * Math.log10(Math.max(e * size(a), 1e-18))) / 100, Math.round(100 * Math.log10(Math.max(ei, 1e-18))) / 100, Math.round(1000 * rho) / 1000]);
        nextSample = t + SAMPLE_DT;
      }
    }
    if (a !== null && c !== null && rec.tDivP14 === null && relErr(a, c) > DIVERGE) rec.tDivP14 = t;
    if (!P.active && !Q.active && !P14.active) break;
    if (t >= tMax) {
      for (const r of [P, Q, P14]) if (r.active) r.finish(t, r.out);
      break;
    }
  }
  return rec;
}

// --- worker / main -----------------------------------------------------------------------------

if (!isMainThread) {
  const { points, tMax } = workerData as { points: [number, number][]; tMax: number };
  for (const [x, y] of points) parentPort!.postMessage(runStart(x, y, tMax));
  parentPort!.postMessage(null);
}

function mulberry32(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const opt = (name: string, def: number) => Number(args.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? def);
  const starts = Number(args.find((a) => !a.startsWith("--")) ?? 500);
  const tMax = opt("tmax", 1000), seed = opt("seed", 1), nWorkers = Math.min(starts, opt("workers", Math.max(1, availableParallelism() - 2)));
  const rand = mulberry32(seed);
  const points: [number, number][] = [];
  while (points.length < starts) {
    const x = 0.5 * rand(), y = (Math.sqrt(3) / 2) * rand();
    if (inRegion(x, y)) points.push([x, y]);
  }
  console.log(`${starts} starts, t ≤ ${tMax}, seed ${seed}, ${nWorkers} workers`);
  const results: StartRecord[] = [];
  const t0 = performance.now();
  let last = t0;
  await Promise.all(Array.from({ length: nWorkers }, (_, w) => new Promise<void>((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { points: points.filter((_, k) => k % nWorkers === w), tMax } });
    worker.on("message", (m: StartRecord | null) => {
      if (m === null) { resolve(); return; }
      results.push(m);
      const now = performance.now();
      if (now - last > 10000) { last = now; console.log(`  ${results.length}/${starts} (${((now - t0) / 1000).toFixed(0)} s)`); }
    });
    worker.on("error", reject);
  })));
  const seconds = (performance.now() - t0) / 1000;
  console.log(`done in ${seconds.toFixed(0)} s`);
  const OUT = new URL("../output/escape-horizon/", import.meta.url);
  mkdirSync(OUT, { recursive: true });
  writeFileSync(new URL(`${starts}-${seed}.json`, OUT), JSON.stringify({ starts, tMax, seed, seconds, results }));
  summarize(results);
}

// --- summary -----------------------------------------------------------------------------------

function pct(n: number, d: number) { return `${n} (${d ? ((100 * n) / d).toFixed(1) : "–"}%)`; }
function quantiles(v: number[]) {
  const s = [...v].sort((a, b) => a - b), q = (p: number) => s[Math.min(s.length - 1, Math.floor(p * s.length))]!;
  return s.length ? `median ${q(0.5).toFixed(1)}, 90% ${q(0.9).toFixed(1)}, max ${s[s.length - 1]!.toFixed(1)}` : "–";
}

export function summarize(results: StartRecord[]): void {
  const N = results.length;
  const settledP = results.filter((r) => r.P.status === "settled");
  console.log(`\nOutcome of P (LC 1e-13):`);
  for (const s of ["settled", "running", "failed"] as const) console.log(`  ${s.padEnd(8)} ${pct(results.filter((r) => r.P.status === s).length, N)}`);
  console.log(`  settle time: ${quantiles(settledP.map((r) => r.P.tSettle!))}`);
  const openAtEnd = results.filter((r) => r.P.status === "running" && r.P.escapes.length > 0 && r.P.escapes[r.P.escapes.length - 1]!.back === null);
  console.log(`  running, with a snapshot escape still open at the end: ${pct(openAtEnd.length, N)}`);

  // The key number: the final snapshot escape (the one that settled) fired before P and Q diverged.
  const finalEsc = (r: StartRecord) => r.P.escapes[r.P.escapes.length - 1]!;
  const before = settledP.filter((r) => r.tDivPQ === null || finalEsc(r).t < r.tDivPQ);
  console.log(`\nSettled escapes whose (final) detection came before P and Q diverged: ${pct(before.length, settledP.length)}  → ${pct(before.length, N)} of all starts`);
  console.log(`  detection time of those: ${quantiles(before.map((r) => finalEsc(r).t))}`);
  console.log(`  detection time of the rest: ${quantiles(settledP.filter((r) => !before.includes(r)).map((r) => finalEsc(r).t))}`);
  console.log(`  divergence time P vs Q (all starts that diverged): ${quantiles(results.filter((r) => r.tDivPQ !== null).map((r) => r.tDivPQ!))}`);
  console.log(`  P vs P14 diverged: ${pct(results.filter((r) => r.tDivP14 !== null).length, N)}, P vs Q: ${pct(results.filter((r) => r.tDivPQ !== null).length, N)}`);

  // Body agreement among the three runs, split by trusted (before divergence) or not.
  const agree = (rs: StartRecord[]) => rs.filter((r) => r.Q.status === "settled" && r.P14.status === "settled" && r.Q.body === r.P.body && r.P14.body === r.P.body).length;
  const allSettled = (rs: StartRecord[]) => rs.filter((r) => r.Q.status === "settled" && r.P14.status === "settled").length;
  const after = settledP.filter((r) => !before.includes(r));
  console.log(`\nSame escaping body in P, Q and P14 (where all three settled):`);
  console.log(`  detected before divergence: ${pct(agree(before), allSettled(before))}`);
  console.log(`  detected after divergence:  ${pct(agree(after), allSettled(after))}`);

  // Test B: false escapes.
  const runs = results.flatMap((r) => [r.P, r.Q, r.P14]);
  const fired = runs.flatMap((r) => r.escapes), back = fired.filter((e) => e.back !== null);
  console.log(`\nSnapshot escapes (all three runs): ${fired.length}, came back: ${pct(back.length, fired.length)}`);
  console.log(`  starts where P had at least one false escape: ${pct(results.filter((r) => r.P.escapes.some((e) => e.back !== null)).length, N)}`);
  console.log(`  time away of false escapes: ${quantiles(back.map((e) => e.back! - e.t))}`);

  // Cost and conservation.
  for (const name of ["P", "Q", "P14"] as const) {
    const rs = results.map((r) => r[name]);
    console.log(`\n${name}: ms ${quantiles(rs.map((r) => r.ms))}; steps ${quantiles(rs.map((r) => r.steps))}`);
    console.log(`   |ΔH|: ${quantiles(rs.map((r) => Math.log10(Math.max(r.dH, 1e-18))))} (log10)`);
  }

  // Test D: growth rate of log10 error, hierarchical (ρ < 0.1) vs not, from consecutive samples.
  // Column 1: absolute position error; column 2: the close pair's relative vector (binary phase).
  for (const [col, label] of [[1, "absolute position"], [2, "close pair's relative vector"]] as const) {
    let hierD = 0, hierT = 0, demD = 0, demT = 0;
    for (const r of results) for (let k = 1; k < r.hist.length; k++) {
      const a = r.hist[k - 1]!, b = r.hist[k]!, e0 = a[col], e1 = b[col];
      if (e0 < -14 || e1 < -14) continue; // at round-off: no information
      if (a[3] < 0.1 && b[3] < 0.1) { hierD += e1 - e0; hierT += b[0] - a[0]; } else if (a[3] >= 0.1 && b[3] >= 0.1) { demD += e1 - e0; demT += b[0] - a[0]; }
    }
    console.log(`\nError growth P vs Q, ${label} (decades per unit time): hierarchical (ρ < 0.1) ${(hierD / hierT).toFixed(4)} over t = ${hierT.toFixed(0)}; otherwise ${(demD / demT).toFixed(4)} over t = ${demT.toFixed(0)}`);
  }
}

if (isMainThread) await main();
