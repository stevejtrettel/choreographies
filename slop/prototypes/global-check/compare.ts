// Ours (switching regularization) against the global regularization, at random initial conditions
// of both surveys (NOTES.md). Each initial condition is run twice, identically but for the
// equations: same section, stopping rules, returns and tolerance (1e-12). Resumable.
//
//   node slop/prototypes/global-check/compare.ts <eight|brake> [--n=100] [--workers=6] [--seed=1] [--returns=…]
//
// Output: output/global-check/<problem>.jsonl, one line per initial condition:
//   { id, phase, x, y, survey, ours: Run, global: Run, diff: { k → max |Δ| over returns 1..k } }
// where Run = { stopped, returns, seconds, energy } (energy: max relative energy error at the returns).

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { EventLocator, freeFallStart, LemaitreThreeBody, PhysicalTimeStepper, RegularizedStepper, signedArea, signedAreaRate, type Stepper } from "../../../src/index.ts";
import * as E8 from "../eight-section/core.ts";
import * as BR from "../section/core.ts";

type Kind = "ours" | "global";
interface Run { stopped: string; returns: number; seconds: number; energy: number; points: number[][] }
interface IC { id: number; phase: string; x: number; y: number }

const root = new URL("../../../output/", import.meta.url).pathname;
const TOL = 1e-12;

function stepper(kind: Kind, system: typeof E8.system, masses: number[], tol = TOL): Stepper {
  return kind === "ours"
    ? new RegularizedStepper(system, { rtol: tol, atol: tol })
    : new PhysicalTimeStepper(system, (energy) => new LemaitreThreeBody({ masses, energy }), { rtol: tol, atol: tol });
}

const pairs = (q: Float64Array) => [Math.hypot(q[2]! - q[0]!, q[3]! - q[1]!), Math.hypot(q[4]! - q[0]!, q[5]! - q[1]!), Math.hypot(q[4]! - q[2]!, q[5]! - q[3]!)];

/** The eight: E8.sectionRun with the stepper chosen (same stops: pair < 1e-6, pair > 10). */
function runEight(kind: Kind, x: number, y: number, returns: number, tol = TOL): Run {
  const t0 = performance.now(), sys = E8.system, st = stepper(kind, sys, [...E8.MASSES], tol);
  const ev = new EventLocator({ g: (_, s) => signedArea(s), slope: (_, s) => signedAreaRate(s) }, 12);
  const y0 = E8.startState(x, y), e0 = sys.energy(y0.subarray(0, 6), y0.subarray(6));
  st.reset(0, y0); ev.begin(0, st.y);
  const out: Run = { stopped: "returns", returns: 0, seconds: 0, energy: 0, points: [E8.sectionCoords(y0)] };
  const passages = E8.PASSAGES_PER_MAP * returns, tMax = 3 * returns * E8.SIMO.E.period, yi = new Float64Array(12);
  const dist = (t: number) => { st.interpolate(t, yi); return sys.closestPair(yi.subarray(0, 6)).distance; };
  let n = 0;
  outer: while (n < passages) {
    if (st.t >= tMax) { out.stopped = "time"; break; }
    if (st.step(tMax) !== "ok") { out.stopped = "integrator"; break; }
    const d = pairs(st.y);
    if (Math.max(...d) > 10) { out.stopped = "escape"; break; }
    let near = Math.min(...d, dist(st.tPrev));
    if (near < 0.02) {
      const a = st.tPrev, b = st.t, N = 64; let jBest = 0;
      for (let j = 0; j <= N; j++) { const dd = dist(a + ((b - a) * j) / N); if (dd < near) { near = dd; jBest = j; } }
      let lo = a + ((b - a) * Math.max(0, jBest - 1)) / N, hi = a + ((b - a) * Math.min(N, jBest + 1)) / N;
      for (let it = 0; it < 100 && hi - lo > 0; it++) { const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3; if (dist(m1) < dist(m2)) hi = m2; else lo = m1; }
      near = Math.min(near, dist((lo + hi) / 2));
    }
    if (near < 1e-6) { out.stopped = "collision"; break; }
    for (const c of ev.scan(st)) {
      n++;
      if (n % E8.PASSAGES_PER_MAP === 0) {
        out.points.push(E8.sectionCoords(c.y));
        out.energy = Math.max(out.energy, Math.abs(sys.energy(c.y.subarray(0, 6), c.y.subarray(6)) / e0 - 1));
      }
      if (n >= passages) break outer;
    }
  }
  out.returns = out.points.length - 1;
  out.seconds = (performance.now() - t0) / 1000;
  return out;
}

