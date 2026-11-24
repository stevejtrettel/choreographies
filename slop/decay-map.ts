// Decay-time maps of free fall with any masses (after Ivan Hristov's maps; see the
// email thread of 2026-11-19). Bodies A, B, C start at rest at (−½, 0), (½, 0) and
// (x, y); each start is integrated until one body escapes (the triple "decays") or
// until t = tmax. White = no escape by tmax: candidates for stability. In the
// white spot around a linearly stable periodic brake orbit, the starts that lie on
// KAM tori would be quasiperiodic brake orbits.
//
//   node slop/decay-map.ts --masses=3,4,2 [--all-perms] [--spacing=0.01]
//        [--window=x0,y0,x1,y1] [--tmax=100] [--tol=1e-11] [--plain] [--name=…]
//   node slop/decay-map.ts --render --name=…     (redraw from the saved results)
//   … --data=<file>   also save the results as data/decay/<file>.json, for examples/decay-island
//
// --masses     masses at A = (−½, 0), B = (½, 0), C = (x, y), in that order.
// --all-perms  one map for each of the six ways to place the masses (Ivan's
//              "permutations"), all over the same region.
// --window     a rectangle of starts; by default, the triangle x ≥ 0, y ≥ 0,
//              (x + ½)² + y² ≤ 1 (Anosova's region D, the Li–Liao triangle).
//              With a window, every grid point in it is computed.
// --tmax       in mean crossing times τ = M^{5/2} / (2|E|)^{3/2} (M = total mass).
//              We integrate at E = −M^{5/3}/2, where τ = 1.
// --plain      plain DOP853 instead of the switching Levi-Civita regularization.
//
// Escape: some body k is far from the other two (R > 3·size of the start and
// > 10 r_ij), moving away, with positive energy relative to the pair, and the
// pair is bound. Writes output/decay-map/<name>.{json,html} and one PNG per map.

import { availableParallelism } from "node:os";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";

import { Dop853 } from "../src/integrate/dop853.ts";
import type { Stepper } from "../src/integrate/types.ts";
import { freeFallStart } from "../src/ics/free-fall.ts";
import { NBodySystem } from "../src/model/nbody.ts";
import { RegularizedStepper } from "../src/regularize/switching.ts";
import { encodePng } from "./png.ts";

// --- settings --------------------------------------------------------------------------------

interface Settings {
  readonly tMax: number;      // in τ
  readonly tol: number;
  readonly regularize: boolean;
  readonly maxSteps: number;  // per start; more counts as a failure
}

// Outcome codes: 0, 1, 2 = body A, B, C escapes; SURVIVED = none by tmax; FAILED = the
// integrator stopped (step size collapsed, e.g. near a triple collision) or took too many steps.
const SURVIVED = 3, FAILED = 4;

// --- one start -------------------------------------------------------------------------------

/** Integrates free fall for one placement of the masses. */
class DecayRunner {
  private readonly system: NBodySystem;
  private readonly stepper: Stepper;
  private readonly energy: number;
  private readonly m: Float64Array;
  private readonly settings: Settings;

  constructor(masses: readonly number[], settings: Settings) {
    this.settings = settings;
    this.system = new NBodySystem({ masses });
    this.m = this.system.masses;
    const M = masses.reduce((a, b) => a + b, 0);
    this.energy = -(M ** (5 / 3)) / 2; // τ = M^{5/2} / (2|E|)^{3/2} = 1
    const { tol } = settings;
    this.stepper = settings.regularize
      ? new RegularizedStepper(this.system, { rtol: tol, atol: tol })
      : new Dop853(this.system, { rtol: tol, atol: tol });
  }

