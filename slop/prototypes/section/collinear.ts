// The İ = 0 section of the collinear 3–4–2 problem (NOTES.md §2). Run:
//   node slop/prototypes/section/collinear.ts [--from=0.04] [--to=0.11] [--n=36] [--returns=400]
// Starts: at rest on the axis, A = 3 at (−½, 0), B = 4 at (½, 0), C = 2 at (x, 0), energy
// E = −M^{5/3}/2 (times in crossing times). Every maximum of I (İ = 0, Ï < 0) is a point of the
// section, drawn as (s, ṡ): s = (q_C − q_A)/(q_B − q_A) ∈ (0, 1) the place of C between A and B,
// ṡ its rate. A start at rest is on the section with ṡ = 0.
// Writes output/section/collinear.{json,png}.

import { mkdirSync, writeFileSync } from "node:fs";
import { EventLocator, freeFallStart, NBodySystem, RegularizedStepper } from "../../../src/index.ts";
import { encodePng } from "../../png.ts";

const arg = (name: string, fallback: number) => {
  const a = process.argv.find((s) => s.startsWith(`--${name}=`));
  return a ? Number(a.slice(name.length + 3)) : fallback;
};
const from = arg("from", 0.04), to = arg("to", 0.11), n = arg("n", 36), returns = arg("returns", 400);

const masses = [3, 4, 2], M = 9, ENERGY = -(M ** (5 / 3)) / 2;
const system = new NBodySystem({ masses });
const PROGENITOR = { x: 0.07700356293284, period: 1.77894476749354 };

/** Section point (s, ṡ) of a state: A = body 0, B = body 1, C = body 2 (x components). */
function sectionPoint(y: Float64Array): [number, number] {
  const qA = y[0]!, qB = y[2]!, qC = y[4]!, vA = y[6]!, vB = y[8]!, vC = y[10]!;
  const r = qB - qA;
  return [(qC - qA) / r, ((vC - vA) * r - (qC - qA) * (vB - vA)) / (r * r)];
}

interface Orbit { x: number; points: [number, number][]; times: number[]; stopped: string }

/** The section points of the rest start (x, 0), up to `count` returns. */
function orbit(x: number, count: number): Orbit {
  const st = new RegularizedStepper(system, { rtol: 1e-12, atol: 1e-12 });
  const m = system.masses;
  // İ = 2 Σ m q·v; Ï = 4K − 2U (Lagrange–Jacobi).
  const Idot = (_: number, s: Float64Array) => { let d = 0; for (let i = 0; i < 3; i++) d += m[i]! * (s[2 * i]! * s[6 + 2 * i]! + s[2 * i + 1]! * s[6 + 2 * i + 1]!); return 2 * d; };
  const Iddot = (_: number, s: Float64Array) => 4 * system.kineticEnergy(s.subarray(6)) - 2 * system.forceFunction(s.subarray(0, 6));
  const events = new EventLocator({ g: Idot, slope: Iddot }, 12);
  const y0 = freeFallStart(system, x, 0, ENERGY).y0;
  const size0 = Math.abs(y0[2]! - y0[0]!);
  st.reset(0, y0);
  events.begin(0, st.y);
  const out: Orbit = { x, points: [sectionPoint(y0)], times: [0], stopped: "returns" };
  const tMax = 4 * count * PROGENITOR.period;
  while (out.points.length <= count) {
    if (st.t >= tMax) { out.stopped = "time"; break; }
    if (st.step(tMax) !== "ok") { out.stopped = "integrator"; break; }
    // Escape: the outer pair far apart compared with the start.
    if (Math.max(Math.abs(st.y[2]! - st.y[0]!), Math.abs(st.y[4]! - st.y[0]!), Math.abs(st.y[4]! - st.y[2]!)) > 20 * size0) { out.stopped = "escape"; break; }
    for (const c of events.scan(st)) {
      if (c.direction !== -1) continue; // a maximum of I
      out.points.push(sectionPoint(c.y));
      out.times.push(c.t);
    }
  }
  return out;
}

// The progenitor: how many maxima of I per period, and where?
const prog = orbit(PROGENITOR.x, 4);
console.log(`progenitor x = ${PROGENITOR.x}: maxima of I at t/τ0 = ${prog.times.map((t) => (t / PROGENITOR.period).toFixed(6)).join(", ")}`);
console.log(`  section points: ${prog.points.map(([s, v]) => `(${s.toFixed(8)}, ${v.toExponential(2)})`).join(" ")}`);

