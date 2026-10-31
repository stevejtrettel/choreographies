// Quick-and-dirty escape map for equal-mass free fall: bodies at rest at
// (−1/2, 0), (1/2, 0), (x, y). Each grid point (x, y) in the region
// x ≥ 0, y ≥ 0, (x + 1/2)² + y² ≤ 1 is colored by which body escapes
// (lighter = later), or gray when we can't trust the answer. See
// docs/plans/regularization.md for the measurements behind these choices.
//
//   node slop/escape-map.ts [spacing] [--no-verify] [--trust=1e-7]
//   node slop/escape-map.ts --render     (redraw from saved results, no integration)
//
// Writes output/escape-map.{json,png,html}. Runs on all cores (worker threads).

import { availableParallelism } from "node:os";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";

import { Dop853 } from "../src/integrate/dop853.ts";
import { nBodySystem } from "../src/model/nbody.ts";

// --- settings ---------------------------------------------------------------------------

const T_MAX = 100;          // give up (gray) if nothing has escaped by then
const R_TRUST_DEFAULT = 1e-7; // gray if two bodies ever come closer than this (--trust=…)
const TOL = 1e-10;          // main run
const TOL_VERIFY = 1e-12;   // second run; disagreement → gray

// --- classification ------------------------------------------------------------------------

const MASSES = [1, 1, 1];
const system = nBodySystem({ masses: MASSES });
const ode = system.odeSystem();

/** Body that has escaped (0, 1, 2), or −1. */
function escapedBody(y: Float64Array): number {
  for (let k = 0; k < 3; k++) {
    const i = (k + 1) % 3, j = (k + 2) % 3;
    const mi = MASSES[i]!, mj = MASSES[j]!, mk = MASSES[k]!, Mij = mi + mj;
    const cx = (mi * y[2 * i]! + mj * y[2 * j]!) / Mij, cy = (mi * y[2 * i + 1]! + mj * y[2 * j + 1]!) / Mij;
    const ux = (mi * y[6 + 2 * i]! + mj * y[6 + 2 * j]!) / Mij, uy = (mi * y[6 + 2 * i + 1]! + mj * y[6 + 2 * j + 1]!) / Mij;
    const Rx = y[2 * k]! - cx, Ry = y[2 * k + 1]! - cy, Vx = y[6 + 2 * k]! - ux, Vy = y[6 + 2 * k + 1]! - uy;
    const R = Math.hypot(Rx, Ry), rij = Math.hypot(y[2 * i]! - y[2 * j]!, y[2 * i + 1]! - y[2 * j + 1]!);
    if (R < 5 || R < 10 * rij || Rx * Vx + Ry * Vy <= 0) continue;           // far away and leaving
    const mu = (mk * Mij) / (mk + Mij);
    const Eout = 0.5 * mu * (Vx * Vx + Vy * Vy) - (mk * Mij) / R;          // hyperbolic relative to the pair
    const muij = (mi * mj) / Mij, vx = y[6 + 2 * i]! - y[6 + 2 * j]!, vy = y[6 + 2 * i + 1]! - y[6 + 2 * j + 1]!;
    const Epair = 0.5 * muij * (vx * vx + vy * vy) - (mi * mj) / rij;     // the pair stays bound
    if (Eout > 0 && Epair < 0) return k;
  }
  return -1;
}

interface Outcome { body: number; t: number; minR: number; failed: boolean }

function run(x: number, y: number, tol: number): Outcome {
  const y0 = Float64Array.of(-0.5, 0, 0.5, 0, x, y, 0, 0, 0, 0, 0, 0);
  system.toCenterOfMassFrame(y0, y0);
  const st = new Dop853(ode, { rtol: tol, atol: tol });
  st.reset(0, y0);
  let minR = Infinity, n = 0;
  while (st.t < T_MAX) {
    if (st.step(T_MAX) !== "ok") return { body: -1, t: st.t, minR, failed: true };
    const q = st.y;
    minR = Math.min(minR, Math.hypot(q[0]! - q[2]!, q[1]! - q[3]!), Math.hypot(q[0]! - q[4]!, q[1]! - q[5]!), Math.hypot(q[2]! - q[4]!, q[3]! - q[5]!));
    if (++n % 10 === 0) {
      const body = escapedBody(q);
      if (body >= 0) return { body, t: st.t, minR, failed: false };
    }
  }
  return { body: -1, t: st.t, minR, failed: false };
}

