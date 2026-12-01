// Stretch experiment: starts on one straight segment of the Lambert wedge, with the derivative of the
// start state along the segment.
//
//   node --experimental-strip-types slop/stretch/starts.ts [N = 2049]   → output/stretch/line.txt
//
// Segment: from (radius 0.3, angle −10°) to (radius 1.25, angle −50°) in the disk of radius √2.
// Each line: i  s  u  v  y0[12]  dy0/ds[12], s = arclength in disk units.
// dy0/ds is a central difference with step 1e-5; its error is estimated from a second step (2e-5).
// Pre-existing code used: ThreeBodyShape, brakeState, NBodySystem, lambertToShape (the map disk → start).

import { mkdirSync, writeFileSync } from "node:fs";

import { ThreeBodyShape } from "../../src/coords/shape.ts";
import { brakeState } from "../../src/ics/brake.ts";
import { NBodySystem } from "../../src/model/nbody.ts";
import { lambertToShape } from "../escape-sphere.ts";

const N = Number(process.argv[2] ?? 2049);
const MASSES = [1, 1, 1], ENERGY = -1;
const system = new NBodySystem({ masses: MASSES }), shape = new ThreeBodyShape(MASSES);
const deg = Math.PI / 180;
const A = [0.3 * Math.cos(-10 * deg), 0.3 * Math.sin(-10 * deg)], B = [1.25 * Math.cos(-50 * deg), 1.25 * Math.sin(-50 * deg)];
const L = Math.hypot(B[0]! - A[0]!, B[1]! - A[1]!), dir = [(B[0]! - A[0]!) / L, (B[1]! - A[1]!) / L];

function start(s: number): Float64Array {
  const y0 = new Float64Array(12);
  brakeState(system, shape, lambertToShape(A[0]! + s * dir[0]!, A[1]! + s * dir[1]!), ENERGY, y0);
  system.toCenterOfMassFrame(y0, y0);
  return y0;
}
const diff = (s: number, d: number) => { const p = start(s + d), m = start(s - d); return Array.from(p, (x, k) => (x - m[k]!) / (2 * d)); };

const lines: string[] = [];
let worst = 0;
for (let i = 0; i < N; i++) {
  const s = (L * i) / (N - 1), y0 = start(s), d1 = diff(s, 1e-5), d2 = diff(s, 2e-5);
  const scale = Math.max(...d1.map(Math.abs));
  for (let k = 0; k < 12; k++) worst = Math.max(worst, Math.abs(d1[k]! - d2[k]!) / scale);
  lines.push([i, s, A[0]! + s * dir[0]!, A[1]! + s * dir[1]!, ...y0, ...d1].join(" "));
}
mkdirSync(new URL("../../output/stretch/", import.meta.url), { recursive: true });
writeFileSync(new URL("../../output/stretch/line.txt", import.meta.url), lines.join("\n") + "\n");
console.log(`${N} starts, segment length ${L}, spacing ${L / (N - 1)}`);
console.log(`derivative: worst relative difference between steps 1e-5 and 2e-5: ${worst.toExponential(2)}`);
