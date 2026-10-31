// Syzygy census over the free-fall triangle: equal masses at rest at (−1/2, 0),
// (1/2, 0), (x, y), for (x, y) in x ≥ 0, y ≥ 0, (x + 1/2)² + y² ≤ 1 (all J = 0),
// each rescaled to the same energy E = −1 (positions multiplied by U, see
// NBodySystem.scaleToEnergy), so (x, y) only chooses the starting shape.
// For each point, record the syzygy word (middle bodies, 1-based) for as long
// as we trust it.
//
//   node slop/syzygy-census.ts [spacing] [--tmax=300] [--energy=-1]
//   node slop/syzygy-census.ts --render     (redraw from saved results)
//   node slop/syzygy-census.ts --point=x,y  (one start: print its trusted word and why it stops)
//   --first=N    stop each start once N syzygies are trusted ("complete"); outputs syzygy-census-firstN.*
//   --validate   also integrate at TOL_C (1e-14) and count trusted words it contradicts
//   --exclude=R  leave out starts within R of the vertex (1/2, 0), where body 3 starts
//                on top of body 2 and nearly every run fails (e.g. R = 0.2)
//
// Writes output/syzygy-census.{json,html} (+ two PNGs). Worker threads.
//
// Trust: each point is integrated twice, at tolerances TOL_A (1e-10) and TOL_B
// (1e-13), advanced together and compared every CHECK_DT. The difference
// estimates the error of the looser run (and over-estimates that of the tighter
// one, whose word we keep). We stop at the first of:
//   diverged    max |q_A − q_B| > DIVERGE · size (size = largest pair distance)
//   disagree    the two runs' syzygy words differ
//   doubtful    a syzygy whose middle body is decided by a distance gap
//               (longest − second-longest pair distance) under MARGIN × error
//   collision   closest approach under COLLIDE · size
//   escape      a body escapes for good (then the word is a binary's ijij… forever)
//   failed      the integrator gave up
//   time limit  t = T_MAX
// and keep the tighter run's syzygies before the stopping time.

import { availableParallelism } from "node:os";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";

import { SyzygyDetector, type Syzygy } from "../src/coords/syzygy.ts";
import { Dop853 } from "../src/integrate/dop853.ts";
import { NBodySystem } from "../src/model/nbody.ts";

// --- settings ---------------------------------------------------------------------------------

const TOL_A = 1e-10, TOL_B = 1e-13;
const CHECK_DT = 0.05;   // compare the two runs this often
// The word is what we trust, not the trajectory: errors may grow as long as no
// syzygy decision is in doubt. |q_A − q_B| bounds the error of the kept (tighter)
// run. DIVERGE caps it where the linear picture of error growth stops being
// believable; COLLIDE is where double precision itself gives out. (A first try
// with DIVERGE = 1e-6, MARGIN = 100, COLLIDE = 1e-4 stopped almost every start
// within t ≈ 4, at the first few close encounters.)
const DIVERGE = 1e-3;    // relative difference that ends trust
const MARGIN = 10;       // middle-body gap must exceed MARGIN × error estimate
const COLLIDE = 1e-7;    // relative closest approach that ends trust
let ENERGY = -1;         // every start is scaled to this energy (--energy=…)
let FIRST = Infinity;    // stop once this many syzygies are trusted (--first=…)
let VALIDATE = false;    // third run at TOL_C, used only to check (--validate)
const TOL_C = 1e-14;
let EXCLUDE = 0;         // radius left out around (1/2, 0) (--exclude=…)

const MASSES = [1, 1, 1];
const system = new NBodySystem({ masses: MASSES });

const REASONS = ["complete", "time limit", "escape", "diverged", "disagree", "doubtful", "collision", "failed"] as const;
type Reason = (typeof REASONS)[number];

// --- one run: a stepper with its syzygies and closest approach -------------------------------------

class Track {
  readonly stepper: Dop853;
  readonly detector = new SyzygyDetector();
  readonly syzygies: Syzygy[] = [];
  rMin = Infinity;
  failed = false;
  private readonly out = new Float64Array(12);

  constructor(y0: Float64Array, tol: number) {
    this.stepper = new Dop853(system, { rtol: tol, atol: tol });
    this.stepper.reset(0, y0);
    this.detector.begin(0, y0); // a brake start is never collinear (y > 0)
  }

