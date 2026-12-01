// Escape maps on the shape sphere, stage 1 (double precision, JS).
// docs/plans/escape-maps.md.
//
// Free-fall (brake) starts for any masses, one per node of a grid on the
// Lambert equal-area disk of the upper hemisphere (s₃ > 0) of the shape sphere,
// at energy −1. The grids are nested: level N has the nodes (i, j) of the finest
// grid (NF = 512) with i, j multiples of NF/N, so each level adds points to the
// coarser ones. Work goes level by level, every mass ratio at each level before
// the next, so stopping at any moment leaves complete coarser maps.
//
// Per start: switching Levi-Civita at 1e-13 (P) and 1e-14 (P14), compared every
// CHECK_DT. Trusted escape when both runs' snapshot escape tests name the same
// body before the runs differ by more than DIVERGE × size; otherwise grey with
// the reason. Grey starts (and 1% of trusted ones, for validation) carry their
// initial state y0 so the double-double stage (slop/julia/escape-dd.jl) starts
// from exactly the same state.
//
//   node --experimental-strip-types slop/escape-sphere.ts [--levels=64,128,256,512] [--masses=1,1,1;1,2,4] [--workers=10] [--out=escape-maps]
//
// Writes output/<out>/<m1>-<m2>-<m3>/stage1/N<level>.jsonl, one JSON line per
// start, appended as batches finish. Resumable: rerun the same command and
// finished starts are skipped. Progress: output/<out>/stage1.log.

import { availableParallelism } from "node:os";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";

import { ThreeBodyShape } from "../src/coords/shape.ts";
import { brakeState } from "../src/ics/brake.ts";
import { NBodySystem } from "../src/model/nbody.ts";
import { RegularizedStepper } from "../src/regularize/switching.ts";

export const NF = 512;
const CHECK_DT = 0.05;
const DIVERGE = 1e-3;
const T_MAX = 1000;
const MAX_STEPS = 2e6;
const MAX_SECONDS = 30;
const ENERGY = -1;

// Codes: 0..2 = trusted escape of that body (0-based); then why it is grey.
export const CODES = ["mass 1", "mass 2", "mass 3", "diverged", "disagree", "failed", "no escape"] as const;
export const DIVERGED = 3, DISAGREE = 4, FAILED = 5, NO_ESCAPE = 6;

/**
 * Grid node (i, j) of the finest grid → point (u, v) of the disk of radius √2.
 * Every node is shifted by half a finest cell, so no node lies on the disk's
 * axes: for equal masses those are symmetry lines (isosceles shapes), whose
 * free falls end in exact collisions. Coarser levels are still subsets.
 */
export const nodeUV = (i: number, j: number): [number, number] => [Math.SQRT2 * (2 * (i + 0.5) / NF - 1), Math.SQRT2 * (2 * (j + 0.5) / NF - 1)];
/** Inverse Lambert azimuthal equal-area projection from L₊ = (0, 0, 1): disk point → shape s with s₃ > 0. */
export function lambertToShape(u: number, v: number): [number, number, number] {
  const rho2 = u * u + v * v, f = Math.sqrt(Math.max(0, 1 - rho2 / 4));
  return [u * f, v * f, 1 - rho2 / 2];
}
/** Nodes of level N strictly inside the disk (not on the rim, where shapes are collinear). */
export function levelNodes(N: number): [number, number][] {
  const step = NF / N, out: [number, number][] = [];
  for (let i = 0; i < NF; i += step) for (let j = 0; j < NF; j += step) {
    const [u, v] = nodeUV(i, j);
    if (u * u + v * v < 2 * (1 - 1e-9)) out.push([i, j]);
  }
  return out;
}
export const massKey = (m: readonly number[]) => m.join("-");

const dist = (q: Float64Array, i: number, j: number) => Math.hypot(q[2 * i]! - q[2 * j]!, q[2 * i + 1]! - q[2 * j + 1]!);
const size = (q: Float64Array) => Math.max(dist(q, 0, 1), dist(q, 0, 2), dist(q, 1, 2));

