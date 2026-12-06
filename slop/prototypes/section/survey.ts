// Overnight survey of the İ = 0 section (NOTES.md §7): many rest starts, all their crossings,
// and per orbit two frequencies and a chaos indicator. Resumable.
//
//   node slop/prototypes/section/survey.ts run <name> [--workers=3] [--hours=10] [--crossings=10000]
//                                                    [--spacing=0.0005] [--test]
//                                                    [--box=x0,x1,y0,y1] [--no-orbits]
//   node slop/prototypes/section/survey.ts status <name>
//   node slop/prototypes/section/survey.ts pack <name> [--keep=600]   # the viewer's files
//
// Starts (all at rest, so every orbit is a brake orbit), in this order:
//   line:  y = 0, x ∈ [0.045, 0.105] at spacing/4 (the collinear tori)
//   ivan:  near H1 and H2, offsets ±{1e-6, 1e-5, 3e-5, 1e-4, 3e-4} along x and along y
//   grid:  the island window x ∈ [0.045, 0.105], y ∈ [0.0005, 0.045] at spacing
//   fine:  x ∈ [0.062, 0.092], y ∈ [0.00025, 0.035] at spacing/2, skipping grid points
// `--box=x0,x1,y0,y1`: instead of the four phases, one phase `dense`: every lattice point
//   (i h, j h), h = spacing, with x0 ≤ i h ≤ x1 and y0 ≤ j h ≤ y1 (row by row, y outer). The
//   corners must be lattice points, and coordinates come from the whole numbers i, j, so a later
//   pass at h/2 contains these starts exactly.
// `--no-orbits`: do not write orbits/<id>.bin (then `pack` is not available).
// `--test`: a tiny version (a few starts per phase, 500 crossings), for checking the pipeline.
//
// Output, output/section/survey/<name>/:
//   config.json    the settings and the list of starts (fixed at the first run)
//   results.jsonl  one line per finished start (see Summary)
//   orbits/<id>.bin  Float32 [x′, y′, ẋ′, ẏ′] per crossing (only starts with ≥ 50 crossings)
// `pack` writes overview.bin (the first `keep` crossings of each kept orbit) and index.json.
//
// Workers run at low priority (nice 10) to leave room for other work.

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { setPriority } from "node:os";
import { fileURLToPath } from "node:url";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { IVAN, sectionRun, X0 } from "./core.ts";
import { analyze } from "./frequency.ts";

const opt = (name: string) => process.argv.find((s) => s.startsWith(`--${name}=`))?.slice(name.length + 3);
const MIN_SAVED = 50;

const surveyDir = (name: string) => fileURLToPath(new URL(`../../../output/section/survey/${name}`, import.meta.url)).replaceAll("\\", "/");

interface Start { id: number; phase: string; x: number; y: number }
interface Config { name: string; crossings: number; spacing: number; created: string; box?: number[]; starts: Start[] }

/** One finished start. ν: frequencies in turns per crossing, |peak| of the two signals; Δ: half vs half. */
interface Summary {
  id: number; phase: string; x: number; y: number;
  crossings: number; stopped: string; seconds: number;
  nuIn: number | null; nuTr: number | null; // in-line: (x′ − x0) + i ẋ′; transverse: y′ + i ẏ′ (scaled)
  ampIn: number | null; ampTr: number | null; // max |x′ − x0|, max |y′|
  diffusion: number | null; // log10 max(|Δν_in|, |Δν_tr|) between the two halves
  minSpeed: number | null; minSpeedAt: number | null; // smallest |ż| after the start, and at which crossing
  // On escape (SectionRun): the body outside the closest pair (0, 1, 2 = masses 3, 4, 2), closest/largest
  // separation, the energy margin Λ of that body (null: pair not bound), and whether the energy test holds.
  escaper?: number | null; pairRatio?: number | null; lambda?: number | null; certain?: boolean | null;
}

// --- worker -------------------------------------------------------------------------------------

