// Escape map of free fall on a grid, with the trust rule of the horizon test
// (docs/plans/escape-census.md; slop/escape-horizon.ts). Each pixel is a start
// (x, y): equal masses at rest at (−1/2, 0), (1/2, 0), (x, y), centre-of-mass
// frame, energy −1. It is colored by the mass that escapes, in the demo colors
// (viz/theme.ts), or gray when we can't trust the answer.
//
// Trust: two runs, switching Levi-Civita at 1e-13 (P) and 1e-14 (P14), advanced
// together. The escape is trusted when both runs' snapshot escape tests
// (census-core's escapedBody) name the same body before the runs differ by more
// than DIVERGE × size. In the horizon test, every escape trusted this way was
// confirmed by double-double (10/10), and no snapshot escape ever came back
// (0/1,435). P vs P14 flagged divergence as well as P vs Lemaître, at 1/30 the cost.
//
//   node --experimental-strip-types slop/escape-grid.ts [spacing=0.005] [--tmax=1000]
//   node --experimental-strip-types slop/escape-grid.ts --render [spacing]
//
// Writes output/escape-grid/<spacing>.{json,png,html}.

import { availableParallelism } from "node:os";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";

import { NBodySystem } from "../src/model/nbody.ts";
import { RegularizedStepper } from "../src/regularize/switching.ts";

const CHECK_DT = 0.05;
const DIVERGE = 1e-3;
const MAX_STEPS = 2e6;
const MAX_SECONDS = 30;

const system = new NBodySystem({ masses: [1, 1, 1] });
const dist = (q: Float64Array, i: number, j: number) => Math.hypot(q[2 * i]! - q[2 * j]!, q[2 * i + 1]! - q[2 * j + 1]!);
const size = (q: Float64Array) => Math.max(dist(q, 0, 1), dist(q, 0, 2), dist(q, 1, 2));
const inRegion = (x: number, y: number) => x >= 0 && y > 0 && (x + 0.5) ** 2 + y * y <= 1;

/** census-core's snapshot test (equal masses): escaping body 0..2, or −1. */
function escapedBody(y: Float64Array, L0: number): number {
  for (let k = 0; k < 3; k++) {
    const i = (k + 1) % 3, j = (k + 2) % 3;
    const cx = (y[2 * i]! + y[2 * j]!) / 2, cy = (y[2 * i + 1]! + y[2 * j + 1]!) / 2;
    const ux = (y[6 + 2 * i]! + y[6 + 2 * j]!) / 2, uy = (y[6 + 2 * i + 1]! + y[6 + 2 * j + 1]!) / 2;
    const Rx = y[2 * k]! - cx, Ry = y[2 * k + 1]! - cy, Vx = y[6 + 2 * k]! - ux, Vy = y[6 + 2 * k + 1]! - uy;
    const R = Math.hypot(Rx, Ry), rij = dist(y, i, j);
    if (R < 5 * L0 || R < 10 * rij || Rx * Vx + Ry * Vy <= 0) continue;
    const Eout = 0.5 * (2 / 3) * (Vx * Vx + Vy * Vy) - 2 / R;
    const vx = y[6 + 2 * i]! - y[6 + 2 * j]!, vy = y[6 + 2 * i + 1]! - y[6 + 2 * j + 1]!;
    const Epair = 0.25 * (vx * vx + vy * vy) - 1 / rij;
    if (Eout > 0 && Epair < 0) return k;
  }
  return -1;
}

// Result codes: 0..2 = escaping mass (trusted); then the reasons for gray.
const DIVERGED = 3, DISAGREE = 4, FAILED = 5, NO_ESCAPE = 6;

function classify(x: number, y: number, tMax: number): { code: number; t: number } {
  const y0 = Float64Array.of(-0.5, 0, 0.5, 0, x, y, 0, 0, 0, 0, 0, 0);
  system.toCenterOfMassFrame(y0, y0);
  system.scaleToEnergy(y0, -1, y0);
  const L0 = size(y0);
  const deadline = performance.now() + 1000 * MAX_SECONDS;
  const runs = [1e-13, 1e-14].map((tol) => {
    const s = new RegularizedStepper(system, { rtol: tol, atol: tol });
    s.reset(0, y0);
    return { s, out: new Float64Array(12), body: -1, steps: 0 };
  });
  for (let t = CHECK_DT; t <= tMax; t += CHECK_DT) {
    for (const r of runs) {
      while (r.s.t < t) {
        if (r.s.step() !== "ok" || ++r.steps > MAX_STEPS) return { code: FAILED, t };
        if ((r.steps & 255) === 0 && performance.now() > deadline) return { code: FAILED, t };
      }
      r.s.interpolate(t, r.out);
      if (r.body < 0) r.body = escapedBody(r.out, L0);
    }
    const [a, b] = runs as [(typeof runs)[0], (typeof runs)[0]];
    let e = 0;
    for (let k = 0; k < 6; k++) e = Math.max(e, Math.abs(a.out[k]! - b.out[k]!));
    if (a.body >= 0 && b.body >= 0) return { code: a.body === b.body ? a.body : DISAGREE, t };
    if (e > DIVERGE * size(b.out)) return { code: DIVERGED, t };
  }
  return { code: NO_ESCAPE, t: tMax };
}

