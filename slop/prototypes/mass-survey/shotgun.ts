// The Newton shotgun for any masses (NOTES.md §8): periodic-newton/shotgun.ts without the 3:4:2
// wiring. Starts = the survivors of a decay map (output/decay-map/<name>.json, code 3), each with
// k = 1 … K; Newton on H_k (BrakeProblem.newton, the same 2D Newton); repeats merged (both ends,
// mirror y → −y, smallest k). No Newton paths saved.
//   node slop/prototypes/mass-survey/shotgun.ts --masses=0.32,0.32,0.36 --decay=island-323236 [--K=12]
// Writes output/mass-survey/shotgun-<decay>.json.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { BrakeProblem } from "../periodic-newton/general.ts";

type Guess = { x: number; y: number; k: number };
type Hit = Guess & { ox: number; oy: number; residual: number; end: [number, number]; halfPeriod: number; firstRest: number };

function attempt(p: BrakeProblem, g: Guess): Hit | string {
  try {
    const r = p.newton(g.x, g.y, g.k);
    if (!r.converged) return "not converged";
    const { points, times } = p.returns(r.x, r.y, g.k);
    let firstRest = g.k;
    for (let j = 0; j < g.k - 1; j++) if (Math.hypot(points[j]![2], points[j]![3]) < 1e-7) { firstRest = j + 1; break; }
    const e = points[g.k - 1]!;
    return { ...g, ox: r.x, oy: r.y, residual: r.residual, end: [e[0], e[1]], halfPeriod: times[g.k - 1]!, firstRest };
  } catch { return "stopped"; }
}

if (!isMainThread) {
  const { masses, guesses } = workerData as { masses: number[]; guesses: Guess[] };
  const p = new BrakeProblem(masses);
  parentPort!.postMessage(guesses.map((g) => attempt(p, g)));
} else {
  const args = process.argv.slice(2), flag = (n: string, d: string) => args.find((a) => a.startsWith(`--${n}=`))?.split("=")[1] ?? d;
  const masses = flag("masses", "").split(",").map(Number), decay = flag("decay", ""), K = Number(flag("K", "12"));
  const d = JSON.parse(readFileSync(`output/decay-map/${decay}.json`, "utf8")), codes: number[] = d.panels[0].codes;
  const starts: [number, number][] = [];
  codes.forEach((c, i) => { if (c === 3) starts.push([d.x0 + (i % d.cols) * d.spacing, d.y0 + Math.floor(i / d.cols) * d.spacing]); });
  const guesses: Guess[] = starts.filter(([, y]) => y > 0).flatMap(([x, y]) => Array.from({ length: K }, (_, i) => ({ x, y, k: i + 1 })));
  console.log(`masses ${masses.join(":")}: ${starts.length} survivors × K = ${K}: ${guesses.length} guesses`);
  const t0 = Date.now(), w = availableParallelism();
  const parts = await Promise.all(Array.from({ length: w }, (_, j) => new Promise<(Hit | string)[]>((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { masses, guesses: guesses.filter((_, q) => q % w === j) } });
    worker.on("message", resolve); worker.on("error", reject);
  })));
  const outcomes = parts.flat(), hits = outcomes.filter((o): o is Hit => typeof o !== "string");
  console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s: ${hits.length} converged, ${outcomes.filter((o) => o === "not converged").length} not converged, ${outcomes.filter((o) => o === "stopped").length} stopped`);

  type Orbit = { k: number; a: [number, number]; b: [number, number]; halfPeriod: number; hits: number };
  const orbits: Orbit[] = [], near = (p: number[], q: number[]) => Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!) < 1e-7;
  const mir = (p: [number, number]): [number, number] => [p[0], -p[1]];
  let multiples = 0;
  for (const h of hits) {
    if (h.firstRest < h.k) { multiples++; continue; }
    const a: [number, number] = [h.ox, h.oy], b = h.end;
    const f = orbits.find((o) => o.k === h.k && [[a, b], [b, a], [mir(a), mir(b)], [mir(b), mir(a)]].some(([p, q]) => near(o.a, p!) && near(o.b, q!)));
    if (f) { f.hits++; continue; }
    orbits.push({ k: h.k, a: a[1] < 0 ? mir(a) : a, b: a[1] < 0 ? mir(b) : b, halfPeriod: h.halfPeriod, hits: 1 });
  }
  orbits.sort((p, q) => p.k - q.k || p.a[0] - q.a[0]);
  console.log(`${multiples} at a multiple of a smaller k; ${orbits.length} distinct orbits`);
  for (const o of orbits) console.log(`${String(o.k).padStart(2)}  (${o.a[0].toFixed(8)}, ${o.a[1].toFixed(8)})  (${o.b[0].toFixed(8)}, ${o.b[1].toFixed(8)})  half period ${o.halfPeriod.toFixed(6)}  hits ${o.hits}`);
  mkdirSync("output/mass-survey", { recursive: true });
  writeFileSync(`output/mass-survey/shotgun-${decay}.json`, JSON.stringify({ masses, K, starts: starts.length, orbits }));
}