if (!isMainThread) {
  const { dir, crossings, orbits } = workerData as { dir: string; crossings: number; orbits: boolean };
  parentPort!.on("message", (start: Start | null) => {
    if (start === null) process.exit(0);
    const r = sectionRun(start.x, start.y, crossings);
    const n = r.points.length;
    if (orbits && n - 1 >= MIN_SAVED) {
      const f = new Float32Array(4 * n);
      r.points.forEach((p, k) => f.set(p, 4 * k));
      writeFileSync(`${dir}/orbits/${start.id}.bin`, f);
    }
    const s: Summary = { id: start.id, phase: start.phase, x: start.x, y: start.y, crossings: n - 1, stopped: r.stopped, seconds: Math.round(r.seconds * 10) / 10, ...analyze(r.points), escaper: r.escaper ?? null, pairRatio: r.pairRatio === undefined ? null : Number(r.pairRatio.toPrecision(4)), lambda: r.lambda == null ? null : Number(r.lambda.toPrecision(4)), certain: r.certain ?? null };
    parentPort!.postMessage(s);
  });
  parentPort!.postMessage(null); // ready
}

// --- main ---------------------------------------------------------------------------------------

function makeStarts(spacing: number, test: boolean): Start[] {
  const out: Start[] = [];
  const add = (phase: string, x: number, y: number) => out.push({ id: out.length, phase, x: Number(x.toFixed(9)), y: Number(y.toFixed(9)) });
  const range = (a: number, b: number, h: number) => { const n = Math.floor((b - a) / h + 1e-9); return Array.from({ length: n + 1 }, (_, i) => a + i * h); };
  const thin = <T,>(v: T[]) => (test ? v.filter((_, i) => i % Math.ceil(v.length / 4) === 0) : v);
  for (const x of thin(range(0.045, 0.105, spacing / 4))) add("line", x, 0);
  for (const [name, H] of Object.entries(IVAN)) {
    add(`ivan-${name}`, H.x, H.y);
    for (const d of thin([1e-6, 1e-5, 3e-5, 1e-4, 3e-4])) for (const s of [1, -1]) { add(`ivan-${name}`, H.x + s * d, H.y); add(`ivan-${name}`, H.x, H.y + s * d); }
  }
  const grid = new Set<string>();
  const key = (x: number, y: number) => `${x.toFixed(6)},${y.toFixed(6)}`;
  for (const y of thin(range(spacing, 0.045, spacing))) for (const x of thin(range(0.045, 0.105, spacing))) { add("grid", x, y); grid.add(key(x, y)); }
  const h = spacing / 2;
  for (const y of thin(range(h, 0.035, h))) for (const x of thin(range(0.062, 0.092, h))) if (!grid.has(key(x, y))) add("fine", x, y);
  return out;
}

/** The `dense` phase: the lattice points (i h, j h) of the box [x0, x1] × [y0, y1], row by row. */
function makeBox([x0, x1, y0, y1]: number[], h: number): Start[] {
  const index = (v: number) => { const i = Math.round(v / h); if (Math.abs(i * h - v) > 1e-12) throw new Error(`--box: ${v} is not a multiple of the spacing ${h}`); return i; };
  const [i0, i1, j0, j1] = [x0!, x1!, y0!, y1!].map(index) as [number, number, number, number];
  const out: Start[] = [];
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) out.push({ id: out.length, phase: "dense", x: Number((i * h).toFixed(9)), y: Number((j * h).toFixed(9)) });
  return out;
}

function readResults(dir: string): Summary[] {
  const f = `${dir}/results.jsonl`;
  return existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
}

