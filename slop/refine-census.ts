// Syzygy census with boundary refinement: a coarse grid of free-fall starts, then,
// round after round, more starts where neighboring words differ, the earliest
// differences first. Every start is saved as soon as it is computed, and a
// stopped run resumes where it was. Plan: docs/plans/deep-syzygy-census.md §4.
// One start: slop/census-core.ts.
//
//   node slop/refine-census.ts init <name> --spacing=h0 --levels=K [--window=x0,y0,x1,y1]
//        [--letters=25] [--exclude=0.05] [--workers=8] [--job=1000] [--round=50000]
//        [--max-seconds=60] [--dilate-levels=1] [--trust=gap|position]   (trust: census-core.ts; default gap)
//        [--masses=2,2,1]   (any masses: the lattice is then (u, v) of the escape engine's disk,
//                            slop/census-disc.ts; give --spacing as √2/2^L to sit on its level-L
//                            lattice; the window defaults to the start domain's box; --exclude is
//                            then the least shortest-over-longest side of a start's triangle)
//   node slop/refine-census.ts run <name> [--hours=4.5]     (resumes; for a long run:
//        nohup caffeinate -is node slop/refine-census.ts run <name> --hours=4.5 > /dev/null 2>&1 &)
//   node slop/refine-census.ts status <name>
//   node slop/refine-census.ts map <name> [--window=x0,y0,x1,y1] [--pixels=6e6]   (the page; slop/refine-map.ts)
//
// Lattice. Level k has spacing h_k = h0 / 2^k (k = 0 … K). Every start has
// integer coordinates (I, J) on the finest lattice: x = x0 + I·h_K, y = y0 + J·h_K.
// Level-k starts have I, J multiples of s_k = 2^(K−k), so each level contains the
// coarser ones and no start is computed twice.
//
// Cells. A level-k cell is a square of side s_k (lattice units), named by its
// lower-left corner; its corners are starts of level ≤ k. The level-0 cells are
// the squares of the level-0 grid; refining a cell computes its 5 midpoints
// (level k + 1) and makes its 4 quarters level-(k + 1) cells. Level-K cells are
// not refined.
//
// Priority. Two corners' words differ first at some letter n (they agree on the
// first n − 1 letters both trust). A cell's priority is the smallest such n over
// its corner pairs: refine where words split early first, so the coarse
// structure is resolved deepest. Ties: coarser cells first. Corners that agree as
// far as both are trusted, but are trusted to different lengths, differ only in
// trust: priority letters + 1, after every real difference. So does any cell
// with a corner not trusted to all letters (added 2026-11-01: refining along
// collision curves was slow and mostly gray). Corners that agree as
// far as all are trusted (equal partial words included) don't mark the cell, so
// a band where trust ends early is not refined for its own sake. Dilation: at
// levels ≤ dilate-levels, a marked cell's 8 neighbors get its priority too, to
// catch thin features that pass between coarse corners.
//
// Rounds. Each round takes cells in priority order until about `round` new starts,
// computes them on a worker pool, saves them, and starts the next round. Round 0
// is the level-0 grid. The queue is kept in memory and updated as rounds finish;
// on a restart it is rebuilt from what is saved, so the run continues exactly.
//
// Storage, in output/refine/<name>/:
//   config.json
//   rounds/<n>/plan.json        the cells refined and the starts to compute, cut into jobs
//   rounds/<n>/job-<j>.jsonl    one line per start; .jsonl.part while unfinished
//   progress.log
// A line: {"I":…,"J":…,"k":<level>,"w":"3213…","r":<reason index>,"t":<trusted to>[,"v":[letters, agree]][,"e":"<error>"]}.
// About 1% of starts (a fixed hash of I, J) also get the TOL_C validation run.

import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";

import { censusStart, censusState, inRegion, REASONS, type CensusOptions } from "./census-core.ts";
import { discState, engineMasses, inStartDomain, sideRatio } from "./census-disc.ts";
import { dirOf, readAll, readPlan, readRound, roundDir, rounds, type Config, type Job, type Line, type Plan, type Point } from "./refine-store.ts";

const COMPLETE = REASONS.indexOf("complete");