  /** Step until the last step contains t; return the state at t (shared buffer). */
  advance(t: number): Float64Array {
    while (!this.failed && this.stepper.t < t) {
      if (this.stepper.step() !== "ok") { this.failed = true; break; }
      this.syzygies.push(...this.detector.scan(this.stepper));
      const q = this.stepper.y;
      this.rMin = Math.min(this.rMin, dist(q, 0, 1), dist(q, 0, 2), dist(q, 1, 2));
    }
    if (this.failed) this.out.set(this.stepper.y); else this.stepper.interpolate(t, this.out);
    return this.out;
  }
}

const dist = (q: Float64Array, i: number, j: number) => Math.hypot(q[2 * i]! - q[2 * j]!, q[2 * i + 1]! - q[2 * j + 1]!);
const size = (q: Float64Array) => Math.max(dist(q, 0, 1), dist(q, 0, 2), dist(q, 1, 2));

/** Gap between the longest and second-longest pair distance: how clearly the middle body is decided. */
function middleGap(q: Float64Array): number {
  const d = [dist(q, 0, 1), dist(q, 0, 2), dist(q, 1, 2)].sort((a, b) => b - a);
  return d[0]! - d[1]!;
}

/**
 * Body that has escaped for good (hyperbolic relative to a bound pair, far and
 * leaving), or −1. "Far" is relative to the starting size L0.
 */
function escapedBody(y: Float64Array, L0: number): number {
  for (let k = 0; k < 3; k++) {
    const i = (k + 1) % 3, j = (k + 2) % 3;
    const cx = (y[2 * i]! + y[2 * j]!) / 2, cy = (y[2 * i + 1]! + y[2 * j + 1]!) / 2;
    const ux = (y[6 + 2 * i]! + y[6 + 2 * j]!) / 2, uy = (y[6 + 2 * i + 1]! + y[6 + 2 * j + 1]!) / 2;
    const Rx = y[2 * k]! - cx, Ry = y[2 * k + 1]! - cy, Vx = y[6 + 2 * k]! - ux, Vy = y[6 + 2 * k + 1]! - uy;
    const R = Math.hypot(Rx, Ry), rij = dist(y, i, j);
    if (R < 5 * L0 || R < 10 * rij || Rx * Vx + Ry * Vy <= 0) continue;
    const mu = 2 / 3, Eout = 0.5 * mu * (Vx * Vx + Vy * Vy) - 2 / R; // equal masses: μ = m·2m/3m, m_k·M_ij = 2
    const vx = y[6 + 2 * i]! - y[6 + 2 * j]!, vy = y[6 + 2 * i + 1]! - y[6 + 2 * j + 1]!;
    const Epair = 0.25 * (vx * vx + vy * vy) - 1 / rij;
    if (Eout > 0 && Epair < 0) return k;
  }
  return -1;
}

interface Result {
  word: string; tTrust: number; reason: Reason; rMin: number;
  /** With --validate: letters of the word the TOL_C run reached, and whether they all agree. */
  check?: { letters: number; agree: boolean };
}