// Result codes: 0..2 = escaping body; 3 = too close; 4 = step size collapsed;
// 5 = no escape by T_MAX; 6 = tolerances disagree.
const TOO_CLOSE = 3, COLLAPSED = 4, NO_ESCAPE = 5, DISAGREE = 6;

function classify(x: number, y: number, verify: boolean, trust: number): { code: number; t: number } {
  const a = run(x, y, TOL);
  if (a.failed) return { code: COLLAPSED, t: a.t };
  if (a.minR < trust) return { code: TOO_CLOSE, t: a.t };
  if (a.body < 0) return { code: NO_ESCAPE, t: a.t };
  if (verify) {
    const b = run(x, y, TOL_VERIFY);
    if (b.body !== a.body) return { code: DISAGREE, t: a.t };
  }
  return { code: a.body, t: a.t };
}

const inRegion = (x: number, y: number) => x >= 0 && y >= 0 && (x + 0.5) ** 2 + y * y <= 1;

// --- worker ----------------------------------------------------------------------------------

if (!isMainThread) {
  const { points, verify, trust } = workerData as { points: [number, number, number][]; verify: boolean; trust: number };
  const out: [number, number, number][] = [];
  for (const [index, x, y] of points) {
    const { code, t } = classify(x, y, verify, trust);
    out.push([index, code, t]);
    if (out.length % 20 === 0) parentPort!.postMessage({ progress: 20 });
  }
  parentPort!.postMessage({ progress: out.length % 20, results: out });
}

// --- main ------------------------------------------------------------------------------------

interface MapData {
  spacing: number; cols: number; rows: number; verify: boolean; trust: number;
  tMax: number; tol: number; tolVerify: number; seconds: number;
  codes: number[]; times: number[];      // row-major, row 0 = y = 0; code −1 = outside the region
}

const OUT = new URL("../output/", import.meta.url);

async function compute(spacing: number, verify: boolean, trust: number): Promise<MapData> {
  const cols = Math.floor(0.5 / spacing) + 1, rows = Math.floor((Math.sqrt(3) / 2) / spacing) + 1;
  const points: [number, number, number][] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = c * spacing, y = r * spacing;
    if (inRegion(x, y)) points.push([r * cols + c, x, y]);
  }
  const workers = availableParallelism();
  console.log(`${points.length} points (spacing ${spacing}), ${workers} workers, verify ${verify ? `on (tol ${TOL} vs ${TOL_VERIFY})` : "off"}, gray below r = ${trust}`);

  const codes = new Array<number>(rows * cols).fill(-1), times = new Array<number>(rows * cols).fill(0);
  const start = performance.now();
  let done = 0, lastReport = start;
  // Interleave points across workers so each gets a mix of easy and hard ones.
  const chunks = Array.from({ length: workers }, (_, w) => points.filter((_, k) => k % workers === w));
  await Promise.all(chunks.map((chunk) => new Promise<void>((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { points: chunk, verify, trust } });
    worker.on("message", (m: { progress: number; results?: [number, number, number][] }) => {
      done += m.progress;
      const now = performance.now();
      if (now - lastReport > 5000) {
        lastReport = now;
        console.log(`  ${done}/${points.length} (${((now - start) / 1000).toFixed(0)} s)`);
      }
      if (m.results) {
        for (const [index, code, t] of m.results) { codes[index] = code; times[index] = Math.round(t * 1000) / 1000; }
        resolve();
      }
    });
    worker.on("error", reject);
  })));
  const seconds = (performance.now() - start) / 1000;
  console.log(`done in ${seconds.toFixed(1)} s (${((seconds * 1000 * workers) / points.length).toFixed(1)} ms per point per core)`);
  return { spacing, cols, rows, verify, trust, tMax: T_MAX, tol: TOL, tolVerify: TOL_VERIFY, seconds, codes, times };
}