/** Snapshot escape test, any masses: body k far, leaving, hyperbolic relative to a bound pair i–j. −1 if none. */
export function escapedBody(y: Float64Array, m: readonly number[], L0: number): number {
  for (let k = 0; k < 3; k++) {
    const i = (k + 1) % 3, j = (k + 2) % 3, mi = m[i]!, mj = m[j]!, mk = m[k]!, Mij = mi + mj;
    const cx = (mi * y[2 * i]! + mj * y[2 * j]!) / Mij, cy = (mi * y[2 * i + 1]! + mj * y[2 * j + 1]!) / Mij;
    const ux = (mi * y[6 + 2 * i]! + mj * y[6 + 2 * j]!) / Mij, uy = (mi * y[6 + 2 * i + 1]! + mj * y[6 + 2 * j + 1]!) / Mij;
    const Rx = y[2 * k]! - cx, Ry = y[2 * k + 1]! - cy, Vx = y[6 + 2 * k]! - ux, Vy = y[6 + 2 * k + 1]! - uy;
    const R = Math.hypot(Rx, Ry), rij = dist(y, i, j);
    if (R < 5 * L0 || R < 10 * rij || Rx * Vx + Ry * Vy <= 0) continue;
    const mu = (mk * Mij) / (mk + Mij), Eout = 0.5 * mu * (Vx * Vx + Vy * Vy) - (mk * Mij) / R;
    const muij = (mi * mj) / Mij, vx = y[6 + 2 * i]! - y[6 + 2 * j]!, vy = y[6 + 2 * i + 1]! - y[6 + 2 * j + 1]!;
    const Epair = 0.5 * muij * (vx * vx + vy * vy) - (mi * mj) / rij;
    if (Eout > 0 && Epair < 0) return k;
  }
  return -1;
}

/** Distance of body k from the centre of mass of the other two. */
function outerR(y: Float64Array, m: readonly number[], k: number): number {
  const i = (k + 1) % 3, j = (k + 2) % 3, Mij = m[i]! + m[j]!;
  return Math.hypot(y[2 * k]! - (m[i]! * y[2 * i]! + m[j]! * y[2 * j]!) / Mij, y[2 * k + 1]! - (m[i]! * y[2 * i + 1]! + m[j]! * y[2 * j + 1]!) / Mij);
}

/** At an escape of body k: speed at infinity of k relative to the pair, and the pair's a and e. */
function escapeElements(y: Float64Array, m: readonly number[], k: number): { vInf: number; a: number; e: number } {
  const i = (k + 1) % 3, j = (k + 2) % 3, mi = m[i]!, mj = m[j]!, mk = m[k]!, Mij = mi + mj;
  const cx = (mi * y[2 * i]! + mj * y[2 * j]!) / Mij, cy = (mi * y[2 * i + 1]! + mj * y[2 * j + 1]!) / Mij;
  const ux = (mi * y[6 + 2 * i]! + mj * y[6 + 2 * j]!) / Mij, uy = (mi * y[6 + 2 * i + 1]! + mj * y[6 + 2 * j + 1]!) / Mij;
  const Rx = y[2 * k]! - cx, Ry = y[2 * k + 1]! - cy, Vx = y[6 + 2 * k]! - ux, Vy = y[6 + 2 * k + 1]! - uy;
  const mu = (mk * Mij) / (mk + Mij), Eout = 0.5 * mu * (Vx * Vx + Vy * Vy) - (mk * Mij) / Math.hypot(Rx, Ry);
  const rx = y[2 * j]! - y[2 * i]!, ry = y[2 * j + 1]! - y[2 * i + 1]!, vx = y[6 + 2 * j]! - y[6 + 2 * i]!, vy = y[6 + 2 * j + 1]! - y[6 + 2 * i + 1]!;
  const muij = (mi * mj) / Mij, Epair = 0.5 * muij * (vx * vx + vy * vy) - (mi * mj) / Math.hypot(rx, ry);
  const L = muij * (rx * vy - ry * vx);
  return {
    vInf: Math.sqrt(Math.max(0, (2 * Eout) / mu)),
    a: -(mi * mj) / (2 * Epair),
    e: Math.sqrt(Math.max(0, 1 + (2 * Epair * L * L) / (muij * (mi * mj) ** 2))),
  };
}

export interface Record1 {
  i: number; j: number; code: number;
  t: number;              // time of the decision (escape agreed, divergence, failure, or T_MAX)
  tLast?: number;         // escape began: the last check at which the escaping body was within 2 L0 of the other two
  tDiv: number | null;    // when P and P14 first differed by > DIVERGE × size (null: not before stopping)
  bodyP: number;          // P's own snapshot escape (−1 if none): a guess when grey
  vInf?: number; a?: number; e?: number;
  rmin: number; steps: number; ms: number; dH: number;
  val?: 1;                // trusted start sampled for double-double validation
  y0?: number[];          // initial state (grey and validation starts)
}

