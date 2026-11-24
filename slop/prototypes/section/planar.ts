// The İ = 0 section of the planar 3–4–2 problem near the progenitor (NOTES.md §4). Run:
//   node slop/prototypes/section/planar.ts [--starts=x,y;x,y;…] [--returns=3000] [--name=planar]
// Starts at rest: A = 3 at (−½, 0), B = 4 at (½, 0), C = 2 at (x, y), E = −M^{5/3}/2.
// Section: maxima of I (İ = 0, Ï < 0). Coordinates: the shape z = x′ + i y′ = −½ + (q_C − q_A)/(q_B − q_A)
// (complex; the start's own (x, y) at a rest) and its rate ż. Collinear: y′ = ẏ′ = 0, x′ = s − ½.
// Three panels: (x′, ẋ′) in-line projection; (y′, ẏ′) transverse projection; (x′, ẋ′) at the
// returns where y′ is at a local maximum (a double section: closed curves on a torus).
// Writes output/section/<name>.{json,png}.

import { mkdirSync, writeFileSync } from "node:fs";
import { EventLocator, freeFallStart, NBodySystem, RegularizedStepper } from "../../../src/index.ts";
import { encodePng } from "../../png.ts";

const opt = (name: string) => process.argv.find((s) => s.startsWith(`--${name}=`))?.slice(name.length + 3);
const returns = Number(opt("returns") ?? 3000), name = opt("name") ?? "planar";
const DEFAULT = "0.077,0.005;0.077,0.02;0.071,0.005;0.071,0.012;0.083,0.005;0.081,0.016;0.075,0.028";
const starts = (opt("starts") ?? DEFAULT).split(";").map((p) => p.split(",").map(Number) as [number, number]);

const masses = [3, 4, 2], ENERGY = -(9 ** (5 / 3)) / 2, TAU0 = 1.77894476749354, X0 = 0.07700356293284;
const system = new NBodySystem({ masses });

/** (x′, y′, ẋ′, ẏ′): the shape z = −½ + (q_C − q_A)/(q_B − q_A) and ż. */
function shape(y: Float64Array): [number, number, number, number] {
  const ux = y[2]! - y[0]!, uy = y[3]! - y[1]!, wx = y[4]! - y[0]!, wy = y[5]! - y[1]!;
  const dux = y[8]! - y[6]!, duy = y[9]! - y[7]!, dwx = y[10]! - y[6]!, dwy = y[11]! - y[7]!;
  const n = ux * ux + uy * uy;
  // w/u and d/dt (w/u) = (ẇ u − w u̇)/u²
  const zx = (wx * ux + wy * uy) / n, zy = (wy * ux - wx * uy) / n;
  const nx = dwx * ux - dwy * uy - (wx * dux - wy * duy), ny = dwx * uy + dwy * ux - (wx * duy + wy * dux);
  const u2x = ux * ux - uy * uy, u2y = 2 * ux * uy, m2 = u2x * u2x + u2y * u2y;
  return [-0.5 + zx, zy, (nx * u2x + ny * u2y) / m2, (ny * u2x - nx * u2y) / m2];
}

interface Run { x: number; y: number; points: [number, number, number, number][]; stopped: string; seconds: number }

function run(x: number, y: number): Run {
  const t0 = performance.now();
  const st = new RegularizedStepper(system, { rtol: 1e-12, atol: 1e-12 }), m = system.masses;
  const Idot = (_: number, s: Float64Array) => { let d = 0; for (let i = 0; i < 3; i++) d += m[i]! * (s[2 * i]! * s[6 + 2 * i]! + s[2 * i + 1]! * s[6 + 2 * i + 1]!); return 2 * d; };
  const Iddot = (_: number, s: Float64Array) => 4 * system.kineticEnergy(s.subarray(6)) - 2 * system.forceFunction(s.subarray(0, 6));
  const events = new EventLocator({ g: Idot, slope: Iddot }, 12);
  const y0 = freeFallStart(system, x, y, ENERGY).y0;
  const size0 = Math.hypot(y0[2]! - y0[0]!, y0[3]! - y0[1]!);
  st.reset(0, y0);
  events.begin(0, st.y);
  const out: Run = { x, y, points: [shape(y0)], stopped: "returns", seconds: 0 };
  const tMax = 4 * returns * TAU0;
  while (out.points.length <= returns) {
    if (st.t >= tMax) { out.stopped = "time"; break; }
    if (st.step(tMax) !== "ok") { out.stopped = "integrator"; break; }
    const q = st.y, far = Math.max(Math.hypot(q[2]! - q[0]!, q[3]! - q[1]!), Math.hypot(q[4]! - q[0]!, q[5]! - q[1]!), Math.hypot(q[4]! - q[2]!, q[5]! - q[3]!));
    if (far > 20 * size0) { out.stopped = "escape"; break; }
    for (const c of events.scan(st)) if (c.direction === -1) out.points.push(shape(c.y));
  }
  out.seconds = (performance.now() - t0) / 1000;
  return out;
}