const t0 = performance.now();
const orbits: Orbit[] = [];
for (let i = 0; i < n; i++) {
  const x = from + ((to - from) * i) / (n - 1);
  const o = orbit(x, returns);
  orbits.push(o);
  console.log(`x = ${x.toFixed(5)}: ${o.points.length - 1} returns, stopped by ${o.stopped}`);
}
console.log(`${((performance.now() - t0) / 1000).toFixed(1)} s`);

const out = new URL("../../../output/section/", import.meta.url);
mkdirSync(out, { recursive: true });
writeFileSync(new URL("collinear.json", out), JSON.stringify({ masses, energy: ENERGY, from, to, n, returns, progenitor: prog, orbits }));

// Rotation number about the fixed point: the mean turn per return, in turns. Angles are measured
// with ṡ scaled to s by the spread of the orbit; the average turn doesn't depend on that choice
// as long as the curve goes around the fixed point.
const s0 = prog.points[0]![0];
function rotation(o: Orbit): number | null {
  if (o.stopped !== "returns" || o.points.length < 20) return null;
  const sd = Math.max(...o.points.map((p) => Math.abs(p[0] - s0))), vd = Math.max(...o.points.map((p) => Math.abs(p[1])));
  let total = 0, prev = Math.atan2(o.points[0]![1] / vd, (o.points[0]![0] - s0) / sd);
  for (const [s, v] of o.points.slice(1)) {
    const a = Math.atan2(v / vd, (s - s0) / sd);
    let d = a - prev;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    total += d; prev = a;
  }
  return total / (2 * Math.PI * (o.points.length - 1));
}
console.log("\nrotation numbers (turns per return) of the surviving starts:");
for (const o of orbits) {
  const r = rotation(o);
  if (r !== null) console.log(`  x = ${o.x.toFixed(5)} (|x − x0| = ${Math.abs(o.x - PROGENITOR.x).toFixed(5)}): ${r.toFixed(6)}`);
}

// Picture: s across, ṡ up, framed on the starts that survive all returns; each start its own hue
// (by x); the progenitor black. Escaping starts are drawn too, where they fall in the frame.
const W = 1400, H = 1000, pad = 40;
const kept = orbits.filter((o) => o.stopped === "returns").flatMap((o) => o.points);
const frame = kept.length ? kept : orbits.flatMap((o) => o.points);
let sMin = Math.min(...frame.map((p) => p[0])), sMax = Math.max(...frame.map((p) => p[0]));
const sMid = (sMin + sMax) / 2, sHalf = 0.55 * (sMax - sMin);
sMin = sMid - sHalf; sMax = sMid + sHalf;
const vAbs = 1.1 * Math.max(...frame.map((p) => Math.abs(p[1])));
console.log(`\nframe: s ∈ [${sMin.toFixed(4)}, ${sMax.toFixed(4)}], |ṡ| ≤ ${vAbs.toFixed(4)}`);
const rgb = new Uint8Array(W * H * 3).fill(255);
const px = (s: number) => Math.round(pad + ((s - sMin) / (sMax - sMin)) * (W - 2 * pad));
const py = (v: number) => Math.round(H / 2 - (v / vAbs) * (H / 2 - pad));
const dot = (s: number, v: number, c: number[], r = 0) => {
  const X = px(s), Y = py(v);
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const xx = X + dx, yy = Y + dy;
    if (xx >= 0 && xx < W && yy >= 0 && yy < H) rgb.set(c, 3 * (yy * W + xx));
  }
};
const hue = (f: number) => { // f ∈ [0, 1] → a color around the wheel (no yellow-on-white)
  const h = 0.75 * f * 6, k = (n: number) => (n + h) % 6;
  const ch = (n: number) => Math.round(220 * (1 - Math.max(0, Math.min(1, Math.min(k(n), 4 - k(n))))));
  return [ch(5), ch(3), ch(1)];
};
for (let X = 0; X < W; X++) rgb.set([210, 210, 210], 3 * ((H / 2) * W + X)); // ṡ = 0
orbits.forEach((o, i) => {
  const c = hue(i / Math.max(1, orbits.length - 1));
  for (const [s, v] of o.points) dot(s, v, c);
});
for (const [s, v] of prog.points) dot(s, v, [0, 0, 0], 3);
writeFileSync(new URL("collinear.png", out), encodePng(W, H, rgb));
console.log(`wrote output/section/collinear.{json,png}`);
