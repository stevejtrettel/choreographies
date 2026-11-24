// Survey of Simó's 2D subsection 𝒞₂ around the figure eight (NOTES.md §3): many starts
// v3 = (ẋ3, ẏ3), up to 30 000 passages each, a frequency summary per orbit. Resumable.
// Same shape as ../section/survey.ts (the 3:4:2 island survey).
//
//   node slop/prototypes/eight-section/survey.ts run <name> [--workers=2] [--hours=10] [--passages=30000] [--test]
//   node slop/prototypes/eight-section/survey.ts status <name>
//   node slop/prototypes/eight-section/survey.ts pack <name> [--keep=400]   # the viewer's files
//
// Starts, in this order:
//   simo:  E, H3 and Simó's fig. 4 data points 1–5
//   grid:  his fig. 2 window ẋ3 ∈ [0.35, 1.45], ẏ3 ∈ [0.95, 1.45], step 0.005
//   fine:  the same window at step 0.0025, skipping grid points
//   wide:  his whole scan range (0, 3]² at step 0.01, outside the window
//
// Output, output/eight-section/survey/<name>/: config.json, results.jsonl, orbits/<id>.bin
// (Float32 [ẋ2, ẏ2, ẋ3, ẏ3] at the start and every 6th passage; starts with ≥ 50 such points).

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { setPriority } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { PASSAGES_PER_MAP, SIMO, SIMO_DATA, sectionRun } from "./core.ts";
import { analyze, type Analysis } from "./frequency.ts";

const opt = (name: string) => process.argv.find((s) => s.startsWith(`--${name}=`))?.slice(name.length + 3);
const MIN_SAVED = 50;

interface Start { id: number; phase: string; x: number; y: number }
interface Config { name: string; passages: number; created: string; starts: Start[] }
interface Summary extends Analysis {
  id: number; phase: string; x: number; y: number;
  passages: number; iterates: number; stopped: string; closest: number; seconds: number;
}

// --- worker -------------------------------------------------------------------------------------

if (!isMainThread) {
  const { dir, passages } = workerData as { dir: string; passages: number };
  parentPort!.on("message", (start: Start | null) => {
    if (start === null) process.exit(0);
    const r = sectionRun(start.x, start.y, passages);
    const n = r.points.length;
    if (n - 1 >= MIN_SAVED) {
      const f = new Float32Array(4 * n);
      r.points.forEach((p, k) => f.set(p, 4 * k));
      writeFileSync(`${dir}/orbits/${start.id}.bin`, f);
    }
    const s: Summary = {
      id: start.id, phase: start.phase, x: start.x, y: start.y, passages: r.passages, iterates: n - 1, stopped: r.stopped,
      closest: Number(r.closest.toPrecision(4)), seconds: Math.round(r.seconds * 100) / 100, ...analyze(r.points),
    };
    parentPort!.postMessage(s);
  });
  parentPort!.postMessage(null); // ready
}

// --- main ---------------------------------------------------------------------------------------

function makeStarts(test: boolean): Start[] {
  const out: Start[] = [];
  const add = (phase: string, x: number, y: number) => out.push({ id: out.length, phase, x: Number(x.toFixed(9)), y: Number(y.toFixed(9)) });
  const range = (a: number, b: number, h: number) => { const n = Math.round((b - a) / h); return Array.from({ length: n + 1 }, (_, i) => a + i * h); };
  const thin = <T,>(v: T[]) => (test ? v.filter((_, i) => i % Math.ceil(v.length / 5) === 0) : v);
  const key = (x: number, y: number) => `${x.toFixed(6)},${y.toFixed(6)}`;
  const inWindow = (x: number, y: number) => x >= 0.35 - 1e-9 && x <= 1.45 + 1e-9 && y >= 0.95 - 1e-9 && y <= 1.45 + 1e-9;
  add("simo", SIMO.E.x, SIMO.E.y);
  add("simo", SIMO.H3.x, SIMO.H3.y);
  for (const d of SIMO_DATA) add("simo", d.x, d.y);
  const grid = new Set<string>();
  for (const y of thin(range(0.95, 1.45, 0.005))) for (const x of thin(range(0.35, 1.45, 0.005))) { add("grid", x, y); grid.add(key(x, y)); }
  for (const y of thin(range(0.95, 1.45, 0.0025))) for (const x of thin(range(0.35, 1.45, 0.0025))) if (!grid.has(key(x, y))) add("fine", x, y);
  for (const y of thin(range(0.01, 3, 0.01))) for (const x of thin(range(0.01, 3, 0.01))) if (!inWindow(x, y)) add("wide", x, y);
  return out;
}