async function run(name: string): Promise<void> {
  const dir = surveyDir(name);
  const orbits = !process.argv.includes("--no-orbits");
  mkdirSync(orbits ? `${dir}/orbits` : dir, { recursive: true });
  let config: Config;
  if (existsSync(`${dir}/config.json`)) {
    config = JSON.parse(readFileSync(`${dir}/config.json`, "utf8"));
  } else {
    const test = process.argv.includes("--test");
    const spacing = Number(opt("spacing") ?? 0.0005), crossings = Number(opt("crossings") ?? (test ? 500 : 10000));
    const box = opt("box")?.split(",").map(Number);
    config = box ? { name, crossings, spacing, created: new Date().toISOString(), box, starts: makeBox(box, spacing) }
      : { name, crossings, spacing, created: new Date().toISOString(), starts: makeStarts(spacing, test) };
    writeFileSync(`${dir}/config.json`, JSON.stringify(config));
  }
  const done = new Set(readResults(dir).map((s) => s.id));
  const todo = config.starts.filter((s) => !done.has(s.id));
  const workers = Number(opt("workers") ?? 3), hours = Number(opt("hours") ?? 10);
  const deadline = Date.now() + hours * 3600e3;
  console.log(`${name}: ${config.starts.length} starts, ${done.size} done, ${todo.length} to go; ${config.crossings} crossings each; ${workers} workers (nice 10), stop dispatching after ${hours} h`);
  try { setPriority(10); } catch { /* not allowed: run at normal priority */ }

  let next = 0, finished = 0, survivors = 0;
  const t0 = Date.now();
  const byPhase = new Map<string, number>();
  await Promise.all(Array.from({ length: workers }, () => new Promise<void>((resolve) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { dir, crossings: config.crossings, orbits } });
    w.on("message", (s: Summary | null) => {
      if (s) {
        appendFileSync(`${dir}/results.jsonl`, JSON.stringify(s) + "\n");
        finished++;
        if (s.stopped === "returns") survivors++;
        byPhase.set(s.phase, (byPhase.get(s.phase) ?? 0) + 1);
        if (finished % 100 === 0 || finished === todo.length) {
          const el = (Date.now() - t0) / 1000, rate = finished / el;
          console.log(`${new Date().toISOString().slice(11, 19)}  ${finished}/${todo.length} (${survivors} survived all crossings)  ${(el / 60).toFixed(1)} min, ~${((todo.length - finished) / rate / 3600).toFixed(1)} h left  [${[...byPhase].map(([p, c]) => `${p} ${c}`).join(", ")}]`);
        }
      }
      if (next < todo.length && Date.now() < deadline) w.postMessage(todo[next++]!);
      else { w.postMessage(null); resolve(); }
    });
    w.on("error", (e) => { console.error("worker error:", e); resolve(); });
  })));
  console.log(`stopped: ${finished} finished this run; rerun to continue (${todo.length - finished} left)`);
}

function status(name: string): void {
  const dir = surveyDir(name);
  const config: Config = JSON.parse(readFileSync(`${dir}/config.json`, "utf8"));
  const res = readResults(dir);
  const phases = [...new Set(config.starts.map((s) => s.phase))];
  console.log(`${name}: ${res.length}/${config.starts.length} done, ${config.crossings} crossings each`);
  for (const p of phases) {
    const all = config.starts.filter((s) => s.phase === p).length, r = res.filter((s) => s.phase === p);
    console.log(`  ${p.padEnd(9)} ${r.length}/${all} done, ${r.filter((s) => s.stopped === "returns").length} survived, ${(r.reduce((a, s) => a + s.seconds, 0) / 3600).toFixed(2)} CPU h`);
  }
}

/** The viewer's files: index.json (all summaries) and overview.bin (first `keep` crossings of each saved orbit). */
function pack(name: string): void {
  const dir = surveyDir(name);
  const config: Config = JSON.parse(readFileSync(`${dir}/config.json`, "utf8"));
  const keep = Number(opt("keep") ?? 600);
  const res = readResults(dir).sort((a, b) => a.id - b.id);
  const chunks: Float32Array[] = [];
  const orbits: { id: number; offset: number; count: number }[] = [];
  let offset = 0;
  for (const s of res) {
    if (s.crossings < MIN_SAVED) continue;
    const f = new Float32Array(readFileSync(`${dir}/orbits/${s.id}.bin`).buffer.slice(0));
    const count = Math.min(keep, f.length / 4);
    chunks.push(f.subarray(0, 4 * count));
    orbits.push({ id: s.id, offset, count });
    offset += count;
  }
  const all = new Float32Array(4 * offset);
  let o = 0;
  for (const c of chunks) { all.set(c, o); o += c.length; }
  writeFileSync(`${dir}/overview.bin`, all);
  writeFileSync(`${dir}/index.json`, JSON.stringify({ name, crossings: config.crossings, spacing: config.spacing, x0: X0, ivan: IVAN, keep, results: res, overview: orbits }));
  console.log(`packed ${orbits.length} orbits, ${offset} points (${(all.byteLength / 1e6).toFixed(1)} MB) of ${res.length} results`);
}

if (isMainThread) {
  const [cmd, name] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  if (!name) { console.log("usage: survey.ts run|status|pack <name> [options]"); process.exit(1); }
  if (cmd === "run") await run(name);
  else if (cmd === "status") status(name);
  else if (cmd === "pack") pack(name);
  else { console.log(`unknown command ${cmd}`); process.exit(1); }
}