/** Lattice → plane. */
function xy(c: Config, I: number, J: number): [number, number] {
  const hK = c.h0 / 2 ** c.levels;
  return [c.window[0] + I * hK, c.window[1] + J * hK];
}
/**
 * A start we compute. Anosova chart: inside the region, not on y = 0 (collinear), outside the
 * excluded disk. Disc chart: inside the start domain, its triangle's sides not too unequal.
 */
const scratch = new Float64Array(12);
function wanted(c: Config, I: number, J: number): boolean {
  const [x, y] = xy(c, I, J);
  if (c.chart === "disc") {
    const m = engineMasses(c.masses!);
    return inStartDomain(x, y, m) && sideRatio(discState(x, y, m, scratch)) >= c.exclude;
  }
  return inRegion(x, y) && y > 0 && Math.hypot(x - 0.5, y) >= c.exclude;
}
const validated = (I: number, J: number) => (((I * 73856093) ^ (J * 19349663)) >>> 0) % 100 === 0;

// --- worker: compute the starts of jobs, one line each -------------------------------------------------

if (!isMainThread) {
  const { config, name } = workerData as { config: Config; name: string };
  const masses = config.chart === "disc" ? engineMasses(config.masses!) : undefined;
  const base: CensusOptions = { energy: config.energy, first: config.letters, tMax: config.tMax, regularize: config.regularize, validate: false, maxSeconds: config.maxSeconds, trust: config.trust ?? "position", ...(masses ? { masses } : {}) };
  parentPort!.on("message", ({ round, job }: { round: number; job: Job }) => {
    const dir = roundDir(name, round), part = new URL(`job-${job.id}.jsonl.part`, dir);
    const have = new Set<string>();
    if (existsSync(part)) for (const l of readFileSync(part, "utf8").split("\n")) {
      if (l.trim() === "") continue;
      try { const o = JSON.parse(l) as Line; have.add(`${o.I},${o.J}`); } catch { /* a line cut off by a crash: recompute it */ }
    }
    for (const [I, J, k] of job.points) {
      if (have.has(`${I},${J}`)) continue;
      const [x, y] = xy(config, I, J);
      let line: Line;
      try {
        const options = { ...base, validate: validated(I, J) };
        const r = masses ? censusState(discState(x, y, masses), options) : censusStart(x, y, options);
        line = { I, J, k, w: r.word, r: REASONS.indexOf(r.reason), t: r.tTrust };
        if (r.check) line.v = [r.check.letters, r.check.agree ? 1 : 0];
      } catch (err) {
        line = { I, J, k, w: "", r: REASONS.indexOf("failed"), t: 0, e: String(err).slice(0, 200) };
      }
      appendFileSync(part, JSON.stringify(line) + "\n");
      parentPort!.postMessage({ type: "point" });
    }
    renameSync(part, new URL(`job-${job.id}.jsonl`, dir));
    parentPort!.postMessage({ type: "job" });
  });
}

// --- what has been computed ----------------------------------------------------------------------------

// --- the refinement queue -----------------------------------------------------------------------------
//
// Held in memory and updated as rounds finish (rebuilt from the saved files only
// on a restart). A start is stored as a numeric key I·STRIDE + J and one shared
// string per distinct word: the trusted word, with "~" in front if trust ended
// before `letters` letters. A cell is (I·STRIDE + J)·8 + k.

const STRIDE = 2 ** 20;
const startKey = (I: number, J: number) => I * STRIDE + J;
const cellKey = (I: number, J: number, k: number) => (I * STRIDE + J) * 8 + k;
const cellOf = (key: number): Point => { const k = key % 8, IJ = (key - k) / 8; return [Math.floor(IJ / STRIDE), IJ % STRIDE, k]; };

/**
 * The first letter at which two starts' words differ, among the letters both
 * trust; letters + 1 if they differ only in how far they are trusted; Infinity
 * if they agree as far as both are trusted and are trusted equally.
 */
function splitAt(c: Config, a: string, b: string): number {
  const ta = a.startsWith("~"), tb = b.startsWith("~"), wa = ta ? a.slice(1) : a, wb = tb ? b.slice(1) : b;
  const n = Math.min(wa.length, wb.length, c.letters);
  for (let i = 0; i < n; i++) if (wa[i] !== wb[i]) return i + 1;
  const la = ta ? wa.length : c.letters, lb = tb ? wb.length : c.letters;
  return la === lb ? Infinity : c.letters + 1;
}