/** The brake search: BR.sectionRun with the stepper chosen (same stop: a pair 20× the widest at t = 0). */
function runBrake(kind: Kind, x: number, y: number, returns: number, tol = TOL): Run {
  const t0 = performance.now(), sys = BR.system, m = sys.masses, st = stepper(kind, sys, [...BR.MASSES], tol);
  const Idot = (_: number, s: Float64Array) => { let d = 0; for (let i = 0; i < 3; i++) d += m[i]! * (s[2 * i]! * s[6 + 2 * i]! + s[2 * i + 1]! * s[7 + 2 * i]!); return 2 * d; };
  const Iddot = (_: number, s: Float64Array) => 4 * sys.kineticEnergy(s.subarray(6)) - 2 * sys.forceFunction(s.subarray(0, 6));
  const ev = new EventLocator({ g: Idot, slope: Iddot }, 12);
  const y0 = freeFallStart(sys, x, y, BR.ENERGY).y0, e0 = sys.energy(y0.subarray(0, 6), y0.subarray(6)), size0 = Math.max(...pairs(y0));
  st.reset(0, y0); ev.begin(0, st.y);
  const out: Run = { stopped: "returns", returns: 0, seconds: 0, energy: 0, points: [BR.shape(y0)] };
  const tMax = 4 * returns * BR.TAU0;
  while (out.points.length <= returns) {
    if (st.t >= tMax) { out.stopped = "time"; break; }
    if (st.step(tMax) !== "ok") { out.stopped = "integrator"; break; }
    if (Math.max(...pairs(st.y)) > 20 * size0) { out.stopped = "escape"; break; }
    for (const c of ev.scan(st)) if (c.direction === -1 && out.points.length <= returns) {
      out.points.push(BR.shape(c.y));
      out.energy = Math.max(out.energy, Math.abs(sys.energy(c.y.subarray(0, 6), c.y.subarray(6)) / e0 - 1));
    }
  }
  out.returns = out.points.length - 1;
  out.seconds = (performance.now() - t0) / 1000;
  return out;
}

const KS = [10, 100, 1000, 3000, 5000, 10000];
function compare(a: Run, b: Run): Record<string, number> {
  const out: Record<string, number> = {}, n = Math.min(a.points.length, b.points.length);
  let worst = 0;
  for (let k = 1; k < n; k++) {
    const p = a.points[k]!, q = b.points[k]!;
    worst = Math.max(worst, ...p.map((v, i) => Math.abs(v - q[i]!)));
    if (KS.includes(k)) out[k] = worst;
  }
  out.common = n - 1; out.all = worst;
  return out;
}

/**
 * The two runs as pictures: in each 2D view (coordinates 0–2 and 1–3), cut the box around both point
 * sets into 64 × 64 cells and compare the occupied cells (Jaccard: shared / either). 1 = same picture.
 */
function pictures(a: Run, b: Run): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [i, j] of [[0, 2], [1, 3]] as const) {
    const P = [...a.points, ...b.points];
    const lo = [Math.min(...P.map((p) => p[i]!)), Math.min(...P.map((p) => p[j]!))], hi = [Math.max(...P.map((p) => p[i]!)), Math.max(...P.map((p) => p[j]!))];
    const cell = (p: number[]) => { const u = Math.min(63, Math.floor(((p[i]! - lo[0]!) / (hi[0]! - lo[0]! || 1)) * 64)), v = Math.min(63, Math.floor(((p[j]! - lo[1]!) / (hi[1]! - lo[1]! || 1)) * 64)); return 64 * u + v; };
    const A = new Set(a.points.map(cell)), B = new Set(b.points.map(cell));
    let both = 0; for (const c of A) if (B.has(c)) both++;
    out[`${i}${j}`] = both / (A.size + B.size - both);
  }
  return out;
}

/** One job: an initial condition run by several methods, compared with the first ("ours"). */
export interface Job extends IC { problem: "eight" | "brake"; survey: string; group: string; kinds: string[] }
const METHODS: Record<string, { kind: Kind; tol: number }> = { ours: { kind: "ours", tol: 1e-12 }, global: { kind: "global", tol: 1e-12 }, ours13: { kind: "ours", tol: 1e-13 } };
function doJob(j: Job) {
  const run = j.problem === "eight" ? runEight : runBrake, returns = j.problem === "eight" ? 5000 : 10000;
  const runs: Record<string, Run> = {};
  for (const k of j.kinds) runs[k] = run(METHODS[k]!.kind, j.x, j.y, returns, METHODS[k]!.tol);
  const strip = ({ points: _p, ...r }: Run) => r;
  const res: Record<string, unknown> = { ...j };
  for (const k of j.kinds) {
    res[k] = strip(runs[k]!);
    if (k !== "ours") { res[`diff_${k}`] = compare(runs.ours!, runs[k]!); res[`pic_${k}`] = pictures(runs.ours!, runs[k]!); }
  }
  return res;
}

// --- worker --------------------------------------------------------------------------------------

