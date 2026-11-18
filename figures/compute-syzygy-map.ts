// Compute the syzygy map for the figures: for a grid of free-fall starts in the
// Anosova domain, the collinear shape of each of the first K syzygies. Written to data/syzygy-map/ (format in its README).
//
//   node figures/compute-syzygy-map.ts [--spacing=0.001] [--syzygies=8] [--tol=1e-9]
//
// A syzygy is a collinear triangle. Three things describe its shape: which body
// is in the middle, which of the other two it is nearer to, and how near: the
// ratio ρ = (distance to the nearer) / (distance between the outer two), from
// 1/2 (midway: the Euler configuration) down to 0 (a binary collision). On the
// shape sphere that is a point of the equator. The census in data/census/ has
// only the first of the three, the word.
//
// The grid's starts are the cell centers ((i + ½) h, (j + ½) h) inside the
// domain. Each is integrated with DOP853 and Levi-Civita regularization of
// close pairs. The work is shared among the machine's cores (worker threads).

import { mkdirSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";

import { freeFallStart, NBodySystem, RegularizedStepper, SyzygyDetector } from "../src/index.ts";
import { inDomain, S } from "./lib/census.ts";
import { encodePng } from "./lib/png.ts";

/** log10 ρ is stored between these: ρ from 1e-8 to 1/2. */
const LOG_MIN = -8, LOG_MAX = Math.log10(0.5);

interface Job { readonly spacing: number; readonly K: number; readonly tol: number; readonly nx: number; readonly rows: readonly number[] }

/** What is kept per syzygy: the middle body and the nearer outer body (0, 1, 2), and log10 ρ. */
const FIELDS = 3;

/** The first K syzygies of the start (x, y) into out[at …]: [middle, nearer, log10 ρ] × K, NaN where none was found. */
function syzygies(system: NBodySystem, x: number, y: number, K: number, tol: number, out: Float32Array, at: number): void {
  const { y0 } = freeFallStart(system, x, y);
  const stepper = new RegularizedStepper(system, { rtol: tol, atol: tol }), detector = new SyzygyDetector();
  stepper.reset(0, y0);
  detector.begin(0, y0);
  let found = 0;
  for (let steps = 0; found < K && steps < 50_000 && stepper.t < 500; steps++) {
    if (stepper.step() !== "ok") break;
    for (const z of detector.scan(stepper)) {
      const m = z.middle, [a, b] = [0, 1, 2].filter((i) => i !== m) as [number, number];
      const d = (i: number) => Math.hypot(z.y[2 * i]! - z.y[2 * m]!, z.y[2 * i + 1]! - z.y[2 * m + 1]!);
      const da = d(a), db = d(b), o = at + FIELDS * found;
      out[o] = m; out[o + 1] = da <= db ? a : b; out[o + 2] = Math.log10(Math.min(da, db) / (da + db));
      if (++found === K) break;
    }
  }
}

if (!isMainThread) {
  // A worker: compute the rows it was given and send them back.
  const job = workerData as Job;
  const system = new NBodySystem({ masses: [1, 1, 1] });
  for (const j of job.rows) {
    const row = new Float32Array(job.nx * FIELDS * job.K).fill(Number.NaN);
    const y = (j + 0.5) * job.spacing;
    for (let i = 0; i < job.nx; i++) {
      const x = (i + 0.5) * job.spacing;
      if (inDomain(x, y)) syzygies(system, x, y, job.K, job.tol, row, i * FIELDS * job.K);
    }
    parentPort!.postMessage({ j, row }, [row.buffer]);
  }
} else {
  const option = (name: string, fallback: number): number => {
    const a = process.argv.find((s) => s.startsWith(`--${name}=`));
    return a ? Number(a.split("=")[1]) : fallback;
  };
  const spacing = option("spacing", 0.001), K = option("syzygies", 8), tol = option("tol", 1e-9);
  const nx = Math.round(0.5 / spacing), ny = Math.ceil(S / spacing);
  const data = new Float32Array(nx * ny * FIELDS * K).fill(Number.NaN);

  // Deal the rows out like cards, so every worker gets easy and hard ones.
  const workers = Math.max(1, availableParallelism());
  const started = performance.now();
  let rowsDone = 0;
  await Promise.all(Array.from({ length: workers }, (_, w) => new Promise<void>((resolve, reject) => {
    const rows = Array.from({ length: ny }, (_, j) => j).filter((j) => j % workers === w);
    const worker = new Worker(new URL(import.meta.url), { workerData: { spacing, K, tol, nx, rows } satisfies Job });
    worker.on("message", ({ j, row }: { j: number; row: Float32Array }) => {
      data.set(row, j * nx * FIELDS * K);
      if (++rowsDone % 100 === 0) console.log(`${rowsDone} / ${ny} rows, ${((performance.now() - started) / 1000).toFixed(0)} s`);
    });
    worker.on("error", reject);
    worker.on("exit", () => resolve());
  })));

  // One image per syzygy (row 0 is the top). Red: 0 where the start has no such
  // syzygy, else 1 + 3 · middle + nearer (bodies 0, 1, 2). Green and blue: log10 ρ
  // as a 16-bit number, green the high byte: 65535 · (log10 ρ − LOG_MIN) / (LOG_MAX − LOG_MIN).
  const dir = new URL("../data/syzygy-map/", import.meta.url);
  mkdirSync(dir, { recursive: true });
  let starts = 0;
  const reached = new Array<number>(K).fill(0);
  for (let k = 0; k < K; k++) {
    const pixels = new Uint8Array(3 * nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const at = (j * nx + i) * FIELDS * K + FIELDS * k, o = 3 * ((ny - 1 - j) * nx + i);
      if (k === 0 && inDomain((i + 0.5) * spacing, (j + 0.5) * spacing)) starts++;
      if (Number.isNaN(data[at]!)) continue;
      const level = Math.round(65535 * Math.min(1, Math.max(0, (data[at + 2]! - LOG_MIN) / (LOG_MAX - LOG_MIN))));
      pixels[o] = 1 + 3 * data[at]! + data[at + 1]!; pixels[o + 1] = level >> 8; pixels[o + 2] = level & 255;
      reached[k]!++;
    }
    writeFileSync(new URL(`syzygy-${k + 1}.png`, dir), encodePng({ width: nx, height: ny, channels: 3, data: pixels }));
  }
  const seconds = (performance.now() - started) / 1000;
  writeFileSync(new URL("meta.json", dir), JSON.stringify({ spacing, nx, ny, syzygies: K, tolerance: tol, logMin: LOG_MIN, logMax: LOG_MAX, starts, reached, computed: new Date().toISOString().slice(0, 10) }, null, 2) + "\n");
  console.log(`${starts} starts in ${seconds.toFixed(0)} s on ${workers} threads; starts that reached syzygy 1 … ${K}: ${reached.join(", ")}`);
}