class Refinement {
  readonly starts = new Map<number, string>();
  readonly refined = new Set<number>();
  private readonly words = new Map<string, string>(); // one copy of each distinct word
  // buckets[p][k]: marked cells of priority p (1 … letters + 1) and level k, as a stack.
  private readonly buckets: number[][][];
  // Cells at the dilated levels that exist (level 0: all; deeper: quarters of refined cells).
  private readonly coarse = new Set<number>();
  queued = 0;
  private readonly c: Config;

  constructor(c: Config) {
    this.c = c;
    this.buckets = Array.from({ length: c.letters + 2 }, () => Array.from({ length: c.levels + 1 }, () => []));
  }

  add(l: Line): void {
    const w = (l.r === COMPLETE ? "" : "~") + l.w;
    let shared = this.words.get(w);
    if (shared === undefined) { shared = w; this.words.set(w, w); }
    this.starts.set(startKey(l.I, l.J), shared);
  }

  /** The priority of a cell from its corners (Infinity: not marked). */
  private priority(I: number, J: number, k: number): number {
    const s = 2 ** (this.c.levels - k), corners: string[] = [];
    for (const [a, b] of [[I, J], [I + s, J], [I, J + s], [I + s, J + s]] as const) {
      const w = this.starts.get(startKey(a, b));
      if (w !== undefined) corners.push(w);
    }
    let p = Infinity;
    for (let i = 0; i < corners.length; i++) for (let j = i + 1; j < corners.length; j++) p = Math.min(p, splitAt(this.c, corners[i]!, corners[j]!));
    // A cell touching a start not trusted to all letters (gray: a collision curve,
    // a near miss, an escape) waits until every fully trusted boundary is done.
    if (p < Infinity && corners.some((w) => w.startsWith("~"))) return this.c.letters + 1;
    return p;
  }

  private push(I: number, J: number, k: number, p: number): void {
    this.buckets[p]![k]!.push(cellKey(I, J, k));
    this.queued++;
  }

  /** A cell whose corners are all computed: queue it if marked, and its neighbors too at the dilated levels. */
  consider(I: number, J: number, k: number): void {
    if (k >= this.c.levels || this.refined.has(cellKey(I, J, k))) return;
    if (k <= this.c.dilateLevels) this.coarse.add(cellKey(I, J, k));
    const p = this.priority(I, J, k);
    if (p === Infinity) return;
    this.push(I, J, k, p);
    if (k <= this.c.dilateLevels) {
      const s = 2 ** (this.c.levels - k);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        if (a === 0 && b === 0) continue;
        const n = cellKey(I + a * s, J + b * s, k);
        if (this.coarse.has(n) && !this.refined.has(n)) this.push(I + a * s, J + b * s, k, p);
      }
    }
  }

  /** The level-0 cells. */
  considerGrid(): void {
    const s0 = 2 ** this.c.levels;
    for (let r = 0; r + 1 < this.c.rows0; r++) for (let q = 0; q + 1 < this.c.cols0; q++) this.coarse.add(cellKey(q * s0, r * s0, 0));
    for (let r = 0; r + 1 < this.c.rows0; r++) for (let q = 0; q + 1 < this.c.cols0; q++) this.consider(q * s0, r * s0, 0);
  }

  /** The 4 quarters of a refined cell (their corners are computed once its round is). */
  considerQuarters(I: number, J: number, k: number): void {
    const h = 2 ** (this.c.levels - k - 1);
    for (const [a, b] of [[0, 0], [h, 0], [0, h], [h, h]] as const) if (k + 1 <= this.c.dilateLevels) this.coarse.add(cellKey(I + a, J + b, k + 1));
    for (const [a, b] of [[0, 0], [h, 0], [0, h], [h, h]] as const) this.consider(I + a, J + b, k + 1);
  }

  /** The next round: cells in priority order (coarser first among equals) until about roundStarts new starts. */
  planRound(): Plan | null {
    const cells: Point[] = [], points = new Map<number, Point>();
    let first = Infinity, last = 0;
    for (let p = 1; p < this.buckets.length && points.size < this.c.roundStarts; p++) {
      for (let k = 0; k < this.c.levels && points.size < this.c.roundStarts; k++) {
        const stack = this.buckets[p]![k]!;
        while (stack.length > 0 && points.size < this.c.roundStarts) {
          const key = stack.pop()!;
          this.queued--;
          if (this.refined.has(key)) continue; // queued twice (dilation)
          const [I, J] = cellOf(key), h = 2 ** (this.c.levels - k - 1);
          for (const [a, b] of [[h, 0], [0, h], [h, h], [2 * h, h], [h, 2 * h]] as const) {
            const id = startKey(I + a, J + b);
            if (!this.starts.has(id) && !points.has(id) && wanted(this.c, I + a, J + b)) points.set(id, [I + a, J + b, k + 1]);
          }
          this.refined.add(key);
          cells.push([I, J, k]);
          first = Math.min(first, p); last = Math.max(last, p);
        }
      }
    }
    if (cells.length === 0) return null;
    return { cells, jobs: toJobs(this.c, [...points.values()]), priorities: [first, last] };
  }
}

