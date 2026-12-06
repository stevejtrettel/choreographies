// Overnight survey of the İ = 0 section (NOTES.md §7): many rest starts, all their crossings,
// and per orbit two frequencies and a chaos indicator. Resumable.
//
//   node slop/prototypes/section/survey.ts run <name> [--workers=3] [--hours=10] [--crossings=10000]
//                                                    [--spacing=0.0005] [--test]
//   node slop/prototypes/section/survey.ts run <name> --pass=1 [--box=0.062,0.090,0,0.042] [--h=1.25e-4]
//                                                    [--crossings=2000] [--workers=…] [--hours=…]
//   node slop/prototypes/section/survey.ts run <name> … --shard=k/n   # only the starts with id ≡ k (mod n); k may be 3-7 or 0,2
//   node slop/prototypes/section/survey.ts run <name> … --reverse     # last start first (to help another machine)
//   node slop/prototypes/section/survey.ts run <name> … --report=http://<mac>:8765   # live progress page (progress.ts)
//                                                    [--host=<label>]   # the machine's name in results and reports
//   node slop/prototypes/section/survey.ts run <name> … --masses=8,8,9 --x0=0.07095,0.12379 --every=2
//       other masses [A, B, C] (C the middle body), the rest points of their centre orbit, and how many
//       crossings it takes to come back to the same one (8:8:9's swings to the mirror rest point −0.12379
//       and back: every 2nd crossing). The frequencies and drifts are then of every `every`-th crossing,
//       measured from the rest point nearest the start; `crossings` still counts them all. Stored in config.json.
//   node slop/prototypes/section/survey.ts merge <name> <folder>…    # add other machines' results to <name>
//   node slop/prototypes/section/survey.ts check [--workers=…]   # reproduce known starts; PASS/FAIL
//   node slop/prototypes/section/survey.ts status <name>
//   node slop/prototypes/section/survey.ts pack <name> [--keep=600]   # the viewer's files
//
// Starts (all at rest, so every orbit is a brake orbit), in this order:
//   line:  y = 0, x ∈ [0.045, 0.105] at spacing/4 (the collinear tori)
//   ivan:  near H1 and H2, offsets ±{1e-6, 1e-5, 3e-5, 1e-4, 3e-4} along x and along y
//   grid:  the island window x ∈ [0.045, 0.105], y ∈ [0.0005, 0.045] at spacing
//   fine:  x ∈ [0.062, 0.092], y ∈ [0.00025, 0.035] at spacing/2, skipping grid points
// `--test`: a tiny version (a few starts per phase, 500 crossings), for checking the pipeline.
//
// With `--pass=p`, the starts are instead a render pass (docs/plans/handoff-island-render.md): the
// lattice x = x0 + i·h_p, y = y0 + j·h_p (i ≥ 0, j ≥ 1) of the box, h_p = h / 2^(p−1), without the
// points of earlier passes (i, j both even, for p > 1). Default 2000 crossings. Only pass 1 saves
// orbits, those with i and j both multiples of 8. The start list is not stored: config.json holds the
// pass and the box, and the list is rebuilt from them.
//
// Output, output/section/survey/<name>/:
//   config.json    the settings and the list of starts (fixed at the first run)
//   results.jsonl  one line per finished start (see Summary)
//   orbits/<id>.bin  Float32 [x′, y′, ẋ′, ẏ′] per crossing (only starts with ≥ 50 crossings; render: see above)
// `pack` writes overview.bin (the first `keep` crossings of each kept orbit) and index.json.
//
// Workers run at low priority (nice 10) to leave room for other work.
//
// Several machines can share one survey: each runs the same command line with its own
// `--shard=k/n` (k = 0 … n−1; every n-th start by id, so slow and fast rows are shared evenly; a
// faster machine takes several, e.g. 3-7/8 beside a slower one's 0-2/8) in a
// folder of its own name, and `merge` then combines them. The shard is not stored: a folder may hold
// any starts of the survey, and `run` skips those already done whatever shard did them. `merge <name>
// <folder>…` checks that the folders' settings match, adds to <name> every start it lacks (the first
// result of an id wins), copies their orbit files, and says how many of the survey are still missing.
// Each result records the machine (`host`): chaotic starts differ in the last bits between machines.
// A machine that finishes early helps a slower one by running that one's shard with `--reverse`, in
// its own folder: the two work towards each other from opposite ends, and stop it (Ctrl-C) once
// they meet. The few starts both did are fine: `merge` keeps one.

import { appendFileSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { availableParallelism, hostname, setPriority } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { IVAN, sectionRun, X0 } from "./core.ts";
import { analyze } from "./frequency.ts";
import { makeRenderStarts, type Render, type Start } from "./render.ts";

const opt = (name: string) => process.argv.find((s) => s.startsWith(`--${name}=`))?.slice(name.length + 3);
const MIN_SAVED = 50;

interface Config { name: string; crossings: number; spacing: number; created: string; starts: Start[]; render?: Render; masses?: number[]; x0?: number[]; every?: number }

/** One finished start. ν: frequencies in turns per crossing, |peak| of the two signals; Δ: half vs half. */
interface Summary {
  id: number; phase: string; x: number; y: number;
  crossings: number; stopped: string; seconds: number;
  nuIn: number | null; nuTr: number | null; // in-line: (x′ − x0) + i ẋ′; transverse: y′ + i ẏ′ (scaled)
  ampIn: number | null; ampTr: number | null; // max |x′ − x0|, max |y′|
  diffusion: number | null; // log10 max(|Δν_in|, |Δν_tr|) between the two halves
  minSpeed: number | null; minSpeedAt: number | null; // smallest |ż| after the start, and at which crossing
  i: number | null; j: number | null; // render passes: lattice indices at the pass's spacing
  escaper: number | null; // escapes: the body far away (0 = mass 3 at (−½, 0), 1 = mass 4 at (½, 0), 2 = mass 2, started at (x, y))
  diffusion1000: number | null; // the drift over the first 1000 crossings only (null if fewer)
  host?: string; // the machine that ran it (absent in results from before 2026-12-06)
}

/** One start's summary (the worker's job, and check's). */
function summarize(start: Start, r: ReturnType<typeof sectionRun>, centres = [X0], every = 1): Summary {
  const pts = every > 1 ? r.points.filter((_, k) => k % every === 0) : r.points;
  const x0 = centres.reduce((a, b) => (Math.abs(b - start.x) < Math.abs(a - start.x) ? b : a));
  return {
    id: start.id, phase: start.phase, x: start.x, y: start.y, crossings: r.points.length - 1, stopped: r.stopped, seconds: Math.round(r.seconds * 10) / 10,
    ...analyze(pts, x0), i: start.i ?? null, j: start.j ?? null, escaper: r.escaper ?? null,
    diffusion1000: pts.length > 1000 ? analyze(pts.slice(0, 1001), x0).diffusion : null,
  };
}

// --- worker -------------------------------------------------------------------------------------

if (!isMainThread) {
  const { dir, crossings, masses, x0, every } = workerData as { dir: string; crossings: number; masses?: number[]; x0?: number[]; every?: number };
  parentPort!.on("message", (start: Start | null) => {
    if (start === null) process.exit(0);
    const r = sectionRun(start.x, start.y, crossings, masses ? { masses } : {});
    const n = r.points.length;
    if (start.save ?? n - 1 >= MIN_SAVED) {
      const f = new Float32Array(4 * n);
      r.points.forEach((p, k) => f.set(p, 4 * k));
      writeFileSync(`${dir}/orbits/${start.id}.bin`, f);
    }
    parentPort!.postMessage(summarize(start, r, x0, every));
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

/** --masses=a,b,c with --x0=… and --every=… : a survey at other masses than 3:4:2. */
function massOptions(): { masses?: number[]; x0?: number[]; every?: number } {
  if (!opt("masses")) return {};
  const masses = opt("masses")!.split(",").map(Number), x0 = (opt("x0") ?? "").split(",").map(Number), every = Number(opt("every") ?? 1);
  if (masses.length !== 3 || masses.some((m) => !(m > 0)) || x0.some((v) => !Number.isFinite(v)) || !(Number.isInteger(every) && every >= 1)) {
    console.log("--masses=a,b,c needs three positive masses, --x0=<the centre orbit's rest points> and --every=<crossings to come back>"); process.exit(1);
  }
  return { masses, x0, every };
}

function readConfig(dir: string): Config {
  const config: Config = JSON.parse(readFileSync(`${dir}/config.json`, "utf8"));
  if (config.render) config.starts = makeRenderStarts(config.render);
  return config;
}

function readResults(dir: string): Summary[] {
  const f = `${dir}/results.jsonl`;
  return existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
}

async function run(name: string): Promise<void> {
  const dir = new URL(`../../../output/section/survey/${name}/`, import.meta.url).pathname.replace(/\/$/, "");
  mkdirSync(`${dir}/orbits`, { recursive: true });
  let config: Config;
  if (existsSync(`${dir}/config.json`)) {
    config = readConfig(dir);
  } else if (opt("pass")) {
    const box = (opt("box") ?? "0.062,0.090,0,0.042").split(",").map(Number) as Render["box"];
    const render: Render = { box, h: Number(opt("h") ?? 1.25e-4), pass: Number(opt("pass")) };
    const crossings = Number(opt("crossings") ?? 2000);
    config = { name, crossings, spacing: render.h / 2 ** (render.pass - 1), created: new Date().toISOString(), starts: [], render, ...massOptions() };
    writeFileSync(`${dir}/config.json`, JSON.stringify(config));
    config.starts = makeRenderStarts(render);
  } else {
    const test = process.argv.includes("--test");
    const spacing = Number(opt("spacing") ?? 0.0005), crossings = Number(opt("crossings") ?? (test ? 500 : 10000));
    config = { name, crossings, spacing, created: new Date().toISOString(), starts: makeStarts(spacing, test), ...massOptions() };
    writeFileSync(`${dir}/config.json`, JSON.stringify(config));
  }
  const done = new Set(readResults(dir).map((s) => s.id));
  const shard = opt("shard") ?? "0/1", n = Number(shard.split("/")[1]);
  const ks = new Set(shard.split("/")[0]!.split(",").flatMap((r) => { const [a, b = a] = r.split("-").map(Number); return Array.from({ length: b! - a! + 1 }, (_, i) => a! + i); }));
  if (!(n >= 1) || ks.size === 0 || [...ks].some((k) => !(Number.isInteger(k) && k >= 0 && k < n))) { console.log(`bad --shard=${shard}: want k/n, k a list or range in 0 … n−1 (e.g. 0/2, 3-7/8, 0,2/4)`); process.exit(1); }
  const todo = config.starts.filter((s) => !done.has(s.id) && ks.has(s.id % n));
  if (process.argv.includes("--reverse")) todo.reverse();
  const workers = Number(opt("workers") ?? 3), hours = Number(opt("hours") ?? 10);
  const deadline = Date.now() + hours * 3600e3;
  if (config.masses) console.log(`masses ${config.masses.join(":")}, centre orbit at rest at ${config.x0!.join(", ")}, analysed every ${config.every} crossing(s)`);
  console.log(`${name}${n > 1 ? ` shard ${shard}` : ""}${process.argv.includes("--reverse") ? " (reversed)" : ""}: ${config.starts.length} starts, ${done.size} done, ${todo.length} to go; ${config.crossings} crossings each; ${workers} workers (nice 10), stop dispatching after ${hours} h`);
  try { setPriority(10); } catch { /* not allowed: run at normal priority */ }

  const host = opt("host") ?? hostname();
  let next = 0, finished = 0, survivors = 0;
  const shardTotal = config.starts.filter((s) => ks.has(s.id % n)).length, shardDone0 = shardTotal - todo.length;
  const report = opt("report") ? reporter(opt("report")!, readResults(dir), () => ({
    name, host, render: config.render ?? null, total: config.starts.length, shard, shardTotal, shardDone: shardDone0 + finished, workers,
  })) : null;
  const t0 = Date.now();
  const byPhase = new Map<string, number>();
  await Promise.all(Array.from({ length: workers }, () => new Promise<void>((resolve) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { dir, crossings: config.crossings, masses: config.masses, x0: config.x0, every: config.every } });
    w.on("message", (s: Summary | null) => {
      if (s) {
        appendFileSync(`${dir}/results.jsonl`, JSON.stringify({ ...s, host }) + "\n");
        report?.add(s);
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
  await report?.close();
  console.log(`stopped: ${finished} finished this run; rerun to continue (${todo.length - finished} left)`);
}

/**
 * `--report=<url>`: send finished starts to the progress server (progress.ts) every 10 s, as
 * [id, drift, outcome] with outcome 1 bound, 2 escape, 3 other; first the folder's earlier results.
 * Fire and forget: if the server cannot be reached the run goes on, and what was not sent is sent
 * once it can be. The folder's results.jsonl stays the record; the server only shows progress.
 */
function reporter(url: string, earlier: Summary[], meta: () => object) {
  const tuple = (s: Summary): [number, number | null, number] => [s.id, s.diffusion, s.stopped === "returns" ? 1 : s.stopped === "escape" ? 2 : 3];
  const pending = earlier.map(tuple);
  let failing = false, closed = false, busy: Promise<void> | null = null;
  const send = async (): Promise<void> => {
    const points = pending.slice(0, 20000);
    try {
      const r = await fetch(`${url.replace(/\/$/, "")}/report`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...meta(), running: !closed, points }), signal: AbortSignal.timeout(10000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      pending.splice(0, points.length);
      if (failing) console.log(`report: reaching ${url} again`);
      failing = false;
    } catch (e) {
      if (!failing) console.log(`report: cannot reach ${url} (${(e as Error).message}); the run goes on, and will send what it has once it can`);
      failing = true;
    }
  };
  const tick = () => { if (!busy) busy = send().finally(() => { busy = null; }); };
  const timer = setInterval(tick, 10000);
  timer.unref();
  tick();
  return {
    add: (s: Summary) => { pending.push(tuple(s)); },
    close: async () => { clearInterval(timer); await busy; closed = true; for (let k = 0; k < 20 && pending.length && !failing; k++) await send(); await send(); },
  };
}

function status(name: string): void {
  const dir = new URL(`../../../output/section/survey/${name}/`, import.meta.url).pathname.replace(/\/$/, "");
  const config = readConfig(dir);
  const res = readResults(dir);
  const phases = [...new Set(config.starts.map((s) => s.phase))];
  console.log(`${name}: ${res.length}/${config.starts.length} done, ${config.crossings} crossings each`);
  for (const p of phases) {
    const all = config.starts.filter((s) => s.phase === p).length, r = res.filter((s) => s.phase === p);
    console.log(`  ${p.padEnd(9)} ${r.length}/${all} done, ${r.filter((s) => s.stopped === "returns").length} survived, ${(r.reduce((a, s) => a + s.seconds, 0) / 3600).toFixed(2)} CPU h`);
  }
}

/** Adds to survey <name> the results (and orbit files) of other folders of the same survey. */
function merge(name: string, folders: string[]): void {
  const dir = new URL(`../../../output/section/survey/${name}/`, import.meta.url).pathname.replace(/\/$/, "");
  if (folders.length === 0) { console.log("usage: survey.ts merge <name> <folder>…"); process.exit(1); }
  const same = (a: Config, b: Config) => a.crossings === b.crossings && String(a.masses) === String(b.masses) && JSON.stringify(a.render ?? a.starts.map((s) => [s.x, s.y])) === JSON.stringify(b.render ?? b.starts.map((s) => [s.x, s.y]));
  const configs = folders.map((f) => readConfig(f));
  const config = existsSync(`${dir}/config.json`) ? readConfig(dir) : configs[0]!;
  for (const [i, c] of configs.entries()) if (!same(config, c)) { console.log(`${folders[i]}: not the same survey as ${name} (settings differ); nothing merged`); process.exit(1); }
  mkdirSync(`${dir}/orbits`, { recursive: true });
  if (!existsSync(`${dir}/config.json`)) {
    const raw = JSON.parse(readFileSync(`${folders[0]}/config.json`, "utf8"));
    writeFileSync(`${dir}/config.json`, JSON.stringify({ ...raw, name }));
  }
  const byId = new Map(readResults(dir).map((s) => [s.id, s]));
  for (const f of folders) {
    let added = 0, dup = 0;
    for (const s of readResults(f)) {
      if (byId.has(s.id)) { dup++; continue; }
      byId.set(s.id, s); added++;
      if (existsSync(`${f}/orbits/${s.id}.bin`)) copyFileSync(`${f}/orbits/${s.id}.bin`, `${dir}/orbits/${s.id}.bin`);
    }
    console.log(`${f}: ${added} added, ${dup} already there`);
  }
  const all = [...byId.values()].sort((a, b) => a.id - b.id);
  writeFileSync(`${dir}/results.jsonl.tmp`, all.map((s) => JSON.stringify(s) + "\n").join(""));
  renameSync(`${dir}/results.jsonl.tmp`, `${dir}/results.jsonl`);
  const missing = config.starts.length - all.length;
  console.log(`${name}: ${all.length}/${config.starts.length} done${missing ? `, ${missing} missing` : ", complete"}; ${readdirSync(`${dir}/orbits`).length} orbit files`);
}

/** The viewer's files: index.json (all summaries) and overview.bin (first `keep` crossings of each saved orbit). */
function pack(name: string): void {
  const dir = new URL(`../../../output/section/survey/${name}/`, import.meta.url).pathname.replace(/\/$/, "");
  const config = readConfig(dir);
  const keep = Number(opt("keep") ?? 600);
  const res = readResults(dir).sort((a, b) => a.id - b.id);
  const chunks: Float32Array[] = [];
  const orbits: { id: number; offset: number; count: number }[] = [];
  let offset = 0;
  for (const s of res) {
    if (!existsSync(`${dir}/orbits/${s.id}.bin`)) continue;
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

const TORUS = -7; // drift below this: a torus

/** Step 1 of the render handoff: values from the Nov 21 survey (10 000 crossings), with the outcome. */
const KNOWN: { label: string; x: number; y: number; nuIn?: number; nuTr?: number; drift?: number; escapeAt?: number }[] = [
  { label: "H1", x: 0.077307467, y: 0.014290221, nuIn: 0.142857143, nuTr: 0.071428571, drift: -10.03 },
  { label: "H2", x: 0.085541127, y: 0.002711297, nuIn: 0.3125, nuTr: 0.125, drift: -10.9 },
  { label: "torus", x: 0.0735, y: 0.012, nuIn: 0.315635669, nuTr: 0.076594993, drift: -9.87 },
  { label: "torus", x: 0.079, y: 0.00575, nuIn: 0.311762456, nuTr: 0.074223465, drift: -9.96 },
  { label: "torus", x: 0.076, y: 0.01725, nuIn: 0.323965583, nuTr: 0.07154321, drift: -9.19 },
  { label: "resonance", x: 0.073, y: 0.016, nuIn: 0.320327141, nuTr: 0.076990033, drift: -4.98 },
  { label: "resonance", x: 0.06675, y: 0.01075, nuIn: 0.313264943, nuTr: 0.10423698, drift: -3.41 },
  { label: "resonance", x: 0.08125, y: 0.02025, nuIn: 0.336548539, nuTr: 0.071163855, drift: -4.47 },
  { label: "escape", x: 0.0685, y: 0.028, escapeAt: 44 },
  { label: "escape", x: 0.08725, y: 0.01675, escapeAt: 51 },
  { label: "escape", x: 0.08875, y: 0.03, escapeAt: 44 },
];

/**
 * Does this machine reproduce the old survey's verdicts? Regular orbits (H1, H2, tori): bound, frequencies
 * to 2e-7, still a torus. Resonances and escapes are chaotic: a last-bit difference in the arithmetic
 * (another Node version or CPU) grows along the orbit, so their frequencies and escape crossings may
 * differ; check only that a resonance stays bound and is still not a torus, and that an escape escapes.
 * Torus means drift < −7 (the calibration's verdict, docs/plans/island-drift-fine-run.md). Then times a bound start at 2000 crossings and estimates the
 * render passes' wall-clock hours at `--workers` (default: all cores but one), assuming 40 % of the
 * box bound. Exits 1 on a mismatch.
 */
function check(): void {
  const f = (v: number | null | undefined, d = 9) => (v == null ? "—" : v.toFixed(d));
  let ok = true, escapeSeconds = 0;
  console.log("start        x            y            outcome            nuIn         nuTr         drift   verdict");
  for (const k of KNOWN) {
    const r = sectionRun(k.x, k.y, 10000), a = analyze(r.points), n = r.points.length - 1;
    const bad: string[] = [];
    if (k.escapeAt !== undefined) {
      escapeSeconds += r.seconds / 3;
      if (r.stopped !== "escape") bad.push(`did not escape (${r.stopped})`);
    } else {
      if (r.stopped !== "returns") bad.push(`not bound (${r.stopped} at ${n})`);
      else {
        const torus = a.diffusion! < TORUS;
        if (k.label === "resonance") { if (torus) bad.push(`reads as a torus (old drift ${k.drift})`); }
        else {
          if (Math.abs(a.nuIn! - k.nuIn!) > 2e-7 || Math.abs(a.nuTr! - k.nuTr!) > 2e-7) bad.push("frequencies differ");
          if (!torus) bad.push(`not a torus (old drift ${k.drift})`);
        }
      }
    }
    ok &&= bad.length === 0;
    const outcome = r.stopped === "escape" ? `escape at ${n} (${k.escapeAt})` : r.stopped === "returns" ? "bound" : `${r.stopped} at ${n}`;
    console.log(`${k.label.padEnd(12)} ${f(k.x)}  ${f(k.y)}  ${outcome.padEnd(18)} ${f(a.nuIn)}  ${f(a.nuTr)}  ${f(a.diffusion, 2).padStart(6)}  ${bad.length ? `FAIL: ${bad.join("; ")}` : "ok"}`);
  }
  const bound = sectionRun(KNOWN[2]!.x, KNOWN[2]!.y, 2000).seconds;
  const workers = Number(opt("workers") ?? Math.max(1, availableParallelism() - 1));
  const perStart = 0.4 * bound + 0.6 * escapeSeconds;
  console.log(`\nspeed: ${bound.toFixed(1)} s per bound start at 2000 crossings, ${escapeSeconds.toFixed(2)} s per escape (mean of 3)`);
  console.log(`estimate at ${workers} workers (40 % of the box bound; per pass, not cumulative; from the single-thread speed, so`);
  console.log(`optimistic: with every core busy a start can take ~2× as long. The run's own "h left" line is the real figure):`);
  for (let p = 1; p <= 3; p++) {
    const n = makeRenderStarts({ box: [0.062, 0.09, 0, 0.042], h: 1.25e-4, pass: p }).length;
    console.log(`  pass ${p}: ${n} starts, ~${(n * perStart / 3600).toFixed(0)} core-hours, ~${(n * perStart / 3600 / workers).toFixed(1)} h`);
  }
  console.log(ok ? "\nPASS" : "\nFAIL: the verdicts above differ; do not run the survey");
  process.exit(ok ? 0 : 1);
}

if (isMainThread) {
  const [cmd, name] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  if (cmd === "check") check();
  if (!name) { console.log("usage: survey.ts run|status|pack <name> [options]"); process.exit(1); }
  if (cmd === "run") await run(name);
  else if (cmd === "status") status(name);
  else if (cmd === "pack") pack(name);
  else if (cmd === "merge") merge(name, process.argv.slice(2).filter((a) => !a.startsWith("--")).slice(2));
  else { console.log(`unknown command ${cmd}`); process.exit(1); }
}