  run(x: number, y: number): { code: number; t: number } {
    if (Math.hypot(x - 0.5, y) < 1e-9 || Math.hypot(x + 0.5, y) < 1e-9) return { code: -1, t: 0 }; // starts at a collision
    const { y0 } = freeFallStart(this.system, x, y, this.energy);
    // Size of the start: its largest distance between two bodies.
    const size = Math.max(dist(y0, 0, 1), dist(y0, 0, 2), dist(y0, 1, 2));
    const st = this.stepper, { tMax, maxSteps } = this.settings;
    st.reset(0, y0);
    for (let n = 0; st.t < tMax; n++) {
      if (n > maxSteps || st.step(tMax) !== "ok") return { code: FAILED, t: st.t };
      const k = this.escapedBody(st.y, size);
      if (k >= 0) return { code: k, t: st.t };
    }
    return { code: SURVIVED, t: tMax };
  }

  /** The body that has escaped (0, 1, 2), or −1. State in the center-of-mass frame. */
  private escapedBody(y: Float64Array, size: number): number {
    const m = this.m;
    for (let k = 0; k < 3; k++) {
      const i = (k + 1) % 3, j = (k + 2) % 3;
      const mi = m[i]!, mj = m[j]!, mk = m[k]!, Mij = mi + mj;
      // Body k relative to the center of mass of the pair i, j.
      const Rx = y[2 * k]! - (mi * y[2 * i]! + mj * y[2 * j]!) / Mij, Ry = y[2 * k + 1]! - (mi * y[2 * i + 1]! + mj * y[2 * j + 1]!) / Mij;
      const R = Math.hypot(Rx, Ry), rij = dist(y, i, j);
      if (R < 3 * size || R < 10 * rij) continue;
      const Vx = y[6 + 2 * k]! - (mi * y[6 + 2 * i]! + mj * y[6 + 2 * j]!) / Mij, Vy = y[6 + 2 * k + 1]! - (mi * y[6 + 2 * i + 1]! + mj * y[6 + 2 * j + 1]!) / Mij;
      if (Rx * Vx + Ry * Vy <= 0) continue; // not moving away
      const mu = (mk * Mij) / (mk + Mij);
      const Eout = 0.5 * mu * (Vx * Vx + Vy * Vy) - (mk * Mij) / R;
      const vx = y[6 + 2 * i]! - y[6 + 2 * j]!, vy = y[6 + 2 * i + 1]! - y[6 + 2 * j + 1]!;
      const Epair = 0.5 * ((mi * mj) / Mij) * (vx * vx + vy * vy) - (mi * mj) / rij;
      if (Eout > 0 && Epair < 0) return k;
    }
    return -1;
  }
}

function dist(y: ArrayLike<number>, i: number, j: number): number {
  return Math.hypot(y[2 * j]! - y[2 * i]!, y[2 * j + 1]! - y[2 * i + 1]!);
}

// --- worker: takes batches of starts from the main thread until it gets null ------------------

type Task = [panel: number, index: number, x: number, y: number];
type Result = [panel: number, index: number, code: number, t: number];

if (!isMainThread) {
  const { placements, settings } = workerData as { placements: number[][]; settings: Settings };
  const runners = placements.map((masses) => new DecayRunner(masses, settings));
  parentPort!.on("message", (batch: Task[] | null) => {
    if (batch === null) process.exit(0);
    const results: Result[] = batch.map(([panel, index, x, y]) => {
      const { code, t } = runners[panel]!.run(x, y);
      return [panel, index, code, t];
    });
    parentPort!.postMessage(results);
  });
  parentPort!.postMessage([]); // ready
}

// --- main: the grid, the pool, the output ------------------------------------------------------

interface Panel {
  masses: number[];   // at A, B, C
  codes: number[];    // row-major, row 0 = y0; −1 = not computed (outside the triangle)
  times: number[];
}

interface MapData {
  name: string;
  window: [number, number, number, number] | null; // null: the triangle
  x0: number; y0: number; spacing: number; cols: number; rows: number;
  settings: Settings;
  seconds: number;
  panels: Panel[];
}

const OUT = new URL("../output/decay-map/", import.meta.url);
const BATCH = 8;

const inTriangle = (x: number, y: number) => x >= 0 && y >= 0 && (x + 0.5) ** 2 + y * y <= 1;