const dirOf = (name: string) => new URL(`../../../output/eight-section/survey/${name}/`, import.meta.url).pathname.replace(/\/$/, "");
function readResults(dir: string): Summary[] {
  const f = `${dir}/results.jsonl`;
  return existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
}

async function run(name: string): Promise<void> {
  const dir = dirOf(name);
  mkdirSync(`${dir}/orbits`, { recursive: true });
  let config: Config;
  if (existsSync(`${dir}/config.json`)) config = JSON.parse(readFileSync(`${dir}/config.json`, "utf8"));
  else {
    const test = process.argv.includes("--test");
    config = { name, passages: Number(opt("passages") ?? (test ? 3000 : 30000)), created: new Date().toISOString(), starts: makeStarts(test) };
    writeFileSync(`${dir}/config.json`, JSON.stringify(config));
  }
  const done = new Set(readResults(dir).map((s) => s.id));
  const todo = config.starts.filter((s) => !done.has(s.id));
  const workers = Number(opt("workers") ?? 2), hours = Number(opt("hours") ?? 10);
  const deadline = Date.now() + hours * 3600e3;
  console.log(`${name}: ${config.starts.length} starts, ${done.size} done, ${todo.length} to go; ${config.passages} passages each; ${workers} workers (nice 10), stop dispatching after ${hours} h`);
  try { setPriority(10); } catch { /* run at normal priority */ }

  let next = 0, finished = 0, survivors = 0;
  const t0 = Date.now(), byPhase = new Map<string, number>();
  await Promise.all(Array.from({ length: workers }, () => new Promise<void>((resolve) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { dir, passages: config.passages } });
    w.on("message", (s: Summary | null) => {
      if (s) {
        appendFileSync(`${dir}/results.jsonl`, JSON.stringify(s) + "\n");
        finished++;
        if (s.stopped === "returns") survivors++;
        byPhase.set(s.phase, (byPhase.get(s.phase) ?? 0) + 1);
        if (finished % 1000 === 0 || finished === todo.length) {
          const el = (Date.now() - t0) / 1000, rate = finished / el;
          console.log(`${new Date().toISOString().slice(11, 19)}  ${finished}/${todo.length} (${survivors} survived)  ${(el / 60).toFixed(1)} min, ~${((todo.length - finished) / rate / 3600).toFixed(1)} h left  [${[...byPhase].map(([p, c]) => `${p} ${c}`).join(", ")}]`);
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
  const dir = dirOf(name), config: Config = JSON.parse(readFileSync(`${dir}/config.json`, "utf8")), res = readResults(dir);
  console.log(`${name}: ${res.length}/${config.starts.length} done, ${config.passages} passages each`);
  for (const p of [...new Set(config.starts.map((s) => s.phase))]) {
    const all = config.starts.filter((s) => s.phase === p).length, r = res.filter((s) => s.phase === p);
    const by = new Map<string, number>(); for (const s of r) by.set(s.stopped, (by.get(s.stopped) ?? 0) + 1);
    console.log(`  ${p.padEnd(6)} ${r.length}/${all} done  [${[...by].map(([k, c]) => `${k} ${c}`).join(", ")}]  ${(r.reduce((a, s) => a + s.seconds, 0) / 3600).toFixed(2)} CPU h`);
  }
}

/**
 * The viewer's files: index.json (all summaries) and overview.bin (the first `keep` map points of
 * each survivor; orbits that stop early are fetched from orbits/<id>.bin when selected).
 */
function pack(name: string): void {
  const dir = dirOf(name), config: Config = JSON.parse(readFileSync(`${dir}/config.json`, "utf8"));
  const keep = Number(opt("keep") ?? 400);
  const res = readResults(dir).sort((a, b) => a.id - b.id);
  const chunks: Float32Array[] = [], orbits: { id: number; offset: number; count: number }[] = [];
  let offset = 0;
  for (const s of res) {
    if (s.stopped !== "returns") continue;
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
  writeFileSync(`${dir}/index.json`, JSON.stringify({ name, passages: config.passages, perMap: PASSAGES_PER_MAP, simo: SIMO, simoData: SIMO_DATA, keep, results: res, overview: orbits }));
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
