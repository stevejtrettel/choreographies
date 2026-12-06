// How big is the stable region on the line around each stable collinear brake orbit?
// (docs/plans/stable-segment-masses.md.) For sampled mass ratios where a followed family
// (family.ts) is stable both along and off the line: from the orbit's rest point a, walk out along
// the line in each direction, in steps of STEP, while the rest start stays bound for N major returns
// (no escape, collinear.ts majorReturns); then bisect the last step to STEP / 8. Twice:
//   line:  starts (x, 0), which stay exactly on the line (stability within the line only);
//   plane: starts (x, δ), a small step off the line (the island's footprint on the axis).
// The segment is the connected piece around a, up to the first escape (a resonance gap that
// escapes ends it).
//
//   node slop/prototypes/mass-survey/segment.ts [--families=P,upper,k3a,k3b,k2a,k2b,cornerMinus]
//        [--h=0.0025] [--bucket=0.01] [--N=2000] [--step=0.002] [--delta=1e-4] [--name=segments]
// Writes output/mass-survey/<name>.json: per sample { family, masses, a, b, along, off, line: [lo, hi],
// plane: [lo, hi] } (lo, hi: the outermost bound x on each side).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { BrakeProblem } from "../periodic-newton/general.ts";
import { majorReturns } from "./collinear.ts";

type Job = { family: string; masses: number[]; a: number; b: number; along: number; off: number };
type Out = Job & { line: [number, number]; plane: [number, number]; seconds: number };
const opt = (k: string, d: string) => process.argv.find((s) => s.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;

function segment(job: Job, N: number, STEP: number, delta: number): Out {
  const t0 = Date.now(), p = new BrakeProblem(job.masses);
  const bound = (x: number, y: number) => {
    if (Math.abs(x) > 0.49) return false;
    try { majorReturns(p, x, y, N, { tol: 1e-12 }); return true; } catch { return false; }
  };
  const side = (y: number, dir: 1 | -1): number => {
    if (!bound(job.a, y)) return job.a;
    let inside = job.a, out = job.a + dir * STEP;
    while (bound(out, y)) { inside = out; out += dir * STEP; }
    for (let k = 0; k < 3; k++) { const mid = (inside + out) / 2; if (bound(mid, y)) inside = mid; else out = mid; }
    return inside;
  };
  return { ...job, line: [side(0, -1), side(0, 1)], plane: [side(delta, -1), side(delta, 1)], seconds: (Date.now() - t0) / 1000 };
}

if (!isMainThread) {
  const { N, STEP, delta } = workerData as { N: number; STEP: number; delta: number };
  parentPort!.on("message", (job: Job | null) => { if (!job) process.exit(0); parentPort!.postMessage(segment(job, N, STEP, delta)); });
  parentPort!.postMessage(null);
} else {
  const h = opt("h", "0.0025"), bucket = Number(opt("bucket", "0.01"));
  const N = Number(opt("N", "2000")), STEP = Number(opt("step", "0.002")), delta = Number(opt("delta", "1e-4"));
  const families = opt("families", "P,upper,k3a,k3b,k2a,k2b,cornerMinus").split(",");
  // Samples: in each bucket of (m1, m3) of size `bucket`, the family's most stable orbit there.
  const jobs: Job[] = [];
  for (const family of families) {
    const file = `output/mass-survey/family-${family}-h${h}.json`;
    if (!existsSync(file)) { console.log(`missing ${file}`); continue; }
    type Row = { masses: number[]; x: number; b?: number; along: number; off: number };
    const rows = (JSON.parse(readFileSync(file, "utf8")).results as Row[]).filter((r) => Math.abs(r.along) < 2 && Math.abs(r.off) < 2);
    const best = new Map<string, Row>(), worst = (r: Row) => Math.max(Math.abs(r.along), Math.abs(r.off));
    for (const r of rows) {
      const k = `${Math.round(r.masses[0]! / bucket)},${Math.round(r.masses[2]! / bucket)}`, o = best.get(k);
      if (!o || worst(r) < worst(o)) best.set(k, r);
    }
    for (const r of best.values()) jobs.push({ family, masses: r.masses, a: r.x, b: r.b ?? r.x, along: r.along, off: r.off });
    console.log(`${family}: ${rows.length} stable both ways, ${best.size} samples`);
  }
  // Check first: 3:4:2 itself (P), whose edges the island survey knows (line 0.049 … 0.099, plane 0.065 … 0.087).
  jobs.unshift({ family: "check-342", masses: [3 / 9, 4 / 9, 2 / 9], a: 0.07700356293284, b: 0.07700356293284, along: -0.732, off: 1.793 });
  console.log(`${jobs.length} samples, N = ${N}, step ${STEP}, δ = ${delta}`);
  const t0 = Date.now(), out: Out[] = [], w = availableParallelism();
  let next = 0;
  await Promise.all(Array.from({ length: w }, () => new Promise<void>((resolve) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { N, STEP, delta } });
    worker.on("message", (r: Out | null) => {
      if (r) { out.push(r); if (out.length % 10 === 0) console.log(`${out.length}/${jobs.length}  ${((Date.now() - t0) / 60000).toFixed(1)} min`); }
      if (next < jobs.length) worker.postMessage(jobs[next++]); else { worker.postMessage(null); resolve(); }
    });
  })));
  const c = out.find((r) => r.family === "check-342")!;
  console.log(`check 3:4:2: line ${c.line.map((v) => v.toFixed(4)).join(" … ")}, plane ${c.plane.map((v) => v.toFixed(4)).join(" … ")}`);
  mkdirSync("output/mass-survey", { recursive: true });
  const name = opt("name", "segments");
  writeFileSync(`output/mass-survey/${name}.json`, JSON.stringify({ N, STEP, delta, bucket, results: out }));
  console.log(`${out.length} samples in ${((Date.now() - t0) / 60000).toFixed(1)} min → output/mass-survey/${name}.json`);
}