function permutations<T>(xs: readonly T[]): T[][] {
  if (xs.length <= 1) return [xs.slice()];
  return xs.flatMap((x, k) => permutations([...xs.slice(0, k), ...xs.slice(k + 1)]).map((rest) => [x, ...rest]));
}

async function compute(
  placements: number[][], window: MapData["window"], spacing: number, settings: Settings, name: string,
): Promise<MapData> {
  const [x0, y0, x1, y1] = window ?? [0, 0, 0.5, Math.sqrt(3) / 2];
  const cols = Math.round((x1 - x0) / spacing) + 1, rows = Math.round((y1 - y0) / spacing) + 1;
  const panels: Panel[] = placements.map((masses) => ({
    masses, codes: new Array<number>(rows * cols).fill(-1), times: new Array<number>(rows * cols).fill(0),
  }));
  // Interleave the panels so partial progress is spread over all of them.
  const tasks: Task[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = x0 + c * spacing, y = y0 + r * spacing;
    if (window === null && !inTriangle(x, y)) continue;
    for (let p = 0; p < panels.length; p++) tasks.push([p, r * cols + c, x, y]);
  }
  const workers = availableParallelism(), total = tasks.length;
  console.log(`${name}: ${total} starts (${panels.length} map${panels.length > 1 ? "s" : ""}, spacing ${spacing}), ` +
    `${workers} workers, tmax ${settings.tMax}τ, tol ${settings.tol}, ${settings.regularize ? "regularized" : "plain DOP853"}`);

  const start = performance.now();
  let done = 0, next = 0, lastReport = start;
  await Promise.all(Array.from({ length: workers }, () => new Promise<void>((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { placements, settings } });
    worker.on("message", (results: Result[]) => {
      for (const [p, index, code, t] of results) {
        panels[p]!.codes[index] = code;
        panels[p]!.times[index] = Math.round(t * 1e4) / 1e4;
      }
      done += results.length;
      const now = performance.now();
      if (now - lastReport > 5000) {
        lastReport = now;
        console.log(`  ${done}/${total} (${((now - start) / 1000).toFixed(0)} s)`);
      }
      worker.postMessage(next < total ? tasks.slice(next, (next += BATCH)) : null);
    });
    worker.on("error", reject);
    worker.on("exit", () => resolve());
  })));
  const seconds = (performance.now() - start) / 1000;
  console.log(`done in ${seconds.toFixed(1)} s (${((seconds * 1000 * workers) / total).toFixed(1)} ms per start per core)`);
  return { name, window, x0, y0, spacing, cols, rows, settings, seconds, panels };
}

// --- drawing -----------------------------------------------------------------------------------

type RGB = [number, number, number];
// Escapes: dark (early) to pale (late), on a log scale of t. Survivors white.
const RAMP: RGB[] = [[0x14, 0x16, 0x3d], [0x3a, 0x4f, 0xa8], [0x4a, 0xa3, 0xc4], [0xc6, 0xe8, 0xe2]];
const SURVIVOR: RGB = [0xff, 0xff, 0xff];
const FAILURE: RGB = [0xd6, 0x45, 0x2a];
const OUTSIDE: RGB = [0xe4, 0xe2, 0xdc];
const BODY: RGB[] = [[0x2a, 0x78, 0xd6], [0xeb, 0x68, 0x34], [0x1b, 0xaf, 0x7a]];

function ramp(f: number): RGB {
  const s = Math.min(1, Math.max(0, f)) * (RAMP.length - 1), k = Math.min(RAMP.length - 2, Math.floor(s)), u = s - k;
  return [0, 1, 2].map((c) => Math.round(RAMP[k]![c]! + u * (RAMP[k + 1]![c]! - RAMP[k]![c]!))) as RGB;
}

/** Color of one grid point, by decay time or by which body escapes. */
function colorOf(code: number, t: number, tMax: number, mode: "time" | "body"): RGB {
  if (code < 0) return OUTSIDE;
  if (code === SURVIVED) return SURVIVOR;
  if (code === FAILED) return FAILURE;
  const f = Math.log1p(t) / Math.log1p(tMax);
  if (mode === "time") return ramp(f);
  return BODY[code]!.map((v) => Math.round(v + (255 - v) * 0.75 * f)) as RGB;
}

