// The shotgun: Newton (§6) from every start and every k = 1 … K, then merge repeats. NOTES.md §7.
//
//   node slop/prototypes/periodic-newton/shotgun.ts --starts=near   [--K=12]   3 × 3 grid starts around H1 and H2 (test)
//   node slop/prototypes/periodic-newton/shotgun.ts --starts=island [--K=12]   the island's survivors
//   node slop/prototypes/periodic-newton/shotgun.ts --starts=domain [--K=12]   the whole triangle, spacing 0.01
//   node slop/prototypes/periodic-newton/shotgun.ts --starts=island-fine        4 more starts per survivor cell (grid 0.0005)
//   node slop/prototypes/periodic-newton/shotgun.ts --starts=window             every grid point of the island window, 0.001 (y > 0)
//
// Writes output/periodic-newton/shotgun-<starts>.json: every guess's outcome, and the distinct orbits.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { restReturns } from "../../../src/refine/brake-orbit.ts";
import { ENERGY, IVAN, sectionRun, system } from "../../../src/sections/brake-342.ts";
import { newton } from "./newton.ts";

type Guess = { x: number; y: number; k: number };
/** Newton's iterates (x, y, |H|), the guess first: for animating. */
type Path = [number, number, number][];
type Outcome =
  | (Guess & { path: Path; status: "converged"; ox: number; oy: number; residual: number; steps: number; end: [number, number]; firstRest: number })
  | (Guess & { path: Path; status: "not converged" | "stopped"; residual?: number; message?: string });

/** Newton from one guess; on convergence, the other end and the first return j ≤ k that is at rest. */
function attempt(g: Guess): Outcome {
  const path: Path = [];
  try {
    const r = newton(g.x, g.y, g.k, { onStep: (it) => path.push([it.x, it.y, it.residual]) });
    if (!r.converged) return { ...g, path, status: "not converged", residual: r.residual };
    const pts = sectionRun(r.x, r.y, g.k, { tol: 1e-13 }).points;
    let firstRest = g.k;
    for (let j = 1; j < g.k; j++) if (Math.hypot(pts[j]![2], pts[j]![3]) < 1e-7) { firstRest = j; break; }
    const end = pts[g.k]!;
    return { ...g, path, status: "converged", ox: r.x, oy: r.y, residual: r.residual, steps: r.iterates.length - 1, end: [end[0], end[1]], firstRest };
  } catch (err) {
    return { ...g, path, status: "stopped", message: (err as Error).message };
  }
}

