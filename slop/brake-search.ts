// Search for periodic brake orbits in the 3–4–2 island (data/decay/island-342.json).
//
//   node slop/brake-search.ts [--returns=12] [--spacing=0.001] [--window=x0,y0,x1,y1] [--best=6]
//
// 1. The progenitor: Newton on the axis (y = 0), from the axis start that comes closest to
//    rest at the first return.
// 2. Every start (x, y > 0) of the grid is integrated through `returns` cycles; at each
//    maximum of I (a return toward the Hill boundary) we record |G| = max |ṙ_ij| / v,
//    which is 0 exactly at rest. Returns are numbered k = round(t / τ0), τ0 the
//    progenitor's period.
// 3. For each k, the dips of |G|_k over the grid (lower than all 8 neighbors) are guesses
//    (x, y, t); the best few go to Newton (refineBrakeOrbit).
// 4. Converged orbits are sorted out: each brake orbit has two rest points, at 0 and τ;
//    the one at τ, written as a start (x′, y′) (A at (−1/2, 0), B at (1/2, 0); y′ < 0 is the
//    mirror image), is its other end. Repeats are dropped: an orbit found from its other end, or
//    found again after a whole period (other end = its own start, same sign), or the progenitor again
//    (y ≈ 0). Off-axis orbits are saved to output/brake-search/orbits.json, with their
//    closest approach and whether both ends lie in the island (no escape by 1000τ).
// Energy E = −M^{5/3}/2, so times are in mean crossing times τ.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";

import { freeFallStart } from "../src/ics/free-fall.ts";
import { NBodySystem } from "../src/model/nbody.ts";
import { RegularizedStepper } from "../src/regularize/switching.ts";
import { refineBrakeOrbit, restReturns, type BrakeNewtonResult } from "../src/refine/brake-orbit.ts";

const MASSES = [3, 4, 2];
const system = new NBodySystem({ masses: MASSES });
const ENERGY = -(MASSES.reduce((a, b) => a + b, 0) ** (5 / 3)) / 2;

// --- worker: the returns of a batch of starts ---------------------------------------------------

type Job = [index: number, x: number, y: number];
type JobResult = [index: number, ts: number[], residuals: number[]];

if (!isMainThread) {
  const { jobs, tMax } = workerData as { jobs: Job[]; tMax: number };
  const out: JobResult[] = jobs.map(([index, x, y]) => {
    const r = restReturns(system, x, y, tMax, { energy: ENERGY });
    return [index, r.map((q) => q.t), r.map((q) => q.residual)];
  });
  parentPort!.postMessage(out);
}

// --- main ---------------------------------------------------------------------------------------

async function scan(jobs: Job[], tMax: number): Promise<JobResult[]> {
  const n = availableParallelism();
  const chunks = Array.from({ length: n }, (_, w) => jobs.filter((_, k) => k % n === w));
  const parts = await Promise.all(chunks.map((chunk) => new Promise<JobResult[]>((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { jobs: chunk, tMax } });
    worker.on("message", resolve);
    worker.on("error", reject);
  })));
  return parts.flat();
}

const fmt = (v: number, d = 10) => v.toFixed(d);

interface Orbit {
  k: number; x: number; y: number; tau: number; residual: number;
  /** The rest point at τ, as a start. */
  end: { x: number; y: number };
  /** Closest approach of two bodies over [0, τ], relative to the start's size. */
  closest: number;
  /**
   * What happens at τ. "rest": at rest again, a different triangle; the period is 2τ.
   * "mirror": collinear, moving only across the line (so every ṙ_ij = 0 though it is not
   * at rest); there mirroring = reversing time, so the orbit is at rest at the mirror
   * image of its start at 2τ and back at the start at 4τ.
   */
  kind: "rest" | "mirror";
  /** The period: 2τ or 4τ. */
  period: number;
  /** Whether each end is a survivor of the island map (null: outside the map). */
  inIsland: [boolean | null, boolean | null];
}

