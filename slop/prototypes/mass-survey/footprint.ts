// A cheap measure of island size, to choose which stable orbits to survey (NOTES.md §14: the linear
// margin does not predict it). For each orbit of a mass survey that is stable both ways, and for each
// of its rest points c (a, and b if different): a small grid of rest starts around (c, 0),
//   x = c + i·dx (i = −2 … 2), y = j·dy (j = 1 … 10),
// each run for N crossings (section/core.ts sectionRun); the score is how many stay bound (0 … 50).
// The survey grid is thinned to every `skip`-th m1 and m3.
//
//   node slop/prototypes/mass-survey/footprint.ts <survey name>… [--skip=2] [--N=1000] [--dx=0.005] [--dy=0.004]
// Reads output/mass-survey/survey-<name>.json, writes output/mass-survey/footprint-<name>.json:
// [{ masses, a, b, along, off, boundA, boundB }] (boundB null when b = a).

import { readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { sectionRun } from "../section/core.ts";

type Job = { masses: number[]; a: number; b: number; along: number; off: number };
const opt = (k: string, d: string) => process.argv.find((s) => s.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;

if (!isMainThread) {
  const { N, dx, dy } = workerData as { N: number; dx: number; dy: number };
  const score = (m: number[], c: number) => {
    let n = 0;
    for (let i = -2; i <= 2; i++) for (let j = 1; j <= 10; j++) {
      const x = c + i * dx;
      if (Math.abs(x) > 0.49) continue;
      try { if (sectionRun(x, j * dy, N, { masses: m }).stopped === "returns") n++; } catch { /* stopped */ }
    }
    return n;
  };
  parentPort!.on("message", (j: Job | null) => {
    if (!j) process.exit(0);
    const same = Math.abs(j.a - j.b) < 1e-6;
    parentPort!.postMessage({ ...j, boundA: score(j.masses, j.a), boundB: same ? null : score(j.masses, j.b) });
  });
  parentPort!.postMessage(null);
} else {
  const names = process.argv.slice(2).filter((s) => !s.startsWith("--"));
  const skip = Number(opt("skip", "2")), N = Number(opt("N", "1000")), dx = Number(opt("dx", "0.005")), dy = Number(opt("dy", "0.004"));
  for (const name of names) {
    const { h, results } = JSON.parse(readFileSync(`output/mass-survey/survey-${name}.json`, "utf8")) as { h: number; results: { masses: number[]; orbits: Job[] }[] };
    const on = (v: number) => Math.abs(Math.round(v / h) % skip) === 0;
    const jobs: Job[] = results.filter((r) => on(r.masses[0]!) && on(r.masses[2]!)).flatMap((r) => r.orbits
      .filter((o) => Math.abs(o.along) < 2 && Math.abs(o.off) < 2).map((o) => ({ masses: r.masses, a: o.a, b: o.b, along: o.along, off: o.off })));
    const workers = availableParallelism(), out: object[] = [], t0 = Date.now();
    console.log(`${name}: ${jobs.length} stable orbits, ${workers} workers`);
    let next = 0;
    await Promise.all(Array.from({ length: workers }, () => new Promise<void>((resolve) => {
      const w = new Worker(new URL(import.meta.url), { workerData: { N, dx, dy } });
      w.on("message", (r: object | null) => {
        if (r) { out.push(r); if (out.length % 100 === 0) console.log(`${out.length}/${jobs.length}  ${((Date.now() - t0) / 60000).toFixed(1)} min`); }
        if (next < jobs.length) w.postMessage(jobs[next++]); else { w.postMessage(null); resolve(); }
      });
    })));
    writeFileSync(`output/mass-survey/footprint-${name}.json`, JSON.stringify({ N, dx, dy, skip, results: out }));
    console.log(`done ${name}: ${((Date.now() - t0) / 60000).toFixed(1)} min`);
  }
}