if (!isMainThread) {
  parentPort!.postMessage((workerData as Guess[]).map(attempt));
} else {
  const arg = (name: string, d: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? d;
  const which = arg("starts", "near"), K = Number(arg("K", "12"));

  // The starts.
  const starts: [number, number][] = [];
  if (which === "near") {
    for (const o of [IVAN.H1, IVAN.H2]) {
      const cx = Math.round(o.x * 1000) / 1000, cy = Math.round(o.y * 1000) / 1000;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) starts.push([cx + i * 0.001, cy + j * 0.001]);
    }
  } else if (which === "domain") {
    // Every computed start of the whole-triangle map (spacing 0.01), masses 3, 4, 2 in our placement.
    const d = JSON.parse(readFileSync("data/decay/triangle-342.json", "utf8"));
    const p = d.panels.find((q: { masses: number[] }) => q.masses.join() === "3,4,2");
    p.codes.forEach((c: number, i: number) => {
      if (c >= 0) starts.push([d.x0 + (i % d.cols) * d.spacing, d.y0 + Math.floor(i / d.cols) * d.spacing]);
    });
  } else if (which === "window") {
    // Every grid point of the island map's window (survivor or not), spacing 0.001, y > 0.
    const d = JSON.parse(readFileSync("data/decay/island-342.json", "utf8"));
    for (let r = 1; r < d.rows; r++) for (let c = 0; c < d.cols; c++) starts.push([d.x0 + c * d.spacing, d.y0 + r * d.spacing]);
  } else if (which === "island-fine") {
    // 2 × 2 new starts inside each survivor cell (offsets ±spacing/4): with the cell centers of
    // --starts=island, a grid of spacing 0.0005 over the island.
    const d = JSON.parse(readFileSync("data/decay/island-342.json", "utf8"));
    const q = d.spacing / 4;
    d.panels[0].codes.forEach((c: number, i: number) => {
      if (c !== 3) return;
      const x = d.x0 + (i % d.cols) * d.spacing, y = d.y0 + Math.floor(i / d.cols) * d.spacing;
      for (const dx of [-q, q]) for (const dy of [-q, q]) if (y + dy > 0) starts.push([x + dx, y + dy]);
    });
  } else {
    const d = JSON.parse(readFileSync("data/decay/island-342.json", "utf8"));
    d.panels[0].codes.forEach((c: number, i: number) => {
      if (c === 3) starts.push([d.x0 + (i % d.cols) * d.spacing, d.y0 + Math.floor(i / d.cols) * d.spacing]);
    });
  }
  const guesses: Guess[] = starts.flatMap(([x, y]) => Array.from({ length: K }, (_, i) => ({ x, y, k: i + 1 })));
  console.log(`${starts.length} starts × K = ${K}: ${guesses.length} guesses`);

  // Run them, spread over the cores.
  const t0 = Date.now(), w = availableParallelism();
  const parts = await Promise.all(Array.from({ length: w }, (_, j) => new Promise<Outcome[]>((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: guesses.filter((_, q) => q % w === j) });
    worker.on("message", resolve); worker.on("error", reject);
  })));
  const outcomes = parts.flat();
  const count = (s: string) => outcomes.filter((o) => o.status === s).length;
  console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s: ${count("converged")} converged, ${count("not converged")} not converged, ${count("stopped")} stopped`);

  // Merge repeats. An orbit is {start, other end}, up to the mirror y → −y, at its smallest k.
  type Orbit = { k: number; a: [number, number]; b: [number, number]; residual: number; hits: number; halfPeriod?: number };
  const orbits: Orbit[] = [];
  const near = (p: [number, number], q: [number, number]) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-7;
  const mirror = (p: [number, number]): [number, number] => [p[0], -p[1]];
  const same = (o: Orbit, a: [number, number], b: [number, number]) =>
    [[a, b], [b, a], [mirror(a), mirror(b)], [mirror(b), mirror(a)]].some(([p, q]) => near(o.a, p!) && near(o.b, q!));
  let multiples = 0;
  for (const o of outcomes) {
    if (o.status !== "converged") continue;
    if (o.firstRest < o.k) { multiples++; continue; } // found again at a multiple of its k
    const a: [number, number] = [o.ox, o.oy], b = o.end;
    const found = orbits.find((q) => q.k === o.k && same(q, a, b));
    if (found) { found.hits++; continue; }
    orbits.push({ k: o.k, a: a[1] < 0 ? mirror(a) : a, b: a[1] < 0 ? mirror(b) : b, residual: o.residual, hits: 1 });
  }
  // The half period: the time of the k-th peak of I.
  for (const o of orbits) o.halfPeriod = restReturns(system, o.a[0], o.a[1], 4 * o.k * 1.8, { energy: ENERGY, tolerance: 1e-13 })[o.k - 1]?.t;
  orbits.sort((p, q) => p.k - q.k || p.a[0] - q.a[0]);

  console.log(`${multiples} converged at a multiple of a smaller k; ${orbits.length} distinct orbits:`);
  console.log(" k   start (x, y)                      other end (x′, y′)                half period     |H|      hits");
  for (const o of orbits)
    console.log(`${String(o.k).padStart(2)}   (${o.a[0].toFixed(10)}, ${o.a[1].toFixed(10).padStart(13)})   (${o.b[0].toFixed(10)}, ${o.b[1].toFixed(10).padStart(13)})   ${o.halfPeriod?.toFixed(10)}   ${o.residual.toExponential(0)}   ${o.hits}`);

  mkdirSync("output/periodic-newton", { recursive: true });
  writeFileSync(`output/periodic-newton/shotgun-${which}${K === 12 ? "" : `-K${K}`}.json`, JSON.stringify({ K, starts: starts.length, outcomes, orbits }, null, 1));
}
