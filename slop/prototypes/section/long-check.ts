// Is the chaos that stays bound in a survey really trapped, or only sticky? Rerun a random sample of a
// survey's bound starts much longer and record when (if) they escape.
//
//   node slop/prototypes/section/long-check.ts <survey name> [--chaos=1500] [--tori=300]
//        [--crossings=40000] [--workers=9] [--seed=1]
// Samples `chaos` bound starts with drift ≥ −5 and `tori` with drift < −7 (the control), from
// output/section/survey/<name>/ (its masses), and writes output/section/survey/<name>-long/results.jsonl:
// { x, y, kind, driftBefore, crossings, stopped, escaper, seconds }. Resumable (skips done x, y).

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { setPriority } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { sectionRun } from "./core.ts";

const opt = (k: string, d: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
type Job = { x: number; y: number; kind: string; driftBefore: number };

if (!isMainThread) {
  const { masses, crossings } = workerData as { masses?: number[]; crossings: number };
  parentPort!.on("message", (j: Job | null) => {
    if (!j) process.exit(0);
    const r = sectionRun(j.x, j.y, crossings, masses ? { masses } : {});
    parentPort!.postMessage({ ...j, crossings: r.points.length - 1, stopped: r.stopped, escaper: r.escaper ?? null, seconds: Math.round(r.seconds * 10) / 10 });
  });
  parentPort!.postMessage(null);
} else {
  const name = process.argv.slice(2).find((a) => !a.startsWith("--"))!;
  const src = `output/section/survey/${name}`, dst = `${src}-long`;
  const config = JSON.parse(readFileSync(`${src}/config.json`, "utf8")) as { masses?: number[] };
  type S = { x: number; y: number; stopped: string; diffusion: number | null };
  const bound = readFileSync(`${src}/results.jsonl`, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as S).filter((s) => s.stopped === "returns" && s.diffusion != null);
  let seed = Number(opt("seed", "1"));
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const sample = (v: S[], n: number) => { const a = [...v]; for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(rnd() * (i + 1)); [a[i], a[k]] = [a[k]!, a[i]!]; } return a.slice(0, n); };
  const jobs: Job[] = [
    ...sample(bound.filter((s) => s.diffusion! >= -5), Number(opt("chaos", "1500"))).map((s) => ({ x: s.x, y: s.y, kind: "chaos", driftBefore: s.diffusion! })),
    ...sample(bound.filter((s) => s.diffusion! < -7), Number(opt("tori", "300"))).map((s) => ({ x: s.x, y: s.y, kind: "torus", driftBefore: s.diffusion! })),
  ];
  mkdirSync(dst, { recursive: true });
  const done = new Set(existsSync(`${dst}/results.jsonl`) ? readFileSync(`${dst}/results.jsonl`, "utf8").split("\n").filter(Boolean).map((l) => { const r = JSON.parse(l); return `${r.x},${r.y}`; }) : []);
  const todo = jobs.filter((j) => !done.has(`${j.x},${j.y}`));
  const crossings = Number(opt("crossings", "40000")), workers = Number(opt("workers", "9"));
  console.log(`${name}: ${jobs.length} samples (${todo.length} to go), ${crossings} crossings, ${workers} workers`);
  try { setPriority(10); } catch { /* normal priority */ }
  const t0 = Date.now();
  let next = 0, finished = 0;
  await Promise.all(Array.from({ length: workers }, () => new Promise<void>((resolve) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { masses: config.masses, crossings } });
    w.on("message", (r: object | null) => {
      if (r) { appendFileSync(`${dst}/results.jsonl`, JSON.stringify(r) + "\n"); if (++finished % 50 === 0) console.log(`${finished}/${todo.length}  ${((Date.now() - t0) / 60000).toFixed(1)} min`); }
      if (next < todo.length) w.postMessage(todo[next++]); else { w.postMessage(null); resolve(); }
    });
  })));
  console.log(`done: ${finished} in ${((Date.now() - t0) / 60000).toFixed(1)} min → ${dst}/results.jsonl`);
}