// Colors by result code. Bodies: the demo colors (lighter = later escape).
// Grays: one shade per reason the point is undetermined.
const BODY = [[0x2a, 0x78, 0xd6], [0xeb, 0x68, 0x34], [0x1b, 0xaf, 0x7a]];
const GRAYS: Record<number, number[]> = {
  [COLLAPSED]: [0x45, 0x44, 0x3f],   // darkest
  [TOO_CLOSE]: [0x6f, 0x6e, 0x69],
  [DISAGREE]: [0xa3, 0xa1, 0x9b],
  [NO_ESCAPE]: [0xd4, 0xd2, 0xcb],   // lightest
};
const OUTSIDE = [0xff, 0xff, 0xff];
const hex = (rgb: number[]) => `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;

function render(data: MapData, name: string): void {
  const { spacing, cols, rows, codes, times } = data;
  const labels: [number, string][] = [
    [0, "mass 1 (starts at (−½, 0)) escapes"], [1, "mass 2 (starts at (½, 0)) escapes"], [2, "mass 3 (starts at (x, y)) escapes"],
    [DISAGREE, `undetermined: tolerances ${data.tol} and ${data.tolVerify} disagree`],
    [TOO_CLOSE, `undetermined: two bodies closer than ${data.trust}`],
    [COLLAPSED, "undetermined: step size collapsed (near-collision)"],
    [NO_ESCAPE, `undetermined: no escape by t = ${data.tMax}`],
  ];
  const total = codes.filter((c) => c >= 0).length;
  const counts = new Map(labels.map(([code]) => [code, codes.filter((c) => c === code).length]));
  for (const [code, label] of labels) {
    const n = counts.get(code)!;
    console.log(`  ${label.padEnd(58)} ${String(n).padStart(6)}  ${((100 * n) / total).toFixed(1)}%`);
  }

  // PNG: one block of SCALE×SCALE pixels per grid point, y up.
  const SCALE = Math.max(1, Math.round(600 / rows));
  const W = cols * SCALE, H = rows * SCALE;
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let py = 0; py < H; py++) {
    raw[py * (W * 3 + 1)] = 0; // PNG filter: none
    const r = rows - 1 - Math.floor(py / SCALE);
    for (let px = 0; px < W; px++) {
      const c = Math.floor(px / SCALE), code = codes[r * cols + c]!;
      let rgb: number[];
      if (code < 0) rgb = OUTSIDE;
      else if (code < 3) {
        // Lighter for later escapes: blend toward white, up to 60% by t = 50.
        const f = Math.min(0.6, (0.6 * Math.log1p(times[r * cols + c]!)) / Math.log1p(50));
        rgb = BODY[code]!.map((v) => Math.round(v + (255 - v) * f));
      } else rgb = GRAYS[code]!;
      raw.set(rgb, py * (W * 3 + 1) + 1 + px * 3);
    }
  }
  const pngFile = new URL(`${name}.png`, OUT);
  writeFileSync(pngFile, png(W, H, raw));

  // HTML viewer: the image with axes and a legend.
  const ML = 56, MB = 44, MT = 16, MR = 16;
  const X = (x: number) => ML + (x / spacing) * SCALE + SCALE / 2, Y = (y: number) => MT + H - ((y / spacing) * SCALE + SCALE / 2);
  let axes = "";
  for (let k = 0; k <= 5; k++) {
    const x = k / 10;
    axes += `<line x1="${X(x)}" y1="${MT + H}" x2="${X(x)}" y2="${MT + H + 5}" class="ax"/><text x="${X(x)}" y="${MT + H + 18}" text-anchor="middle">${x.toFixed(1)}</text>`;
  }
  for (let k = 0; k <= 8; k++) {
    const y = k / 10;
    axes += `<line x1="${ML - 5}" y1="${Y(y)}" x2="${ML}" y2="${Y(y)}" class="ax"/><text x="${ML - 8}" y="${Y(y) + 4}" text-anchor="end">${y.toFixed(1)}</text>`;
  }
  axes += `<text x="${ML + W / 2}" y="${MT + H + 36}" text-anchor="middle" class="lab">x (start of mass 3)</text>`;
  axes += `<text transform="translate(16 ${MT + H / 2}) rotate(-90)" text-anchor="middle" class="lab">y</text>`;
  const legend = labels.map(([code, label]) => {
    const color = code < 3 ? hex(BODY[code]!) : hex(GRAYS[code]!);
    const n = counts.get(code)!;
    return `<li><span class="sw" style="background:${color}"></span>${label} <span class="n">${n} (${((100 * n) / total).toFixed(1)}%)</span></li>`;
  }).join("\n");
  const html = `<!doctype html><meta charset="utf-8"><title>Free-fall escape map</title>