function census(x: number, y: number, tMax: number): Result {
  const y0 = Float64Array.of(-0.5, 0, 0.5, 0, x, y, 0, 0, 0, 0, 0, 0);
  system.toCenterOfMassFrame(y0, y0);
  system.scaleToEnergy(y0, ENERGY, y0);
  const L0 = size(y0);
  const A = new Track(y0, TOL_A), B = new Track(y0, TOL_B), C = VALIDATE ? new Track(y0, TOL_C) : null;
  let tTrust = tMax, reason: Reason = "time limit";
  let errPrev = 0, tPrev = 0, checked = 0; // B's syzygies before index `checked` have been vetted

  for (let t = CHECK_DT; ; t = Math.min(tMax, t + CHECK_DT)) {
    const a = A.advance(t), b = B.advance(t);
    C?.advance(t); // only checks; its failure stops nothing
    if (A.failed || B.failed) { tTrust = Math.min(A.stepper.t, B.stepper.t); reason = "failed"; break; }
    let err = 0;
    for (let k = 0; k < 6; k++) err = Math.max(err, Math.abs(a[k]! - b[k]!));
    const L = size(b);
    // Vet the syzygies up to t (each run's last step may reach past t, and may
    // already hold later ones: those wait for the next check), using the larger
    // error estimate of the two ends of (tPrev, t].
    let stop: { t: number; reason: Reason } | null = null;
    const nA = A.syzygies.filter((z) => z.t <= t).length, nB = B.syzygies.filter((z) => z.t <= t).length;
    for (; checked < Math.max(nA, nB) && stop === null; checked++) {
      const z = B.syzygies[checked], twin = A.syzygies[checked], e = Math.max(err, errPrev);
      // The letters must agree in order (crossing times may drift as errors grow; that doesn't change the word).
      if (z === undefined || twin === undefined || checked >= nA || checked >= nB || twin.middle !== z.middle) {
        stop = { t: Math.min(z?.t ?? Infinity, twin?.t ?? Infinity), reason: "disagree" };
      } else if (middleGap(z.y) < MARGIN * e) stop = { t: z.t, reason: "doubtful" };
    }
    if (stop !== null) { tTrust = stop.t; reason = stop.reason; break; }
    if (checked >= FIRST) { tTrust = B.syzygies[FIRST - 1]!.t; reason = "complete"; break; }
    if (err > DIVERGE * L) { tTrust = tPrev; reason = "diverged"; break; }
    if (B.rMin < COLLIDE * L) { tTrust = tPrev; reason = "collision"; break; }
    if (escapedBody(b, L0) >= 0) { tTrust = t; reason = "escape"; break; }
    if (t >= tMax) break;
    errPrev = err; tPrev = t;
  }
  // Keep the tighter run's syzygies strictly before the stopping time (all FIRST if complete).
  const kept = reason === "complete" ? B.syzygies.slice(0, FIRST) : B.syzygies.filter((z) => z.t < tTrust);
  const word = kept.map((z) => String(z.middle + 1)).join("");
  const result: Result = { word, tTrust: Math.round(tTrust * 1000) / 1000, reason, rMin: B.rMin };
  if (C !== null) {
    const cw = C.syzygies.map((z) => String(z.middle + 1)).join(""), n = Math.min(word.length, cw.length);
    result.check = { letters: n, agree: word.slice(0, n) === cw.slice(0, n) };
  }
  return result;
}

const inRegion = (x: number, y: number) => x >= 0 && y >= 0 && (x + 0.5) ** 2 + y * y <= 1;

// --- worker -----------------------------------------------------------------------------------

if (!isMainThread) {
  const { points, tMax, energy, first, validate } = workerData as { points: [number, number, number][]; tMax: number; energy: number; first: number | null; validate: boolean };
  ENERGY = energy; FIRST = first ?? Infinity; VALIDATE = validate;
  const out: [number, Result][] = [];
  for (const [index, x, y] of points) {
    out.push([index, census(x, y, tMax)]);
    if (out.length % 10 === 0) parentPort!.postMessage({ progress: 10 });
  }
  parentPort!.postMessage({ progress: out.length % 10, results: out });
}

// --- main -------------------------------------------------------------------------------------

interface CensusData {
  spacing: number; cols: number; rows: number; tMax: number; seconds: number;
  settings: { TOL_A: number; TOL_B: number; CHECK_DT: number; DIVERGE: number; MARGIN: number; COLLIDE: number; ENERGY: number; FIRST?: number | null; EXCLUDE?: number };
  /** Row-major, row 0 = y = 0; null outside the region. */
  results: (Result | null)[];
}

const OUT = new URL("../output/", import.meta.url);
let NAME = "syzygy-census";