function renderPng(data: MapData, panel: Panel, mode: "time" | "body", scale: number): Buffer {
  const { cols, rows } = data, W = cols * scale, H = rows * scale, rgb = new Uint8Array(W * H * 3);
  for (let py = 0; py < H; py++) {
    const r = rows - 1 - Math.floor(py / scale); // y up
    for (let px = 0; px < W; px++) {
      const i = r * cols + Math.floor(px / scale);
      rgb.set(colorOf(panel.codes[i]!, panel.times[i]!, data.settings.tMax, mode), (py * W + px) * 3);
    }
  }
  return encodePng(W, H, rgb);
}

/** About n round-numbered ticks in [lo, hi]. */
function ticks(lo: number, hi: number, n: number): number[] {
  const raw = (hi - lo) / n, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((k) => k * mag).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Math.round(v / step) * step);
  return out;
}

const hex = (c: RGB) => `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;

function render(data: MapData): void {
  mkdirSync(OUT, { recursive: true });
  const { name, cols, rows, spacing, x0, y0, settings } = data;
  const scale = Math.max(1, Math.round(360 / Math.max(rows, cols)));
  const W = cols * scale, H = rows * scale, ML = 48, MB = 36, MT = 8, MR = 12;
  const x1 = x0 + (cols - 1) * spacing, y1 = y0 + (rows - 1) * spacing;
  const X = (x: number) => ML + ((x - x0) / spacing + 0.5) * scale, Y = (y: number) => MT + H - ((y - y0) / spacing + 0.5) * scale;
  const digits = Math.max(0, -Math.floor(Math.log10(ticks(x0, x1, 4)[1]! - ticks(x0, x1, 4)[0]!)));
  let axes = "";
  for (const x of ticks(x0, x1, 4)) axes += `<line x1="${X(x)}" y1="${MT + H}" x2="${X(x)}" y2="${MT + H + 4}" class="ax"/><text x="${X(x)}" y="${MT + H + 16}" text-anchor="middle">${x.toFixed(digits)}</text>`;
  for (const y of ticks(y0, y1, 5)) axes += `<line x1="${ML - 4}" y1="${Y(y)}" x2="${ML}" y2="${Y(y)}" class="ax"/><text x="${ML - 7}" y="${Y(y) + 4}" text-anchor="end">${y.toFixed(digits)}</text>`;
  // The triangle's boundary, clipped to the image.
  const arc = Array.from({ length: 121 }, (_, k) => {
    const th = (Math.PI / 3) * (k / 120);
    return `${X(-0.5 + Math.cos(th))},${Y(Math.sin(th))}`;
  }).join(" ");
  const outline = `<g clip-path="url(#clip)" class="tri"><polyline points="${X(0)},${Y(Math.sqrt(3) / 2)} ${X(0)},${Y(0)} ${X(0.5)},${Y(0)}"/><polyline points="${arc}"/></g>`;

  const label = (m: number[]) => `A = ${m[0]}, B = ${m[1]}, C = ${m[2]}`;
  const figures = data.panels.map((panel, p) => {
    const files = (["time", "body"] as const).map((mode) => {
      const file = `${name}-${p}-${mode}.png`;
      writeFileSync(new URL(file, OUT), renderPng(data, panel, mode, scale));
      return file;
    });
    const survivors = panel.codes.filter((c) => c === SURVIVED).length, failures = panel.codes.filter((c) => c === FAILED).length;
    return `<figure data-panel="${p}">
  <figcaption>${label(panel.masses)} <span class="n">${survivors} survive, ${failures} failed</span></figcaption>
  <svg width="${ML + W + MR}" height="${MT + H + MB}">
    <defs><clipPath id="clip"><rect x="${ML}" y="${MT}" width="${W}" height="${H}"/></clipPath></defs>
    <image class="time" href="${files[0]}" x="${ML}" y="${MT}" width="${W}" height="${H}" style="image-rendering: pixelated"/>
    <image class="body" href="${files[1]}" x="${ML}" y="${MT}" width="${W}" height="${H}" style="image-rendering: pixelated"/>
    ${outline}${axes}
  </svg>