<style>
  body { font: 14px/1.4 system-ui, sans-serif; margin: 24px; color: #0b0b0b; background: #fcfcfb; display: flex; gap: 32px; align-items: flex-start; }
  svg text { font-size: 12px; fill: #52514e; } .lab { fill: #0b0b0b; } .ax { stroke: #898781; }
  h1 { font-size: 18px; margin: 0 0 8px; } p { color: #52514e; margin: 0 0 12px; max-width: 30em; }
  ul { list-style: none; padding: 0; margin: 0; } li { margin: 6px 0; display: flex; align-items: center; gap: 8px; }
  .sw { width: 16px; height: 16px; border-radius: 3px; flex: none; border: 1px solid rgba(0,0,0,0.1); } .n { color: #898781; }
</style>
<svg width="${ML + W + MR}" height="${MT + H + MB}">
  <image href="${name}.png" x="${ML}" y="${MT}" width="${W}" height="${H}" style="image-rendering: pixelated"/>
  ${axes}
</svg>
<div>
  <h1>Free-fall escape map</h1>
  <p>Equal masses at rest: mass 1 at (−½, 0), mass 2 at (½, 0), mass 3 at (x, y). Each square is one starting point (x, y) of mass 3, colored by which mass escapes alone; lighter = later escape (up to t ≈ 50).
  Grid spacing ${spacing}, ${total} points, ${data.seconds.toFixed(0)} s.${data.verify ? "" : " Not verified with a second tolerance."}</p>
  <ul>
${legend}
  </ul>
</div>`;
  const htmlFile = new URL(`${name}.html`, OUT);
  writeFileSync(htmlFile, html);
  console.log(`wrote ${pngFile.pathname} and ${htmlFile.pathname}`);
}

// --- minimal PNG encoder (RGB, 8 bits) ---------------------------------------------------------

function png(width: number, height: number, raw: Buffer): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff]! ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0; // 8-bit RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0)),
  ]);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const renderOnly = args.includes("--render");
  const spacing = Number(args.find((a) => !a.startsWith("--")) ?? 0.01);
  const verify = !args.includes("--no-verify");
  const trust = Number(args.find((a) => a.startsWith("--trust="))?.slice(8) ?? R_TRUST_DEFAULT);
  const name = `escape-map${verify ? "" : "-unverified"}`;
  mkdirSync(OUT, { recursive: true });

  let data: MapData;
  if (renderOnly) {
    // Re-render from the saved results (e.g. after changing colors): no integration.
    data = JSON.parse(readFileSync(new URL(`${name}.json`, OUT), "utf8")) as MapData;
  } else {
    data = await compute(spacing, verify, trust);
    writeFileSync(new URL(`${name}.json`, OUT), JSON.stringify(data));
  }
  render(data, name);
}

if (isMainThread) await main();
