// The zero curves of H_k near a start: on a grid of starts, the sign of ẋ′ and of ẏ′ at the
// k-th return. Four colors for the four sign pairs; the borders are the curves ẋ′ = 0 (dark) and
// ẏ′ = 0 (white). They should cross at the orbit (black dot). Gray: the run stopped early.
//   node slop/prototypes/periodic-newton/curves.ts [--k=7] [--x=0.0773074666] [--y=0.0142902207] [--half=0.002] [--n=150]
// Writes output/periodic-newton/curves-k<k>.png.

import { mkdirSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { encodePng } from "../../png.ts";
import { H } from "./h.ts";

type Job = [i: number, x: number, y: number];

if (!isMainThread) {
  const { jobs, k } = workerData as { jobs: Job[]; k: number };
  parentPort!.postMessage(jobs.map(([i, x, y]) => {
    try { return [i, ...H(x, y, k, 1e-12)]; } catch { return [i, NaN, NaN]; }
  }));
} else {
  const arg = (name: string, d: number) => Number(process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? d);
  const k = arg("k", 7), cx = arg("x", 0.0773074666), cy = arg("y", 0.0142902207), half = arg("half", 0.002), n = arg("n", 150);
  const jobs: Job[] = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++)
    jobs.push([r * n + c, cx - half + (2 * half * (c + 0.5)) / n, cy + half - (2 * half * (r + 0.5)) / n]);

  const t0 = Date.now(), w = availableParallelism();
  const parts = await Promise.all(Array.from({ length: w }, (_, j) => new Promise<number[][]>((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { jobs: jobs.filter((_, q) => q % w === j), k } });
    worker.on("message", resolve); worker.on("error", reject);
  })));
  const dx = new Float64Array(n * n), dy = new Float64Array(n * n);
  for (const [i, a, b] of parts.flat()) { dx[i!] = a!; dy[i!] = b!; }

  // Colors by sign pair; borders where the sign flips between neighbors.
  const S = 4, W = n * S, rgb = new Uint8Array(W * W * 3);
  const fill = [[230, 159, 0], [86, 180, 233], [0, 158, 115], [204, 121, 167]]; // (+,+) (+,−) (−,+) (−,−)
  const sgn = (i: number, a: Float64Array) => a[i]! > 0;
  for (let py = 0; py < W; py++) for (let px = 0; px < W; px++) {
    const r = Math.floor(py / S), c = Math.floor(px / S), i = r * n + c;
    let col = Number.isNaN(dx[i]!) ? [150, 150, 150] : fill[(sgn(i, dx) ? 0 : 2) + (sgn(i, dy) ? 0 : 1)]!;
    const edgeR = py % S === S - 1 && r + 1 < n, edgeC = px % S === S - 1 && c + 1 < n;
    for (const [e, j] of [[edgeR, i + n], [edgeC, i + 1]] as const) {
      if (!e || Number.isNaN(dx[j]!) || Number.isNaN(dx[i]!)) continue;
      if (sgn(i, dy) !== sgn(j, dy)) col = [255, 255, 255];
      if (sgn(i, dx) !== sgn(j, dx)) col = [30, 30, 30];
    }
    rgb.set(col, (py * W + px) * 3);
  }
  // The orbit itself.
  const ox = ((cx - (cx - half)) / (2 * half)) * W, oy = ((cy + half - cy) / (2 * half)) * W;
  for (let py = 0; py < W; py++) for (let px = 0; px < W; px++)
    if ((px - ox) ** 2 + (py - oy) ** 2 < 25) rgb.set([0, 0, 0], (py * W + px) * 3);

  mkdirSync("output/periodic-newton", { recursive: true });
  const file = `output/periodic-newton/curves-k${k}.png`;
  writeFileSync(file, encodePng(W, W, rgb));
  const stopped = Array.from(dx).filter(Number.isNaN).length;
  console.log(`${file}: ${n}×${n} starts, window ±${half} around (${cx}, ${cy}), ${stopped} stopped, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