</figure>`;
  }).join("\n");

  const legendRamp = Array.from({ length: 6 }, (_, k) => hex(ramp(k / 5))).join(", ");
  const html = `<!doctype html><meta charset="utf-8"><title>Decay-time map ${name}</title>
<style>
  body { font: 14px/1.4 system-ui, sans-serif; margin: 24px; color: #0b0b0b; background: #f6f5f1; }
  h1 { font-size: 18px; margin: 0 0 6px; } p { color: #52514e; margin: 0 0 10px; max-width: 52em; }
  .maps { display: flex; flex-wrap: wrap; gap: 12px 20px; } figure { margin: 0; }
  figcaption { font-weight: 600; margin: 0 0 2px 48px; } .n { font-weight: 400; color: #898781; margin-left: 8px; }
  svg text { font-size: 11px; fill: #52514e; } .ax { stroke: #898781; } .tri polyline { fill: none; stroke: #0b0b0b; stroke-opacity: .35; }
  body.mode-time image.body, body.mode-body image.time { display: none; }
  #readout { position: sticky; top: 0; background: #f6f5f1; padding: 6px 0; font-variant-numeric: tabular-nums; min-height: 1.4em; }
  .key { display: flex; gap: 14px; align-items: center; flex-wrap: wrap; margin: 0 0 10px; color: #52514e; }
  .sw { display: inline-block; width: 14px; height: 14px; border-radius: 3px; vertical-align: -2px; border: 1px solid rgba(0,0,0,.15); margin-right: 4px; }
  .bar { display: inline-block; width: 120px; height: 12px; border-radius: 3px; vertical-align: -1px; margin: 0 4px; background: linear-gradient(90deg, ${legendRamp}); }
</style>
<body class="mode-time">
<h1>Decay-time map: free fall, ${data.panels.length === 1 ? label(data.panels[0]!.masses) : `masses ${data.panels[0]!.masses.join(", ")}, all placements`}</h1>
<p>Bodies A, B, C start at rest at (−½, 0), (½, 0) and (x, y). Each pixel is one start (x, y) of C, integrated until a body escapes or t = ${settings.tMax}τ
(τ = mean crossing time). ${settings.regularize ? "Integrated with switching Levi-Civita regularization" : "Plain DOP853, no regularization"}, tolerance ${settings.tol};
grid spacing ${spacing}; ${data.seconds.toFixed(0)} s. Hover for a start's outcome; click to copy its coordinates.</p>
<div class="key">
  <label><input type="radio" name="mode" value="time" checked> by decay time</label>
  <label><input type="radio" name="mode" value="body"> by escaping body</label>
  <span>early <span class="bar"></span> late escape (log t)</span>
  <span><span class="sw" style="background:${hex(SURVIVOR)}"></span>no escape by ${settings.tMax}τ</span>
  <span><span class="sw" style="background:${hex(FAILURE)}"></span>integrator stopped</span>
  <span class="bodykey">${BODY.map((c, k) => `<span class="sw" style="background:${hex(c)}"></span>${"ABC"[k]} escapes`).join(" ")}</span>
</div>
<div id="readout">&nbsp;</div>
<div class="maps">
${figures}
</div>
<script>
const D = ${JSON.stringify({ x0, y0, spacing, cols, rows, scale, ML, MT, tMax: settings.tMax, panels: data.panels })};
const readout = document.getElementById("readout");
for (const r of document.querySelectorAll("input[name=mode]")) r.onchange = () => { document.body.className = "mode-" + r.value; };
function at(fig, e) {
  const p = D.panels[+fig.dataset.panel], box = fig.querySelector("svg").getBoundingClientRect();
  const c = Math.floor((e.clientX - box.left - D.ML) / D.scale), r = D.rows - 1 - Math.floor((e.clientY - box.top - D.MT) / D.scale);
  if (c < 0 || c >= D.cols || r < 0 || r >= D.rows) return null;
  const i = r * D.cols + c, digits = Math.max(4, Math.ceil(-Math.log10(D.spacing)) + 1);
  return { p, x: (D.x0 + c * D.spacing).toFixed(digits), y: (D.y0 + r * D.spacing).toFixed(digits), code: p.codes[i], t: p.times[i] };
}
for (const fig of document.querySelectorAll("figure")) {
  fig.onmousemove = (e) => {
    const a = at(fig, e);
    if (!a) return;
    const what = a.code < 0 ? "not computed" : a.code === 3 ? "no escape by " + D.tMax + "τ" : a.code === 4 ? "integrator stopped at t = " + a.t.toFixed(2) + "τ"
      : "ABC"[a.code] + " (mass " + a.p.masses[a.code] + ") escapes at t = " + a.t.toFixed(2) + "τ";
    readout.textContent = "A = " + a.p.masses[0] + ", B = " + a.p.masses[1] + ", C = " + a.p.masses[2] + "   (x, y) = (" + a.x + ", " + a.y + "):  " + what;
  };
  fig.onclick = (e) => { const a = at(fig, e); if (a) navigator.clipboard?.writeText(a.x + "," + a.y); };
}
</script>`;
  writeFileSync(new URL(`${name}.html`, OUT), html);
  console.log(`wrote ${new URL(`${name}.html`, OUT).pathname}`);
  for (const panel of data.panels) {
    const n = panel.codes.filter((c) => c >= 0).length, s = panel.codes.filter((c) => c === SURVIVED).length, f = panel.codes.filter((c) => c === FAILED).length;
    console.log(`  ${label(panel.masses).padEnd(22)} ${s} of ${n} survive (${((100 * s) / n).toFixed(1)}%), ${f} failed`);
  }
}

// --- command line ------------------------------------------------------------------------------

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const opt = (key: string) => args.find((a) => a.startsWith(`--${key}=`))?.slice(key.length + 3);
  const flag = (key: string) => args.includes(`--${key}`);

  if (flag("render")) {
    const name = opt("name");
    if (!name) throw new Error("--render needs --name=…");
    render(JSON.parse(readFileSync(new URL(`${name}.json`, OUT), "utf8")) as MapData);
    return;
  }
  const masses = (opt("masses") ?? "1,1,1").split(",").map(Number);
  if (masses.length !== 3 || !masses.every((m) => m > 0)) throw new Error("--masses needs three positive numbers");
  const placements = flag("all-perms") ? permutations(masses) : [masses];
  const windowArg = opt("window")?.split(",").map(Number);
  if (windowArg && windowArg.length !== 4) throw new Error("--window=x0,y0,x1,y1");
  const window = (windowArg as MapData["window"]) ?? null;
  const spacing = Number(opt("spacing") ?? 0.01);
  const settings: Settings = {
    tMax: Number(opt("tmax") ?? 100),
    tol: Number(opt("tol") ?? 1e-11),
    regularize: !flag("plain"),
    maxSteps: Number(opt("max-steps") ?? 5e6),
  };
  const name = opt("name") ?? `decay-${masses.join("")}${flag("all-perms") ? "-perms" : ""}${window ? `-win${window.join("_")}` : ""}-h${spacing}-t${settings.tMax}`;
  const data = await compute(placements, window, spacing, settings, name);
  mkdirSync(OUT, { recursive: true });
  writeFileSync(new URL(`${name}.json`, OUT), JSON.stringify(data));
  const dataFile = opt("data");
  if (dataFile) {
    const dir = new URL("../data/decay/", import.meta.url);
    mkdirSync(dir, { recursive: true });
    writeFileSync(new URL(`${dataFile}.json`, dir), JSON.stringify(data));
    console.log(`saved data/decay/${dataFile}.json`);
  }
  render(data);
}

if (isMainThread) await main();