// --- worker ------------------------------------------------------------------------------------

if (!isMainThread) {
  const { points, tMax } = workerData as { points: [number, number, number][]; tMax: number };
  const out: [number, number, number][] = [];
  for (const [index, x, y] of points) {
    const { code, t } = classify(x, y, tMax);
    out.push([index, code, t]);
    if (out.length % 50 === 0) parentPort!.postMessage({ progress: 50 });
  }
  parentPort!.postMessage({ progress: out.length % 50, results: out });
}

// --- main --------------------------------------------------------------------------------------

interface MapData { spacing: number; cols: number; rows: number; tMax: number; seconds: number; codes: number[]; times: number[] }
const OUT = new URL("../output/escape-grid/", import.meta.url);

async function compute(spacing: number, tMax: number): Promise<MapData> {
  const cols = Math.floor(0.5 / spacing) + 1, rows = Math.floor((Math.sqrt(3) / 2) / spacing) + 1;
  const points: [number, number, number][] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    // Cell centers, so no start sits on the boundary y = 0 or x = 0.
    const x = (c + 0.5) * spacing, y = (r + 0.5) * spacing;
    if (inRegion(x, y)) points.push([r * cols + c, x, y]);
  }
  const workers = Math.max(1, availableParallelism() - 2);
  console.log(`${points.length} starts (spacing ${spacing}), ${workers} workers, t ≤ ${tMax}`);
  const codes = new Array<number>(rows * cols).fill(-1), times = new Array<number>(rows * cols).fill(0);
  const start = performance.now();
  let done = 0, last = start;
  // Shuffle, so each worker gets a mix of easy and hard starts.
  const shuffled = [...points].sort((a, b) => ((a[0] * 2654435761) % 1000) - ((b[0] * 2654435761) % 1000));
  await Promise.all(Array.from({ length: workers }, (_, w) => new Promise<void>((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { points: shuffled.filter((_, k) => k % workers === w), tMax } });
    worker.on("message", (m: { progress: number; results?: [number, number, number][] }) => {
      done += m.progress;
      const now = performance.now();
      if (now - last > 10000) { last = now; console.log(`  ${done}/${points.length} (${((now - start) / 1000).toFixed(0)} s)`); }
      if (m.results) {
        for (const [index, code, t] of m.results) { codes[index] = code; times[index] = Math.round(t * 100) / 100; }
        resolve();
      }
    });
    worker.on("error", reject);
  })));
  const seconds = (performance.now() - start) / 1000;
  console.log(`done in ${seconds.toFixed(0)} s`);
  return { spacing, cols, rows, tMax, seconds, codes, times };
}