async function compute(spacing: number, tMax: number): Promise<CensusData> {
  const cols = Math.floor(0.5 / spacing) + 1, rows = Math.floor((Math.sqrt(3) / 2) / spacing) + 1;
  const points: [number, number, number][] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = c * spacing, y = r * spacing;
    // y = 0 starts collinear: skip. Also the excluded disk around (1/2, 0).
    if (inRegion(x, y) && y > 0 && Math.hypot(x - 0.5, y) >= EXCLUDE) points.push([r * cols + c, x, y]);
  }
  const workers = availableParallelism();
  console.log(`${points.length} points (spacing ${spacing}), t ≤ ${tMax}, ${workers} workers`);
  const results = new Array<Result | null>(rows * cols).fill(null);
  const start = performance.now();
  let done = 0, lastReport = start;
  const chunks = Array.from({ length: workers }, (_, w) => points.filter((_, k) => k % workers === w));
  await Promise.all(chunks.map((chunk) => new Promise<void>((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { points: chunk, tMax, energy: ENERGY, first: Number.isFinite(FIRST) ? FIRST : null, validate: VALIDATE } });
    worker.on("message", (m: { progress: number; results?: [number, Result][] }) => {
      done += m.progress;
      const now = performance.now();
      if (now - lastReport > 5000) { lastReport = now; console.log(`  ${done}/${points.length} (${((now - start) / 1000).toFixed(0)} s)`); }
      if (m.results) { for (const [i, r] of m.results) results[i] = r; resolve(); }
    });
    worker.on("error", reject);
  })));
  const seconds = (performance.now() - start) / 1000;
  console.log(`done in ${seconds.toFixed(1)} s`);
  return { spacing, cols, rows, tMax, seconds, settings: { TOL_A, TOL_B, CHECK_DT, DIVERGE, MARGIN, COLLIDE, ENERGY, FIRST: Number.isFinite(FIRST) ? FIRST : null, EXCLUDE }, results };
}

// --- rendering --------------------------------------------------------------------------------

// Sequential blue ramp (reference palette) for the number of trusted syzygies;
// categorical slots for the stopping reasons.
const RAMP = ["#cde2fb", "#9ec5f4", "#6da7ec", "#3987e5", "#256abf", "#184f95", "#0d366b"];
const REASON_COLOR: Record<Reason, string> = {
  complete: "#4a3aa7", "time limit": "#2a78d6", escape: "#1baf7a", diverged: "#eb6834", disagree: "#e34948",
  doubtful: "#b8860b", collision: "#45443f", failed: "#898781",
};
const OUTSIDE = "#ffffff";
const rgb = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));

