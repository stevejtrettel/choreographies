// The bounce search (bounce.ts) over a grid of mass triples (NOTES.md §16). m1 + m2 + m3 = 1 with
// m3 = C the middle body, m1 ≤ m2 (swapping them mirrors x → −x), every mass ≥ h: the same grid as
// survey.ts. Every choice of middle body is a different point of this grid.
//
// One triple at a time is handed to each worker; each finished triple is appended at once, as one
// line of JSON, to output/mass-survey/bounce-<name>.jsonl, so a stopped run loses nothing and a
// rerun skips the triples already in the file. Triples are done in a fixed shuffled order, so a
// run stopped early still covers the whole triangle evenly.
//
// Orbits whose T_along or T_off is within 0.05 of ±2 get both computed again with a 10 times larger
// difference step (along2, off2), so the size of the finite-difference error can be seen.
//
//   node slop/prototypes/mass-survey/bounce-survey.ts --h=0.02 --N=14 [--n=2000] [--floor=1e-6] [--name=h0.02-N14] [--workers=10] [--hours=5]
//   node slop/prototypes/mass-survey/bounce-survey.ts --ints=10 --N=10 --name=ints10-N10   every integer ratio with masses 1…10
//   node slop/prototypes/mass-survey/bounce-survey.ts --summary=<name>      what is in the file so far

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { BrakeProblem } from "../periodic-newton/general.ts";
import { search, traces, verdict, type Found } from "./bounce.ts";

const opt = (k: string, d: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
type Line = Omit<Found, "orbits"> & { orbits: (Found["orbits"][0] & { along2?: number; off2?: number })[] };
const file = (name: string) => `output/mass-survey/bounce-${name}.jsonl`;
const read = (name: string): Line[] => (existsSync(file(name)) ? readFileSync(file(name), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);

if (!isMainThread) {
  const { N, n, floor, cap } = workerData as { N: number; n: number; floor: number; cap: number };
  parentPort!.on("message", (masses: number[]) => {
    const r: Line = search(masses, { N, n, floor, cap });
    const p = new BrakeProblem(masses);
    for (const o of r.orbits) {
      if (!(Math.abs(Math.abs(o.along) - 2) < 0.05 || Math.abs(Math.abs(o.off) - 2) < 0.05)) continue;
      const again = traces(p, o.a, o.period, { h: 1e-5, skip: Infinity });
      o.along2 = again.along; o.off2 = again.off;
      if (!Number.isFinite(o.off)) o.off = traces(p, o.a, o.period, { skip: Infinity }).off;
    }
    parentPort!.postMessage(r);
  });
} else if (opt("summary", "")) {
  const lines = read(opt("summary", ""));
  let orbits = 0, capped = 0, repaired = 0, unpaired = 0, unresolved = 0, lost = 0, secs = 0;
  const tally = new Map<string, number>(), stable: string[] = [];
  for (const r of lines) {
    orbits += r.orbits.length; capped += +r.capped; repaired += r.repaired; unpaired += r.unpaired; unresolved += r.unresolved; lost += r.lost;
    secs += r.seconds.scan + r.seconds.refine + r.seconds.zeros + r.seconds.stability;
    for (const o of r.orbits) {
      const v = verdict(o);
      tally.set(v, (tally.get(v) ?? 0) + 1);
      if (v === "stable" || v === "undecided") stable.push(`  ${v.padEnd(9)} ${r.masses.map((m) => m.toFixed(3)).join(" ")}  a ${o.a.toFixed(8).padStart(11)}  b ${o.b.toFixed(8).padStart(11)}  period ${o.period.toFixed(5).padStart(9)}  T_along ${o.along.toFixed(5).padStart(8)}  T_off ${o.off.toFixed(5).padStart(8)}  ${o.word}`);
    }
  }
  console.log(`${lines.length} triples, ${orbits} orbits, ${secs.toFixed(0)} worker-seconds; capped triples ${capped}; rest starts repaired ${repaired}, unpaired ${unpaired}, unresolved ${unresolved}; sign changes lost ${lost}`);
  console.log([...tally].map(([k, c]) => `${k} ${c}`).join(", "));
  if (process.argv.includes("--list")) for (const s of stable) console.log(s);
} else {
  const h = Number(opt("h", "0.02")), N = Number(opt("N", "14")), n = Number(opt("n", "2000")), floor = Number(opt("floor", "1e-6")), cap = Number(opt("cap", "400000"));
  const name = opt("name", `h${h}-N${N}`), W = Number(opt("workers", String(availableParallelism()))), hours = Number(opt("hours", "1e9"));
  const jobs: number[][] = [], M = Math.round(1 / h);
  const ints = Number(opt("ints", "0"));
  const gcd = (u: number, v: number): number => (v ? gcd(v, u % v) : u);
  // --ints=K (2026-12-12): instead of the grid, every integer ratio m1 : m2 : m3 with 1 ≤ mᵢ ≤ K in lowest
  // terms, m1 ≤ m2, m3 the middle body; the masses are the integers themselves (energy −M^{5/3}/2 as always)
  if (ints) { for (let a = 1; a <= ints; a++) for (let b = a; b <= ints; b++) for (let c = 1; c <= ints; c++) if (gcd(gcd(a, b), c) === 1) jobs.push([a, b, c]); }
  else for (let i = 1; i < M; i++) for (let j = i; i + j < M; j++) jobs.push([i * h, j * h, 1 - (i + j) * h].map((v) => +v.toFixed(6)));
  // A fixed shuffle (multiplicative hash of the index), so any prefix of the run covers the triangle.
  jobs.sort((a, b) => ((a[0]! * 7919 + a[1]! * 104729) % 1) - ((b[0]! * 7919 + b[1]! * 104729) % 1));
  mkdirSync("output/mass-survey", { recursive: true });
  const key = (m: number[]) => m.join(","), have = new Set(read(name).map((r) => key(r.masses)));
  const todo = jobs.filter((m) => !have.has(key(m)));
  console.log(`${jobs.length} mass triples (h = ${h}), N = ${N} bounces, n = ${n}, floor ${floor}: ${have.size} already in ${file(name)}, ${todo.length} to do, ${W} workers`);
  const t0 = Date.now();
  let next = 0, done = 0, orbits = 0, stable = 0, lastLog = t0;
  await new Promise<void>((resolve) => {
    let alive = W;
    for (let q = 0; q < W; q++) {
      const worker = new Worker(new URL(import.meta.url), { workerData: { N, n, floor, cap } });
      const give = () => {
        if (next < todo.length && (Date.now() - t0) / 3.6e6 < hours) worker.postMessage(todo[next++]);
        else { void worker.terminate(); if (--alive === 0) resolve(); }
      };
      worker.on("message", (r: Line) => {
        appendFileSync(file(name), JSON.stringify(r) + "\n");
        done++; orbits += r.orbits.length; stable += r.orbits.filter((o) => verdict(o) === "stable").length;
        if (Date.now() - lastLog > 60000 || done === todo.length) {
          lastLog = Date.now();
          const el = (Date.now() - t0) / 1000;
          console.log(`${new Date().toTimeString().slice(0, 8)}  ${done} / ${todo.length} triples, ${orbits} orbits, ${stable} stable, ${(el / 60).toFixed(1)} min, about ${(((todo.length - done) * el) / done / 60).toFixed(0)} min left`);
        }
        give();
      });
      worker.on("error", (e) => { console.log(`worker error: ${e}`); if (--alive === 0) resolve(); });
      give();
    }
  });
  console.log(`stopped after ${((Date.now() - t0) / 60000).toFixed(1)} min: ${done} of ${todo.length} triples done this run`);
}