/** The other end of the brake orbit (x, y, τ) and its closest approach. */
function describe(x: number, y: number, tau: number): Pick<Orbit, "end" | "closest" | "kind" | "period"> {
  const y0 = freeFallStart(system, x, y, ENERGY).y0;
  const st = new RegularizedStepper(system, { rtol: 1e-13, atol: 1e-13 });
  st.reset(0, y0);
  const size = Math.max(...[[0, 1], [0, 2], [1, 2]].map(([i, j]) => Math.hypot(y0[2 * i]! - y0[2 * j]!, y0[2 * i + 1]! - y0[2 * j + 1]!)));
  // Closest approach: a close pass fills a tiny part of an LC step's physical time, so step ends
  // (and even even samples in t) miss it. Sample each step, then ternary-search around the best.
  let closest = Infinity;
  const yi = new Float64Array(12);
  const dist = (t: number) => { st.interpolate(t, yi); return system.closestPair(yi.subarray(0, 6)).distance; };
  while (st.t !== tau) {
    st.step(tau);
    const a = st.tPrev, b = st.t, N = 64;
    let jBest = 0, dBest = Infinity;
    for (let j = 0; j <= N; j++) { const d = dist(a + ((b - a) * j) / N); if (d < dBest) { dBest = d; jBest = j; } }
    let lo = a + ((b - a) * Math.max(0, jBest - 1)) / N, hi = a + ((b - a) * Math.min(N, jBest + 1)) / N;
    for (let it = 0; it < 200 && hi - lo > 0; it++) {
      const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
      if (dist(m1) < dist(m2)) hi = m2; else lo = m1;
    }
    closest = Math.min(closest, dBest / size, dist((lo + hi) / 2) / size);
  }
  // z′ = −1/2 + (q_C − q_A) / (q_B − q_A), as complex numbers. y′ keeps its sign: y′ < 0 is the
  // mirror image (e.g. Ivan's H1 rests at the mirror image of its start, so its period is 2τ).
  const q = st.y, ux = q[2]! - q[0]!, uy = q[3]! - q[1]!, vx = q[4]! - q[0]!, vy = q[5]! - q[1]!, n = ux * ux + uy * uy;
  const kind = system.kineticEnergy(q.subarray(6)) / -ENERGY < 1e-8 ? "rest" : "mirror";
  return { end: { x: -0.5 + (vx * ux + vy * uy) / n, y: (vy * ux - vx * uy) / n }, closest, kind, period: (kind === "rest" ? 2 : 4) * tau };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const opt = (key: string) => args.find((a) => a.startsWith(`--${key}=`))?.slice(key.length + 3);
  const returns = Number(opt("returns") ?? 12), h = Number(opt("spacing") ?? 0.001), best = Number(opt("best") ?? 6);
  const [wx0, wy0, wx1, wy1] = (opt("window") ?? "0.04,0,0.11,0.05").split(",").map(Number) as [number, number, number, number];

  // 1. The progenitor.
  let axisBest = { x: 0, t: 0, res: Infinity };
  for (let x = wx0; x <= wx1 + 1e-12; x += h) {
    for (const q of restReturns(system, x, 0, 2.5, { energy: ENERGY })) {
      if (q.t > 0.5 && q.residual < axisBest.res) axisBest = { x, t: q.t, res: q.residual };
    }
  }
  const prog = refineBrakeOrbit(system, { x: axisBest.x, y: 0, tau: axisBest.t }, { energy: ENERGY });
  const tau0 = prog.tau;
  console.log(`progenitor: x = ${fmt(prog.x, 14)}, y = 0, period τ0 = ${fmt(tau0, 14)} (|G| = ${prog.residual.toExponential(1)}, converged ${prog.converged})`);

  // 2. Returns of every start in the window, y > 0.
  const cols = Math.round((wx1 - wx0) / h) + 1, rows = Math.round((wy1 - wy0) / h) + 1;
  const jobs: Job[] = [];
  for (let r = 1; r < rows; r++) for (let c = 0; c < cols; c++) jobs.push([r * cols + c, wx0 + c * h, wy0 + r * h]);
  const t0 = performance.now();
  const results = await scan(jobs, (returns + 0.5) * tau0);
  console.log(`scanned ${jobs.length} starts through ${returns} returns in ${((performance.now() - t0) / 1000).toFixed(1)} s`);

  // |G| at return k, per grid point (Infinity: no return near kτ0, e.g. it broke up).
  const G = Array.from({ length: returns + 1 }, () => new Float64Array(rows * cols).fill(Infinity));
  for (const [index, ts, res] of results) ts.forEach((t, j) => {
    const k = Math.round(t / tau0);
    if (k >= 1 && k <= returns && Math.abs(t / tau0 - k) < 0.25) G[k]![index] = Math.min(G[k]![index]!, res[j]!);
  });

  // 3. Dips per k, best first.
  const found: (BrakeNewtonResult & { k: number })[] = [];
  for (let k = 1; k <= returns; k++) {
    const g = G[k]!, dips: { index: number; res: number }[] = [];
    for (let r = 1; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c, v = g[i]!;
      if (!Number.isFinite(v)) continue;
      let isMin = true;
      for (let dr = -1; dr <= 1 && isMin; dr++) for (let dc = -1; dc <= 1; dc++) {
        const rr = r + dr, cc = c + dc;
        if ((dr || dc) && rr >= 1 && rr < rows && cc >= 0 && cc < cols && g[rr * cols + cc]! < v) { isMin = false; break; }
      }
      // Dips on the bottom row lean toward the axis (the progenitor): skip them.
      if (isMin && r > 1) dips.push({ index: i, res: v });
    }
    dips.sort((a, b) => a.res - b.res);
    // 4. Newton on the best few.
    for (const { index } of dips.slice(0, best)) {
      const x = wx0 + (index % cols) * h, y = wy0 + Math.floor(index / cols) * h;
      const t = results.find((q) => q[0] === index)![1].find((tt) => Math.round(tt / tau0) === k)!;
      let r: BrakeNewtonResult;
      try { r = refineBrakeOrbit(system, { x, y, tau: t }, { energy: ENERGY }); } catch { continue; }
      if (!r.converged) continue;
      if (found.some((f) => Math.abs(f.x - r.x) < 1e-7 && Math.abs(f.y - r.y) < 1e-7 && Math.abs(f.tau - r.tau) < 1e-7)) continue;
      found.push({ ...r, k });
    }
    const nConv = found.filter((f) => f.k === k).length;
    console.log(`k = ${String(k).padStart(2)}: ${dips.length} dips, best |G| ${dips[0]?.res.toExponential(1) ?? "—"}; ${nConv} new orbit${nConv === 1 ? "" : "s"}`);
  }

  // Sort out repeats.
  const island = JSON.parse(readFileSync(new URL("../data/decay/island-342.json", import.meta.url), "utf8")) as {
    x0: number; y0: number; spacing: number; cols: number; rows: number; panels: { codes: number[] }[];
  };
  const inIsland = (x: number, y: number) => {
    const c = Math.round((x - island.x0) / island.spacing), r = Math.round((y - island.y0) / island.spacing);
    if (c < 0 || c >= island.cols || r < 0 || r >= island.rows) return null; // outside the map
    return island.panels[0]!.codes[r * island.cols + c] === 3;
  };
  const same = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y) < 1e-6;
  const orbits: Orbit[] = [];
  let repeats = 0;
  for (const f of found.sort((a, b) => a.tau - b.tau)) {
    if (Math.abs(f.y) < 1e-4) { repeats++; continue; } // the progenitor
    const o = describe(f.x, f.y, f.tau);
    // A whole period: back at the start itself (not its mirror image), found already at half this τ.
    if (same(o.end, f)) { repeats++; continue; }
    // Found before: from the same start or the other end (either orientation), at the same τ or a
    // whole multiple of it.
    const mirrored = (e: { x: number; y: number }) => ({ x: e.x, y: Math.abs(e.y) });
    const multiple = (p: Orbit) => { const m = f.tau / p.tau; return Math.round(m) >= 1 && Math.abs(m - Math.round(m)) < 1e-6; };
    // (Newton may land on a start with y < 0: the mirror image of an orbit with y > 0.)
    const mf = mirrored(f);
    if (orbits.some((p) => (same(mirrored(p), mf) || (p.kind === "rest" && same(mirrored(p.end), mf))) && multiple(p))) { repeats++; continue; }
    orbits.push({ k: f.k, x: f.x, y: f.y, tau: f.tau, residual: f.residual, ...o, inIsland: [inIsland(f.x, f.y), inIsland(o.end.x, Math.abs(o.end.y))] });
  }

  console.log(`\n${found.length} solutions, ${repeats} repeats; ${orbits.length} distinct periodic brake orbits off the axis (k = returns to τ):`);
  console.log("   k   start (x, y)                     kind     at τ (x′, y′)                    period         closest   in island");
  const yn = (b: boolean | null) => (b === null ? "?" : b ? "yes" : "no");
  for (const o of orbits) {
    console.log(`  ${String(o.k).padStart(2)}   (${fmt(o.x, 10)}, ${fmt(o.y, 10)})   ${o.kind.padEnd(6)}   (${fmt(o.end.x, 10)}, ${fmt(o.end.y, 10)})   ${fmt(o.period, 9).padStart(13)}   ${o.closest.toExponential(1)}   ${yn(o.inIsland[0])}${o.kind === "rest" ? ` / ${yn(o.inIsland[1])}` : ""}`);
  }
  const out = new URL("../output/brake-search/", import.meta.url);
  mkdirSync(out, { recursive: true });
  writeFileSync(new URL("orbits.json", out), JSON.stringify({
    masses: MASSES, energy: ENERGY,
    progenitor: { x: prog.x, y: 0, tau: tau0, residual: prog.residual },
    orbits,
  }, null, 1));
  console.log(`wrote ${new URL("orbits.json", out).pathname}`);
}

if (isMainThread) await main();