/**
 * The masses actually integrated: the given ratios scaled to total 3. Only the
 * ratios matter for free fall; at energy −1 this keeps time scales comparable
 * across ratios (the equal-mass case stays (1, 1, 1)). Without it, (1, 10, 100)
 * at energy −1 has a dynamical time of about 3,500.
 */
export const normalized = (masses: readonly number[]) => { const s = masses.reduce((a, b) => a + b, 0); return masses.map((m) => (3 * m) / s); };

/** Stage 1 for one grid node. */
export function classifyStart(ratios: readonly number[], i: number, j: number): Record1 {
  const [u, v] = nodeUV(i, j);
  return classifyShape(ratios, lambertToShape(u, v), i, j);
}

/** Stage 1 for the brake start of shape s (s₃ > 0); i, j only label the record. */
export function classifyShape(ratios: readonly number[], s: readonly number[], i: number, j: number): Record1 {
  const masses = normalized(ratios);
  const system = new NBodySystem({ masses: [...masses] }), shape = new ThreeBodyShape(masses);
  const y0 = new Float64Array(12);
  brakeState(system, shape, s, ENERGY, y0);
  system.toCenterOfMassFrame(y0, y0);
  const L0 = size(y0), H0 = system.energy(y0.subarray(0, 6), y0.subarray(6));
  const t0 = performance.now(), deadline = t0 + 1000 * MAX_SECONDS;
  const runs = [1e-13, 1e-14].map((tol) => {
    const st = new RegularizedStepper(system, { rtol: tol, atol: tol });
    st.reset(0, y0);
    return { st, out: new Float64Array(12), body: -1, steps: 0, lastClose: [0, 0, 0] };
  });
  let tDiv: number | null = null, rmin = Infinity, code = NO_ESCAPE, t = 0;
  outer: for (t = CHECK_DT; t <= T_MAX + 1e-9; t += CHECK_DT) {
    for (const r of runs) {
      while (r.st.t < t) {
        if (r.st.step() !== "ok" || ++r.steps > MAX_STEPS || ((r.steps & 255) === 0 && performance.now() > deadline)) { code = FAILED; break outer; }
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
  const P = runs[0]!;
  const rec: Record1 = {
    i, j, code, t: Math.round(t * 100) / 100, tDiv, bodyP: P.body,
    rmin: Number(rmin.toPrecision(3)), steps: P.steps + runs[1]!.steps, ms: Math.round(performance.now() - t0),
    dH: Number(Math.abs(system.energy(P.out.subarray(0, 6), P.out.subarray(6)) - H0).toPrecision(2)),
  };
  if (P.body >= 0) rec.tLast = Math.round(P.lastClose[P.body]! * 100) / 100;
  if (code < 3) {
    const el = escapeElements(P.out, masses, code);
    rec.vInf = Number(el.vInf.toPrecision(6)); rec.a = Number(el.a.toPrecision(6)); rec.e = Number(el.e.toPrecision(6));
    if (hash(i, j, massKey(ratios)) % 100 === 0) rec.val = 1;
  }
  if (code >= 3 || rec.val) rec.y0 = Array.from(y0);
  return rec;
}

/** A fixed pseudo-random number for a start (for the validation sample). */
function hash(i: number, j: number, key: string): number {
  let h = 2166136261;
  for (const c of `${i},${j},${key}`) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// --- worker: classify batches on request ---------------------------------------------------------

if (!isMainThread && workerData === "escape-sphere") {
  parentPort!.on("message", (job: { masses: number[]; nodes: [number, number][] } | null) => {
    if (job === null) { process.exit(0); }
    const out: Record1[] = [];
    for (const [i, j] of job.nodes) {
      try { out.push(classifyStart(job.masses, i, j)); }
      catch (err) { out.push({ i, j, code: FAILED, t: 0, tDiv: null, bodyP: -1, rmin: NaN, steps: 0, ms: 0, dH: NaN }); console.error(`start ${i},${j}: ${err}`); }
    }
    parentPort!.postMessage(out);
  });
  parentPort!.postMessage("ready");
}

// --- main: the job queue -----------------------------------------------------------------------------

function parseArgs() {
  const args = process.argv.slice(2), get = (k: string) => args.find((a) => a.startsWith(`--${k}=`))?.split("=")[1];
  return {
    levels: (get("levels") ?? "64,128,256,512").split(",").map(Number),
    masses: (get("masses") ?? "1,1,1;1,2,4;1,5,25;1,10,100").split(";").map((m) => m.split(",").map(Number)),
    workers: Number(get("workers") ?? Math.max(1, availableParallelism() - 10)),
    out: get("out") ?? "escape-maps",
  };
}

async function main(): Promise<void> {
  const { levels, masses, workers, out } = parseArgs();
  const root = new URL(`../output/${out}/`, import.meta.url);
  mkdirSync(root, { recursive: true });
  const log = (msg: string) => { const line = `${new Date().toISOString()}  ${msg}`; console.log(line); appendFileSync(new URL("stage1.log", root), line + "\n"); };
  log(`start: levels ${levels.join(",")}, masses ${masses.map(massKey).join(" ")}, ${workers} workers`);

  // Jobs in order: level by level, every mass ratio at each level; skip starts already saved.
  const BATCH = 50;
  const jobs: { masses: number[]; level: number; nodes: [number, number][]; file: URL }[] = [];
  const seen = new Map<string, Set<string>>(); // mass key → saved "i,j"
  for (const m of masses) {
    const dir = new URL(`${massKey(m)}/stage1/`, root);
    mkdirSync(dir, { recursive: true });
    const done = new Set<string>();
    for (const N of levels) {
      const f = new URL(`N${N}.jsonl`, dir);
      if (existsSync(f)) for (const line of readFileSync(f, "utf8").split("\n")) {
        if (!line) continue;
        try { const r = JSON.parse(line) as Record1; done.add(`${r.i},${r.j}`); } catch { /* a line cut by a crash: redo that start */ }
      }
    }
    seen.set(massKey(m), done);
  }
  const claimed = new Map([...seen].map(([k, s]) => [k, new Set(s)]));
  for (const N of levels) for (const m of masses) {
    const done = claimed.get(massKey(m))!;
    const todo = levelNodes(N).filter(([i, j]) => !done.has(`${i},${j}`));
    for (const [i, j] of todo) done.add(`${i},${j}`); // a node of a coarser level belongs to it, not to this one
    // Interleave so each batch has a spread of the disk (easy and hard regions mixed).
    const order = todo.map((n, k) => ({ n, key: (k * 2654435761) % 4294967296 })).sort((a, b) => a.key - b.key).map((x) => x.n);
    const file = new URL(`${massKey(m)}/stage1/N${N}.jsonl`, root);
    for (let k = 0; k < order.length; k += BATCH) jobs.push({ masses: m, level: N, nodes: order.slice(k, k + BATCH), file });
  }
  const total = jobs.reduce((a, j) => a + j.nodes.length, 0);
  log(`${total} starts to do in ${jobs.length} batches`);

  let next = 0, doneStarts = 0, lastLog = performance.now();
  const t0 = performance.now(), counts = new Array(CODES.length).fill(0);
  await Promise.all(Array.from({ length: workers }, () => new Promise<void>((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: "escape-sphere" });
    let current: (typeof jobs)[0] | null = null;
    const feed = () => {
      if (next >= jobs.length) { worker.postMessage(null); resolve(); return; }
      current = jobs[next++]!;
      worker.postMessage({ masses: current.masses, nodes: current.nodes });
    };
    worker.on("message", (msg: "ready" | Record1[]) => {
      if (msg !== "ready" && current !== null) {
        appendFileSync(current.file, msg.map((r) => JSON.stringify(r)).join("\n") + "\n");
        doneStarts += msg.length;
        for (const r of msg) counts[r.code]++;
        const now = performance.now();
        if (now - lastLog > 60000) {
          lastLog = now;
          const rate = doneStarts / ((now - t0) / 1000);
          log(`${doneStarts}/${total} (${(100 * doneStarts / total).toFixed(1)}%), ${rate.toFixed(0)} starts/s, ETA ${((total - doneStarts) / rate / 3600).toFixed(1)} h; now ${massKey(current.masses)} N${current.level}; ` +
            CODES.map((c, k) => `${c} ${counts[k]}`).join(", "));
        }
      }
      feed();
    });
    worker.on("error", reject);
  })));
  log(`done: ${doneStarts} starts in ${((performance.now() - t0) / 3600000).toFixed(2)} h`);
}

if (isMainThread && process.argv[1]?.endsWith("escape-sphere.ts")) await main();