if (!isMainThread && (workerData as { jobs?: boolean }).jobs) {
  parentPort!.on("message", (j: Job | null) => { if (j === null) process.exit(0); parentPort!.postMessage(doJob(j)); });
  parentPort!.postMessage(null);
} else if (!isMainThread) {
  const { problem, returns } = workerData as { problem: string; returns: number };
  const run = problem === "eight" ? runEight : runBrake;
  parentPort!.on("message", (ic: (IC & { survey: string }) | null) => {
    if (ic === null) process.exit(0);
    const ours = run("ours", ic.x, ic.y, returns), global = run("global", ic.x, ic.y, returns);
    const strip = ({ points: _p, ...r }: Run) => r;
    parentPort!.postMessage({ ...ic, ours: strip(ours), global: strip(global), diff: compare(ours, global) });
  });
  parentPort!.postMessage(null);
}

// --- main ----------------------------------------------------------------------------------------

if (isMainThread && process.argv[2] === "jobs") {
  // node compare.ts jobs <jobs.json> <out.jsonl> [--workers=6]: run every job not yet in out, in order.
  const workers = Number(process.argv.find((s) => s.startsWith("--workers="))?.slice(10) ?? 6);
  const jobs: Job[] = JSON.parse(readFileSync(process.argv[3]!, "utf8")), outFile = process.argv[4]!;
  const key = (j: { problem: string; id: number; group: string }) => `${j.problem}/${j.id}/${j.group}`;
  const done = new Set(existsSync(outFile) ? readFileSync(outFile, "utf8").split("\n").filter(Boolean).map((l) => key(JSON.parse(l))) : []);
  const todo = jobs.filter((j) => !done.has(key(j)));
  console.log(`${jobs.length} jobs, ${done.size} done, ${todo.length} to go, ${workers} workers`);
  let next = 0, finished = 0; const t0 = Date.now();
  await Promise.all(Array.from({ length: workers }, () => new Promise<void>((resolve) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { jobs: true } });
    w.on("message", (r: Record<string, unknown> | null) => {
      if (r) {
        appendFileSync(outFile, JSON.stringify(r) + "\n"); finished++;
        const o = r.ours as Run, g = r.global as Run | undefined;
        console.log(`${finished}/${todo.length} ${((Date.now() - t0) / 60000).toFixed(1)} min  ${r.problem} ${r.group} #${r.id}  ours ${o.stopped}@${o.returns}${g ? `  global ${g.stopped}@${g.returns}` : ""}`);
      }
      if (next < todo.length) w.postMessage(todo[next++]); else { w.postMessage(null); resolve(); }
    });
    w.on("error", (e) => { console.error("worker error:", e); resolve(); });
  })));
} else if (isMainThread) {
  const opt = (k: string) => process.argv.find((s) => s.startsWith(`--${k}=`))?.slice(k.length + 3);
  const problem = process.argv[2];
  if (problem !== "eight" && problem !== "brake") { console.log("usage: compare.ts <eight|brake> [--n=100] [--workers=6] [--seed=1]"); process.exit(1); }
  const n = Number(opt("n") ?? 100), workers = Number(opt("workers") ?? 6), seed = Number(opt("seed") ?? 1);
  const survey = problem === "eight" ? "eight-section/survey/eight" : "section/survey/island";
  const returns = Number(opt("returns") ?? (problem === "eight" ? 5000 : 10000));
  const fates = new Map<number, string>();
  for (const l of readFileSync(`${root}${survey}/results.jsonl`, "utf8").split("\n")) if (l) { const r = JSON.parse(l); fates.set(r.id, r.stopped); }
  const all: IC[] = JSON.parse(readFileSync(`${root}${survey}/config.json`, "utf8")).starts;
  // Seeded shuffle (mulberry32), take the first n.
  let a = seed >>> 0;
  const rand = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pool = [...all];
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pool[i], pool[j]] = [pool[j]!, pool[i]!]; }
  const pick = pool.slice(0, n).map((s) => ({ ...s, survey: fates.get(s.id) ?? "?" }));
  mkdirSync(`${root}global-check`, { recursive: true });
  const outFile = `${root}global-check/${problem}.jsonl`;
  const done = new Set(existsSync(outFile) ? readFileSync(outFile, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l).id) : []);
  const todo = pick.filter((s) => !done.has(s.id));
  console.log(`${problem}: ${n} random initial conditions (seed ${seed}), ${done.size} done, ${todo.length} to go, ${returns} returns, ${workers} workers`);
  let next = 0, finished = 0; const t0 = Date.now();
  await Promise.all(Array.from({ length: workers }, () => new Promise<void>((resolve) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { problem, returns } });
    w.on("message", (r: unknown) => {
      if (r) {
        appendFileSync(outFile, JSON.stringify(r) + "\n");
        finished++;
        const x = r as { ours: Run; global: Run; diff: Record<string, number> };
        console.log(`${finished}/${todo.length}  ${((Date.now() - t0) / 60000).toFixed(1)} min  ours ${x.ours.stopped}@${x.ours.returns} global ${x.global.stopped}@${x.global.returns}  max|Δ| ${x.diff.all!.toExponential(1)}`);
      }
      if (next < todo.length) w.postMessage(todo[next++]); else { w.postMessage(null); resolve(); }
    });
    w.on("error", (e) => { console.error("worker error:", e); resolve(); });
  })));
}