function render(data: CensusData): void {
  const { cols, rows, results, spacing } = data;
  const inside = results.filter((r): r is Result => r !== null);
  const maxCount = Math.max(1, ...inside.map((r) => r.word.length));
  const countColor = (n: number) => {
    const f = Math.log1p(n) / Math.log1p(maxCount), i = Math.min(RAMP.length - 1, Math.floor(f * RAMP.length));
    return RAMP[i]!;
  };
  const SCALE = Math.max(1, Math.round(420 / rows)), W = cols * SCALE, H = rows * SCALE;
  const image = (color: (r: Result) => string) => {
    const raw = Buffer.alloc((W * 3 + 1) * H);
    for (let py = 0; py < H; py++) {
      raw[py * (W * 3 + 1)] = 0;
      const row = rows - 1 - Math.floor(py / SCALE);
      for (let px = 0; px < W; px++) {
        const r = results[row * cols + Math.floor(px / SCALE)];
        raw.set(rgb(r ? color(r) : OUTSIDE), py * (W * 3 + 1) + 1 + px * 3);
      }
    }
    return png(W, H, raw);
  };
  writeFileSync(new URL(`${NAME}-count.png`, OUT), image((r) => countColor(r.word.length)));
  writeFileSync(new URL(`${NAME}-reason.png`, OUT), image((r) => REASON_COLOR[r.reason]));

  // Summary.
  const counts = REASONS.map((k) => [k, inside.filter((r) => r.reason === k).length] as const);
  console.log(`${inside.length} points; trusted syzygies: median ${median(inside.map((r) => r.word.length))}, max ${maxCount}`);
  for (const [k, n] of counts) console.log(`  stopped by ${k.padEnd(10)} ${String(n).padStart(6)}  ${((100 * n) / inside.length).toFixed(1)}%`);
  const firstWords = new Map<string, number>();
  for (const r of inside) { const w = r.word.slice(0, 4); firstWords.set(w, (firstWords.get(w) ?? 0) + 1); }
  console.log("  most common first 4 letters:", [...firstWords].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([w, n]) => `${w || "∅"}:${n}`).join("  "));
  const N = data.settings.FIRST;
  if (N) {
    const complete = inside.filter((r) => r.reason === "complete"), words = new Map<string, number>();
    for (const r of complete) words.set(r.word, (words.get(r.word) ?? 0) + 1);
    console.log(`  complete ${N}-letter words: ${complete.length} of ${inside.length} (${((100 * complete.length) / inside.length).toFixed(1)}%), ${words.size} distinct`);
    for (const [w, n] of [...words].sort((a, b) => b[1] - a[1]).slice(0, 10)) console.log(`    ${w}  ${n}`);
  }
  if (N) {
    // The full table of complete words, and of their beginnings, as TSV.
    const complete = inside.filter((r) => r.reason === "complete");
    const table = (len: number) => {
      const m = new Map<string, number>();
      for (const r of complete) { const w = r.word.slice(0, len); m.set(w, (m.get(w) ?? 0) + 1); }
      return [...m].sort((a, b) => b[1] - a[1]);
    };
    const lines = ["prefix length\tword\tstarts\tfraction of complete"];
    for (const len of [4, 6, 8, 10, N]) for (const [w, n] of table(len)) lines.push(`${len}\t${w}\t${n}\t${(n / complete.length).toFixed(5)}`);
    writeFileSync(new URL(`${NAME}-words.tsv`, OUT), lines.join("\n") + "\n");
    for (const len of [4, 6, 8, 10]) {
      const t = table(len);
      console.log(`  first ${len} letters: ${t.length} distinct; top: ${t.slice(0, 6).map(([w, n]) => `${w} ${(100 * n / complete.length).toFixed(1)}%`).join("  ")}`);
    }
    console.log(`  wrote output/${NAME}-words.tsv`);
  }
  const checked = inside.filter((r) => r.check !== undefined);
  if (checked.length > 0) {
    const bad = checked.filter((r) => !r.check!.agree), full = checked.filter((r) => r.check!.letters === r.word.length);
    console.log(`  validation at tolerance ${TOL_C}: ${bad.length} trusted words contradicted; ${full.length}/${checked.length} checked in full (the rest: the ${TOL_C} run failed first)`);
  }

  // HTML: both maps with a hover readout of (x, y), the trusted word, horizon and reason.
  const compact = results.map((r) => (r ? [r.word, r.tTrust, REASONS.indexOf(r.reason), Number(r.rMin.toPrecision(2))] : 0));
  const legendCount = RAMP.map((c, i) => `<span class="sw" style="background:${c}"></span>${i === 0 ? "few" : i === RAMP.length - 1 ? `${maxCount}` : ""}`).join("");
  const legendReason = counts.map(([k, n]) => `<li><span class="sw" style="background:${REASON_COLOR[k]}"></span>${k} <span class="n">${n}</span></li>`).join("");
  const html = `<!doctype html><meta charset="utf-8"><title>Syzygy census</title>
<style>
  body { font: 14px/1.4 system-ui, sans-serif; margin: 24px; color: #0b0b0b; background: #fcfcfb; }
  h1 { font-size: 18px; margin: 0 0 6px; } p { color: #52514e; margin: 0 0 14px; max-width: 60em; }
  .maps { display: flex; gap: 28px; flex-wrap: wrap; } figure { margin: 0; } figcaption { font-size: 13px; color: #52514e; margin: 6px 0; }
  img { image-rendering: pixelated; border: 1px solid #e1e0d9; cursor: crosshair; display: block; }
  ul { list-style: none; padding: 0; margin: 4px 0; } li { display: flex; gap: 6px; align-items: center; font-size: 13px; }
  .sw { display: inline-block; width: 14px; height: 14px; border-radius: 3px; margin-right: 2px; vertical-align: middle; } .n { color: #898781; }
  #readout { font: 13px/1.5 ui-monospace, monospace; margin-top: 14px; white-space: pre-wrap; word-break: break-all; max-width: 60em; min-height: 6em; }
</style>
<h1>Syzygy census: free fall, equal masses</h1>
<p>Bodies at rest at (−½, 0), (½, 0), (x, y), scaled to energy E = ${data.settings.ENERGY ?? "(unscaled)"}; each pixel is one start (x, y), spacing ${spacing}, t ≤ ${data.tMax}${data.settings.EXCLUDE ? `; starts within ${data.settings.EXCLUDE} of (½, 0) left out (white)` : ""}${data.settings.FIRST ? `; each run stops once ${data.settings.FIRST} syzygies are trusted` : ""}. The word is the sequence of middle bodies at syzygies, kept only while two integrations (tolerances ${TOL_A}, ${TOL_B}) agree to ${DIVERGE} relative, agree on the word, and each middle body is decided by more than ${MARGIN}× the error estimate; runs also stop at near-collisions (closest approach &lt; ${COLLIDE} × size) and escapes. Hover for the word.</p>
<div class="maps">
  <figure><img id="m1" src="${NAME}-count.png" width="${W}" height="${H}"><figcaption>Trusted syzygies (log scale): ${legendCount}</figcaption></figure>
  <figure><img id="m2" src="${NAME}-reason.png" width="${W}" height="${H}"><figcaption>Why the trusted part ends:</figcaption><ul>${legendReason}</ul></figure>
</div>
<div id="readout">Hover over a map.</div>
<script>
const D = ${JSON.stringify({ cols, rows, spacing, SCALE, reasons: REASONS })}, R = ${JSON.stringify(compact)};
const out = document.getElementById("readout");
for (const img of [document.getElementById("m1"), document.getElementById("m2")]) img.addEventListener("mousemove", (e) => {
  const b = img.getBoundingClientRect(), c = Math.floor((e.clientX - b.left) / D.SCALE), row = D.rows - 1 - Math.floor((e.clientY - b.top) / D.SCALE);
  const r = R[row * D.cols + c];
  const x = (c * D.spacing).toFixed(3), y = (row * D.spacing).toFixed(3);
  out.textContent = r ? "(x, y) = (" + x + ", " + y + ")   trusted to t = " + r[1] + "   stopped: " + D.reasons[r[2]] + "   closest approach " + r[3] + "\\n" + r[0].length + " syzygies: " + (r[0] || "(none)") : "(x, y) = (" + x + ", " + y + "): outside";
});
</script>`;
  writeFileSync(new URL(`${NAME}.html`, OUT), html);
  console.log(`wrote output/${NAME}.html`);
}

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)] ?? 0; };