function toJobs(c: Config, points: Point[]): Job[] {
  const jobs: Job[] = [];
  for (let i = 0; i < points.length; i += c.jobSize) jobs.push({ id: jobs.length, points: points.slice(i, i + c.jobSize) });
  return jobs;
}

// --- the driver ----------------------------------------------------------------------------------------------

function log(name: string, text: string): void {
  const line = `${new Date().toISOString().slice(0, 19)}  ${text}`;
  console.log(line);
  appendFileSync(new URL("progress.log", dirOf(name)), line + "\n");
}

async function run(name: string, hours: number): Promise<void> {
  const c = { workers: 8, roundStarts: 50000, trust: "position" as const, ...JSON.parse(readFileSync(new URL("config.json", dirOf(name)), "utf8")) } as Config;
  const start = performance.now(), deadline = start + hours * 3600e3;
  const ref = new Refinement(c);
  // Restart: every saved start and refined cell, then the queue from the cells that exist.
  const done = rounds(name);
  for (const n of done) {
    for (const l of readRound(name, n)) ref.add(l);
    for (const [I, J, k] of readPlan(name, n).cells) ref.refined.add(cellKey(I, J, k));
  }
  const lastPlanned = done.at(-1);
  const lastFinished = lastPlanned !== undefined && readPlan(name, lastPlanned).jobs.every((j) => existsSync(new URL(`job-${j.id}.jsonl`, roundDir(name, lastPlanned))));
  if (done.length > 0) {
    ref.considerGrid();
    // Quarters of cells refined in an unfinished round wait until it finishes.
    const waiting = lastPlanned !== undefined && !lastFinished ? readPlanCells(name, lastPlanned) : new Set<number>();
    for (const key of ref.refined) {
      const [I, J, k] = cellOf(key);
      if (!waiting.has(key)) ref.considerQuarters(I, J, k);
    }
  }
  log(name, `run: budget ${hours} h, ${c.workers} workers, trust ${c.trust}; ${ref.starts.size} starts saved in ${done.length} rounds, ${ref.queued} cells queued; heap ${(process.memoryUsage().heapUsed / 2 ** 20).toFixed(0)} MB`);
  for (let n = lastPlanned ?? 0; ; n++) {
    if (performance.now() > deadline) { log(name, "budget spent"); break; }
    const dir = roundDir(name, n), planFile = new URL("plan.json", dir);
    if (!existsSync(planFile)) {
      const s0 = 2 ** c.levels, grid: Point[] = [];
      if (n === 0) for (let r = 0; r < c.rows0; r++) for (let q = 0; q < c.cols0; q++) if (wanted(c, q * s0, r * s0)) grid.push([q * s0, r * s0, 0]);
      const plan = n === 0 ? { cells: [], jobs: toJobs(c, grid) } : ref.planRound();
      if (plan === null) { log(name, "nothing left to refine"); break; }
      mkdirSync(dir, { recursive: true });
      writeFileSync(new URL("plan.json.tmp", dir), JSON.stringify(plan));
      renameSync(new URL("plan.json.tmp", dir), planFile); // the plan appears whole or not at all
      const levels = new Map<number, number>();
      for (const [, , k] of plan.cells) levels.set(k, (levels.get(k) ?? 0) + 1);
      const nStarts = plan.jobs.reduce((m, j) => m + j.points.length, 0);
      log(name, `round ${n}: ${nStarts} starts${n > 0 ? ` from ${plan.cells.length} cells (levels ${[...levels].sort((u, v) => u[0] - v[0]).map(([k, m]) => `${k}: ${m}`).join(", ")}; priorities ${plan.priorities?.join("–")})` : " (level-0 grid)"}`);
    }
    const plan = readPlan(name, n);
    const todo = plan.jobs.filter((j) => !existsSync(new URL(`job-${j.id}.jsonl`, dir)));
    if (todo.length > 0 && !(await runJobs(name, c, n, todo, plan.jobs.length, deadline))) {
      log(name, `round ${n}: stopped with jobs left (budget); run again to resume`);
      break;
    }
    const lines = readRound(name, n);
    for (const l of lines) ref.add(l);
    if (n === 0) ref.considerGrid();
    else for (const [I, J, k] of plan.cells) ref.considerQuarters(I, J, k);
    const counts = REASONS.map((r, i) => `${r} ${lines.filter((l) => l.r === i).length}`).filter((x) => !x.endsWith(" 0")).join(", ");
    log(name, `round ${n}: done, ${lines.length} starts (${counts}); ${ref.starts.size} in all, ${ref.queued} cells queued, heap ${(process.memoryUsage().heapUsed / 2 ** 20).toFixed(0)} MB, ${((deadline - performance.now()) / 60e3).toFixed(0)} min of budget left`);
  }
  log(name, `run ended after ${((performance.now() - start) / 60e3).toFixed(1)} min`);
}