const BODY = [[0x2a, 0x78, 0xd6], [0xeb, 0x68, 0x34], [0x1b, 0xaf, 0x7a]]; // viz/theme.ts
const GRAYS: Record<number, number[]> = {
  [FAILED]: [0x45, 0x44, 0x3f], [DIVERGED]: [0x8a, 0x88, 0x82], [DISAGREE]: [0x6f, 0x6e, 0x69], [NO_ESCAPE]: [0xc4, 0xc2, 0xbb],
};
const OUTSIDE = [0xfc, 0xfc, 0xfb];
const hex = (rgb: number[]) => `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;

function render(data: MapData, name: string): void {
  const { spacing, cols, rows, codes } = data;
  const labels: [number, string][] = [
    [0, "mass 1 escapes (starts at (−½, 0))"], [1, "mass 2 escapes (starts at (½, 0))"], [2, "mass 3 escapes (starts at (x, y))"],
    [DIVERGED, "gray: runs diverged before an escape (chaos)"], [DISAGREE, "gray: runs name different masses"],
    [FAILED, "gray: integrator failed or too slow"], [NO_ESCAPE, `gray: no escape by t = ${data.tMax}`],
  ];
  const total = codes.filter((c) => c >= 0).length;
  const counts = new Map(labels.map(([code]) => [code, codes.filter((c) => c === code).length]));
  for (const [code, label] of labels) console.log(`  ${label.padEnd(50)} ${String(counts.get(code)).padStart(7)}  ${((100 * counts.get(code)!) / total).toFixed(1)}%`);

  const SCALE = Math.max(1, Math.round(700 / rows)), W = cols * SCALE, H = rows * SCALE;
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let py = 0; py < H; py++) {
    const r = rows - 1 - Math.floor(py / SCALE);
    for (let px = 0; px < W; px++) {
      const code = codes[r * cols + Math.floor(px / SCALE)]!;
      raw.set(code < 0 ? OUTSIDE : code < 3 ? BODY[code]! : GRAYS[code]!, py * (W * 3 + 1) + 1 + px * 3);
    }
  }
  writeFileSync(new URL(`${name}.png`, OUT), png(W, H, raw));

  const ML = 56, MB = 44, MT = 16, MR = 16;
  const X = (x: number) => ML + (x / spacing) * SCALE, Y = (y: number) => MT + H - (y / spacing) * SCALE;
  let axes = "";
  for (let k = 0; k <= 5; k++) axes += `<line x1="${X(k / 10)}" y1="${MT + H}" x2="${X(k / 10)}" y2="${MT + H + 5}" class="ax"/><text x="${X(k / 10)}" y="${MT + H + 18}" text-anchor="middle">${(k / 10).toFixed(1)}</text>`;
  for (let k = 0; k <= 8; k++) axes += `<line x1="${ML - 5}" y1="${Y(k / 10)}" x2="${ML}" y2="${Y(k / 10)}" class="ax"/><text x="${ML - 8}" y="${Y(k / 10) + 4}" text-anchor="end">${(k / 10).toFixed(1)}</text>`;
  axes += `<text x="${ML + W / 2}" y="${MT + H + 36}" text-anchor="middle" class="lab">x (start of mass 3)</text><text transform="translate(16 ${MT + H / 2}) rotate(-90)" text-anchor="middle" class="lab">y</text>`;
  const legend = labels.map(([code, label]) => `<li><span class="sw" style="background:${hex(code < 3 ? BODY[code]! : GRAYS[code]!)}"></span>${label} <span class="n">${((100 * counts.get(code)!) / total).toFixed(1)}%</span></li>`).join("\n");
  writeFileSync(new URL(`${name}.html`, OUT), `<!doctype html><meta charset="utf-8"><title>Free-fall escape map</title>
<style>
  body { font: 14px/1.4 system-ui, sans-serif; margin: 24px; color: #0b0b0b; background: #fcfcfb; display: flex; flex-wrap: wrap; gap: 32px; align-items: flex-start; }
  svg text { font-size: 12px; fill: #52514e; } .lab { fill: #0b0b0b; } .ax { stroke: #898781; }
  h1 { font-size: 18px; margin: 0 0 8px; } p { color: #52514e; margin: 0 0 12px; max-width: 32em; }
  ul { list-style: none; padding: 0; margin: 0; } li { margin: 6px 0; display: flex; align-items: center; gap: 8px; }
  .sw { width: 16px; height: 16px; border-radius: 3px; flex: none; border: 1px solid rgba(0,0,0,0.1); } .n { color: #898781; }
</style>
<svg width="${ML + W + MR}" height="${MT + H + MB}"><image href="${name}.png" x="${ML}" y="${MT}" width="${W}" height="${H}" style="image-rendering: pixelated"/>${axes}</svg>
<div><h1>Free-fall escape map</h1>
<p>Equal masses at rest: mass 1 at (−½, 0), mass 2 at (½, 0), mass 3 at (x, y). Each pixel is a start (x, y), colored by the mass that escapes for good.
Two runs (switching Levi-Civita at 1e-13 and 1e-14) must name the same mass before they diverge; otherwise gray.
Spacing ${spacing}, ${total} starts, ${data.seconds.toFixed(0)} s.</p>
<ul>${legend}</ul></div>`);
  console.log(`wrote output/escape-grid/${name}.{json,png,html}`);
}

function png(width: number, height: number, raw: Buffer): Buffer {
  const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf: Buffer) => { let c = 0xffffffff; for (const b of buf) c = table[(c ^ b) & 0xff]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]), c = Buffer.alloc(4); c.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, c]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const spacing = Number(args.find((a) => !a.startsWith("--")) ?? 0.005);
  const tMax = Number(args.find((a) => a.startsWith("--tmax="))?.slice(7) ?? 1000);
  const name = String(spacing);
  mkdirSync(OUT, { recursive: true });
  const data = args.includes("--render")
    ? (JSON.parse(readFileSync(new URL(`${name}.json`, OUT), "utf8")) as MapData)
    : await compute(spacing, tMax);
  if (!args.includes("--render")) writeFileSync(new URL(`${name}.json`, OUT), JSON.stringify(data));
  render(data, name);
}

if (isMainThread) await main();
