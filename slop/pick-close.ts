// Find free-fall starts with the closest binary encounters, using switching LC at 1e-13
// (cheap), up to t = 300 or a settled escape (R > 20 L0). Writes a starts CSV for
// slop/julia/horizon.jl: the closest 120 of 1500 random starts, 30 near the excluded
// disk around (1/2, 0), and 20 near the triple-collision corner (0, √3/2).
import { writeFileSync } from "node:fs";
import { NBodySystem } from "../src/model/nbody.ts";
import { RegularizedStepper } from "../src/regularize/switching.ts";

const system = new NBodySystem({ masses: [1, 1, 1] });
const dist = (q: Float64Array, i: number, j: number) => Math.hypot(q[2 * i]! - q[2 * j]!, q[2 * i + 1]! - q[2 * j + 1]!);
const size = (q: Float64Array) => Math.max(dist(q, 0, 1), dist(q, 0, 2), dist(q, 1, 2));
const inRegion = (x: number, y: number) => x >= 0 && y > 0 && (x + 0.5) ** 2 + y * y <= 1;

function rmin(x: number, y: number): { r: number; t: number } {
  const y0 = Float64Array.of(-0.5, 0, 0.5, 0, x, y, 0, 0, 0, 0, 0, 0);
  system.toCenterOfMassFrame(y0, y0);
  system.scaleToEnergy(y0, -1, y0);
  const L0 = size(y0);
  const st = new RegularizedStepper(system, { rtol: 1e-13, atol: 1e-13 });
  st.reset(0, y0);
  let best = Infinity, tBest = 0, n = 0;
  while (st.t < 300 && n++ < 2e5) {
    if (st.step() !== "ok") break;
    const q = st.y, r = Math.min(dist(q, 0, 1), dist(q, 0, 2), dist(q, 1, 2));
    if (r < best) { best = r; tBest = st.t; }
    if (size(q) > 40 * L0) break; // far apart: no more close encounters of interest
  }
  return { r: best, t: tBest };
}

let seed = 12345;
const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const random: [number, number][] = [];
while (random.length < 1500) {
  const x = 0.5 * rand(), y = (Math.sqrt(3) / 2) * rand();
  if (inRegion(x, y) && Math.hypot(x - 0.5, y) > 0.05) random.push([x, y]);
}
const t0 = performance.now();
const scored = random.map(([x, y]) => ({ x, y, ...rmin(x, y) }));
console.log(`scored ${scored.length} in ${((performance.now() - t0) / 1000).toFixed(0)} s`);
// Every score is kept, not only the closest ones.
writeFileSync("output/julia-check/close-scores-1500.csv", "x,y,rmin,tRmin\n" + scored.map((s) => [s.x, s.y, s.r, s.t].join(",")).join("\n") + "\n");
scored.sort((a, b) => a.r - b.r);
const close = scored.slice(0, 120);
console.log(`closest 120: rmin from ${close[0]!.r.toExponential(1)} to ${close[119]!.r.toExponential(1)}; median of all ${scored[750]!.r.toExponential(1)}`);

const disk: [number, number][] = [];
while (disk.length < 30) { // distance 0.01–0.05 from (1/2, 0)
  const d = 0.01 + 0.04 * rand(), a = Math.PI * rand();
  const x = 0.5 + d * Math.cos(a), y = d * Math.sin(a);
  if (inRegion(x, y)) disk.push([x, y]);
}
const corner: [number, number][] = [];
while (corner.length < 20) { // distance 0.005–0.05 from (0, √3/2)
  const d = 0.005 + 0.045 * rand(), a = -Math.PI / 2 * rand();
  const x = d * Math.cos(a), y = Math.sqrt(3) / 2 + d * Math.sin(a);
  if (inRegion(x, y)) corner.push([x, y]);
}
const lines = ["id,group,x,y,tDivPQ,tEscP,bodyP,bodyQ,bodyP14,jsRmin"];
let id = 0;
for (const s of close) lines.push([id++, "close", s.x, s.y, "", "", "", "", "", s.r.toExponential(2)].join(","));
for (const [x, y] of disk) lines.push([id++, "disk", x, y, "", "", "", "", "", ""].join(","));
for (const [x, y] of corner) lines.push([id++, "corner", x, y, "", "", "", "", "", ""].join(","));
writeFileSync("output/julia-check/close-starts.csv", lines.join("\n") + "\n");
console.log(`wrote ${lines.length - 1} starts`);