/** The cells a round refines, as keys. */
function readPlanCells(name: string, n: number): Set<number> {
  return new Set(readPlan(name, n).cells.map(([I, J, k]) => cellKey(I, J, k)));
}

/** Run the jobs of one round on a worker pool; false if the budget stopped it first. */
function runJobs(name: string, c: Config, round: number, todo: Job[], total: number, deadline: number): Promise<boolean> {
  return new Promise((resolve) => {
    const queue = [...todo], attempts = new Map<number, number>();
    let busy = 0, points = 0, jobsDone = total - todo.length, stopped = false;
    const t0 = performance.now(), toCompute = todo.reduce((n, j) => n + j.points.length, 0);
    const timer = setInterval(() => {
      const rate = points / ((performance.now() - t0) / 1000);
      log(name, `round ${round}: jobs ${jobsDone}/${total}, starts ${points}/${toCompute}, ${rate.toFixed(0)}/s, budget left ${((deadline - performance.now()) / 60e3).toFixed(0)} min`);
    }, 30e3);
    const finish = () => { clearInterval(timer); resolve(!stopped); };
    const spawn = () => {
      const w = new Worker(new URL(import.meta.url), { workerData: { config: c, name } });
      let current: Job | null = null;
      const next = () => {
        if (performance.now() > deadline) stopped = true;
        current = stopped ? null : queue.shift() ?? null;
        if (current === null) { void w.terminate(); if (--busy === 0) finish(); return; }
        w.postMessage({ round, job: current });
      };
      w.on("message", (m: { type: string }) => {
        if (m.type === "point") points++;
        else { jobsDone++; next(); }
      });
      w.on("error", (err) => {
        // A crashed job is retried once (its saved lines are kept), then given up.
        log(name, `round ${round}: worker error on job ${current?.id}: ${String(err).slice(0, 200)}`);
        if (current !== null) {
          const n = (attempts.get(current.id) ?? 0) + 1;
          attempts.set(current.id, n);
          if (n < 2) queue.push(current); else log(name, `round ${round}: job ${current.id} given up`);
        }
        busy--; spawn();
      });
      busy++;
      next();
    };
    for (let i = 0; i < Math.min(c.workers, queue.length); i++) spawn();
    if (busy === 0) finish();
  });
}