/** Mean turn per return (in turns) of the points (a, b) about (a0, 0), axes scaled by their spread. */
function rotation(pts: [number, number][], a0: number): number {
  const sa = Math.max(...pts.map((p) => Math.abs(p[0] - a0))) || 1, sb = Math.max(...pts.map((p) => Math.abs(p[1]))) || 1;
  let total = 0, prev = Math.atan2(pts[0]![1] / sb, (pts[0]![0] - a0) / sa);
  for (const [a, b] of pts.slice(1)) {
    const ang = Math.atan2(b / sb, (a - a0) / sa);
    let d = ang - prev;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    total += d; prev = ang;
  }
  return Math.abs(total / (2 * Math.PI * (pts.length - 1)));
}

// Ivan's periodic orbits (floquet/ivan-342.json), drawn on top as big black marks: H1 dots, H2 squares.
const IVAN = [
  { name: "H1", x: 0.07730746661203507705, y: 0.01429022067121528296, shape: "dot" },
  { name: "H2", x: 0.08554112710844177483, y: 0.00271129733943843144, shape: "square" },
];
const ivanRuns = process.argv.includes("--no-ivan") ? [] : IVAN.map((h) => ({ ...h, run: run(h.x, h.y) }));

const runs: Run[] = [];
for (const [x, y] of starts) {
  const r = run(x, y);
  runs.push(r);
  const P = r.points;
  const nuIn = rotation(P.map((p) => [p[0], p[2]]), X0), nuTr = rotation(P.map((p) => [p[1], p[3]]), 0);
  const yMax = Math.max(...P.map((p) => Math.abs(p[1])));
  console.log(`(${x}, ${y}): ${P.length - 1} returns (${r.stopped}, ${r.seconds.toFixed(1)} s); rotation numbers in-line ${nuIn.toFixed(6)}, transverse ${nuTr.toFixed(6)}; max |y′| ${yMax.toFixed(4)}`);
}

const outDir = new URL("../../../output/section/", import.meta.url);
mkdirSync(outDir, { recursive: true });
writeFileSync(new URL(`${name}.json`, outDir), JSON.stringify({ masses, energy: ENERGY, returns, runs }));

// Three panels.
const PW = 700, H = 700, pad = 30, W = 3 * PW;
const rgb = new Uint8Array(W * H * 3).fill(255);
const palette = [[31, 119, 180], [214, 39, 40], [44, 160, 44], [148, 103, 189], [255, 127, 14], [23, 190, 207], [140, 86, 75], [227, 119, 194]];
function panel(k: number, pick: (r: Run) => [number, number][], centerA: number) {
  // Framed on the starts that survive (an escape would stretch the frame); escapes drawn where they fit.
  const kept = runs.filter((r) => r.stopped === "returns");
  const all = [...(kept.length ? kept : runs), ...ivanRuns.map((h) => ({ ...h.run, points: h.run.points.slice(0, 40) }))].flatMap(pick);
  if (!all.length) return;
  const ra = 1.1 * Math.max(...all.map((p) => Math.abs(p[0] - centerA))), rb = 1.1 * Math.max(...all.map((p) => Math.abs(p[1])));
  const X = (a: number) => Math.round(k * PW + pad + ((a - centerA + ra) / (2 * ra)) * (PW - 2 * pad));
  const Y = (b: number) => Math.round(pad + ((rb - b) / (2 * rb)) * (H - 2 * pad));
  for (let i = 0; i < PW; i++) rgb.set([215, 215, 215], 3 * ((H >> 1) * W + k * PW + i));
  for (let j = 0; j < H; j++) rgb.set([215, 215, 215], 3 * (j * W + X(centerA)));
  for (let j = 0; j < H; j++) rgb.set([120, 120, 120], 3 * (j * W + k * PW)); // panel border
  runs.forEach((r, i) => {
    const c = palette[i % palette.length]!;
    for (const [a, b] of pick(r)) {
      const xx = X(a), yy = Y(b);
      if (xx > k * PW && xx < (k + 1) * PW && yy >= 0 && yy < H) rgb.set(c, 3 * (yy * W + xx));
    }
  });
  for (const h of ivanRuns) {
    // A periodic orbit: one period of section points is enough (H1: 14, H2: 16).
    for (const [a, b] of pick({ ...h.run, points: h.run.points.slice(0, 40) })) {
      const X0p = X(a), Y0p = Y(b);
      for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
        if (h.shape === "dot" && dx * dx + dy * dy > 20) continue;
        const xx = X0p + dx, yy = Y0p + dy;
        if (xx > k * PW && xx < (k + 1) * PW && yy >= 0 && yy < H) rgb.set([0, 0, 0], 3 * (yy * W + xx));
      }
    }
  }
  console.log(`panel ${k + 1}: a ∈ ${centerA.toFixed(4)} ± ${ra.toExponential(2)}, b ∈ ± ${rb.toExponential(2)}`);
}
const xc = X0; // the progenitor's x′ (rest at A = −½, B = ½ means x′ = x)
panel(0, (r) => r.points.map((p) => [p[0], p[2]]), xc);
panel(1, (r) => r.points.map((p) => [p[1], p[3]]), 0);
// Double section: returns where y′ is a local maximum (y′ > 0) of the sequence.
panel(2, (r) => r.points.filter((p, i, P) => i > 0 && i < P.length - 1 && p[1] > 0 && p[1] >= P[i - 1]![1] && p[1] >= P[i + 1]![1]).map((p) => [p[0], p[2]]), xc);
writeFileSync(new URL(`${name}.png`, outDir), encodePng(W, H, rgb));
console.log(`wrote output/section/${name}.{json,png}`);