// Minimal PNG encoder (RGB, 8 bits), as in escape-map.ts.
function png(width: number, height: number, raw: Buffer): Buffer {
  const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf: Buffer) => { let c = 0xffffffff; for (const b of buf) c = table[(c ^ b) & 0xff]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type: string, d: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(d.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), d]), c = Buffer.alloc(4); c.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  ENERGY = Number(args.find((a) => a.startsWith("--energy="))?.slice(9) ?? -1);
  const first = args.find((a) => a.startsWith("--first="));
  if (first !== undefined) { FIRST = Number(first.slice(8)); NAME = `syzygy-census-first${FIRST}`; }
  VALIDATE = args.includes("--validate");
  EXCLUDE = Number(args.find((a) => a.startsWith("--exclude="))?.slice(10) ?? 0);
  if (EXCLUDE > 0) NAME += `-excl${EXCLUDE}`;
  const point = args.find((a) => a.startsWith("--point="));
  if (point !== undefined) {
    const [x, y] = point.slice(8).split(",").map(Number) as [number, number];
    const tMax = Number(args.find((a) => a.startsWith("--tmax="))?.slice(7) ?? 300);
    const r = census(x, y, tMax);
    console.log(`(${x}, ${y}): trusted to t = ${r.tTrust}, stopped by ${r.reason}, closest approach ${r.rMin.toExponential(1)}\n${r.word.length} syzygies: ${r.word}`);
    return;
  }
  mkdirSync(OUT, { recursive: true });
  let data: CensusData;
  if (args.includes("--render")) {
    data = JSON.parse(readFileSync(new URL(`${NAME}.json`, OUT), "utf8")) as CensusData;
  } else {
    const spacing = Number(args.find((a) => !a.startsWith("--")) ?? 0.02);
    const tMax = Number(args.find((a) => a.startsWith("--tmax="))?.slice(7) ?? 300);
    data = await compute(spacing, tMax);
    writeFileSync(new URL(`${NAME}.json`, OUT), JSON.stringify(data));
  }
  render(data);
}

if (isMainThread) await main();
