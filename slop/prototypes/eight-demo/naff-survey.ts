// Fast and slow frequencies (naff.ts) of every stable start of the `eight` survey (NOTES.md §14):
// reads the saved section points (orbits/<id>.bin, 5000 returns), body 2's velocity as the signal,
// 24 tones. Also the same on each half of the run, for a two-frequency drift (chaos) indicator.
//   node slop/prototypes/eight-demo/naff-survey.ts [workers=6]
// Writes output/eight-section/survey/demo/naff.json: [{ id, x, y, fast, slow, drift }] (null when no
// second frequency was found).

import { readFileSync, writeFileSync } from "node:fs";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { fastSlow, tones, twoFrequencies } from "./naff.ts";

const root = new URL("../../../output/eight-section/survey/", import.meta.url).pathname;
type Job = { id: number; x: number; y: number };
type Out = Job & { fast: number | null; slow: number | null; drift: number | null };

function analyze(pts: Float32Array, from: number, to: number): { fast: number; slow: number } | null {
  const n = to - from, re = new Float64Array(n), im = new Float64Array(n);
  for (let k = 0; k < n; k++) { re[k] = pts[4 * (from + k)]!; im[k] = pts[4 * (from + k) + 1]!; }
  const f = twoFrequencies(tones(re, im, 24));
  return f.nu2 === null ? null : fastSlow(f.nu1, f.nu2);
}

if (isMainThread) {
  const workers = Number(process.argv[2] ?? 6);
  const jobs: Job[] = readFileSync(`${root}eight/results.jsonl`, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l))
    .filter((r) => r.stopped === "returns" && r.phase !== "simo").map((r) => ({ id: r.id, x: r.x, y: r.y }));
  console.log(`${jobs.length} stable starts, ${workers} workers`);
  const t0 = Date.now(), results: Out[] = [];
  let done = 0;
  await Promise.all(Array.from({ length: workers }, (_, w) => new Promise<void>((resolve) => {
    const mine = jobs.filter((_, i) => i % workers === w);
    const worker = new Worker(new URL(import.meta.url), { workerData: mine });
    worker.on("message", (r: Out) => {
      results.push(r);
      if (++done % 500 === 0) console.log(`${done}/${jobs.length}  ${((Date.now() - t0) / 60000).toFixed(1)} min`);
    });
    worker.on("exit", () => resolve());
  })));
  results.sort((a, b) => a.id - b.id);
  writeFileSync(`${root}demo/naff.json`, JSON.stringify(results));
  const two = results.filter((r) => r.slow !== null).length;
  console.log(`done in ${((Date.now() - t0) / 60000).toFixed(1)} min: ${two}/${results.length} with two frequencies → demo/naff.json`);
} else {
  for (const j of workerData as Job[]) {
    const pts = new Float32Array(readFileSync(`${root}eight/orbits/${j.id}.bin`).buffer.slice(0)), n = pts.length / 4;
    const all = analyze(pts, 0, n), h = n >> 1, A = analyze(pts, 0, h), B = analyze(pts, h, 2 * h);
    const drift = A && B ? Math.log10(Math.max(Math.abs(A.fast - B.fast), Math.abs(A.slow - B.slow), 1e-16)) : null;
    parentPort!.postMessage({ ...j, fast: all?.fast ?? null, slow: all?.slow ?? null, drift });
  }
}