function status(name: string): void {
  const c = JSON.parse(readFileSync(new URL("config.json", dirOf(name)), "utf8")) as Config;
  console.log(`${name}: window ${c.window.join(", ")}, h0 ${c.h0}, levels 0–${c.levels} (finest spacing ${(c.h0 / 2 ** c.levels).toPrecision(3)}), ${c.letters} letters`);
  const all = readAll(name);
  for (let k = 0; k <= c.levels; k++) {
    const lines = all.filter((l) => l.k === k);
    if (lines.length === 0) continue;
    const complete = lines.filter((l) => l.r === COMPLETE).length, v = lines.filter((l) => l.v !== undefined), bad = v.filter((l) => l.v![1] === 0).length;
    console.log(`  level ${k} (spacing ${(c.h0 / 2 ** k).toPrecision(3)}): ${lines.length} starts, complete ${(100 * complete / lines.length).toFixed(1)}%, validation ${bad} contradicted of ${v.length}`);
  }
  for (const n of rounds(name)) {
    const p = readPlan(name, n), dir = roundDir(name, n), done = p.jobs.filter((j) => existsSync(new URL(`job-${j.id}.jsonl`, dir))).length;
    if (done < p.jobs.length) console.log(`  round ${n}: jobs ${done}/${p.jobs.length} (unfinished)`);
  }
  console.log(`  ${rounds(name).length} rounds, ${all.length} starts`);
}

function init(name: string, args: string[]): void {
  const opt = (k: string) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  const masses = opt("masses")?.split(",").map(Number) as [number, number, number] | undefined;
  if (masses && !(masses.length === 3 && masses.every((m) => m > 0))) throw new Error("--masses needs three positive numbers");
  const R = Math.SQRT2, box: [number, number, number, number] = masses ? (masses[0] === masses[1] ? [-R, -R, R, 0] : [-R, -R, R, R]) : [0, 0, 0.5, Math.sqrt(3) / 2];
  const window = (opt("window")?.split(",").map(Number) ?? box) as [number, number, number, number];
  const h0 = Number(opt("spacing")), levels = Number(opt("levels"));
  if (!(h0 > 0) || !(Number.isInteger(levels) && levels >= 0)) throw new Error("init needs --spacing=h0 and --levels=K");
  if (levels > 7) throw new Error("at most 7 levels: cellKey keeps the level in 3 bits");
  if (existsSync(new URL("config.json", dirOf(name)))) throw new Error(`output/refine/${name} exists already`);
  const config: Config = {
    window, h0, levels, letters: Number(opt("letters") ?? 25), exclude: Number(opt("exclude") ?? 0.05),
    workers: Number(opt("workers") ?? 8), jobSize: Number(opt("job") ?? 1000), roundStarts: Number(opt("round") ?? 50000),
    maxSeconds: Number(opt("max-seconds") ?? 60), dilateLevels: Number(opt("dilate-levels") ?? 1),
    energy: -1, tMax: 200, regularize: true, trust: opt("trust") === "position" ? "position" : "gap",
    cols0: Math.floor((window[2] - window[0]) / h0 + 1e-9) + 1, rows0: Math.floor((window[3] - window[1]) / h0 + 1e-9) + 1,
    created: new Date().toISOString(),
    ...(masses ? { chart: "disc" as const, masses } : {}),
  };
  mkdirSync(dirOf(name), { recursive: true });
  writeFileSync(new URL("config.json", dirOf(name)), JSON.stringify(config, null, 2));
  console.log(`output/refine/${name}: level-0 grid ${config.cols0} × ${config.rows0}, finest spacing ${(h0 / 2 ** levels).toPrecision(3)}`);
}

if (isMainThread) {
  const [cmd, name, ...rest] = process.argv.slice(2);
  if (name === undefined) throw new Error("usage: refine-census.ts init|run|status|map <name> …");
  if (cmd === "init") init(name, rest);
  else if (cmd === "run") await run(name, Number(rest.find((a) => a.startsWith("--hours="))?.slice(8) ?? 4.5));
  else if (cmd === "status") status(name);
  else if (cmd === "map") (await import("./refine-map.ts")).writeMap(name, rest);
  else throw new Error(`unknown command ${cmd}`);
}
