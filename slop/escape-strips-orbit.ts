// Escape strips: follow single starts and report body k's energy relative to the other two over time.
//
//   node --experimental-strip-types slop/escape-strips-orbit.ts k,l [k,l ...] [--body=1] [--tmax=1000]
//
// (k, l): fractional 1024-grid coordinates (slop/escape-wedge.ts wedgeUV). Prints, for the chosen body
// (1-based), the outer energy E = ½μ|V|² − m_k M/R relative to the pair at a few times, its farthest distance,
// and the smallest kinetic energy after t = 1 (≈ 0 would mean a return to rest).

import { ThreeBodyShape } from "../src/coords/shape.ts";
import { brakeState } from "../src/ics/brake.ts";
import { NBodySystem } from "../src/model/nbody.ts";
import { RegularizedStepper } from "../src/regularize/switching.ts";
import { lambertToShape } from "./escape-sphere.ts";
import { wedgeUV } from "./escape-wedge.ts";

const args = process.argv.slice(2), opt = (n: string) => args.find((a) => a.startsWith(`--${n}=`))?.split("=")[1];
const body = Number(opt("body") ?? 1) - 1, tmax = Number(opt("tmax") ?? 1000);
const M = [1, 1, 1], system = new NBodySystem({ masses: M }), shape = new ThreeBodyShape(M);
for (const a of args.filter((x) => !x.startsWith("--"))) {
  const [k, l] = a.split(",").map(Number) as [number, number];
  const y0 = new Float64Array(12);
  brakeState(system, shape, lambertToShape(...wedgeUV(k, l)), -1, y0);
  system.toCenterOfMassFrame(y0, y0);
  const st = new RegularizedStepper(system, { rtol: 1e-14, atol: 1e-14 });
  st.reset(0, y0);
  const y = new Float64Array(12), i = (body + 1) % 3, j = (body + 2) % 3;
  const outer = () => {
    const cx = (y[2 * i]! + y[2 * j]!) / 2, cy = (y[2 * i + 1]! + y[2 * j + 1]!) / 2, ux = (y[6 + 2 * i]! + y[6 + 2 * j]!) / 2, uy = (y[6 + 2 * i + 1]! + y[6 + 2 * j + 1]!) / 2;
    const Rx = y[2 * body]! - cx, Ry = y[2 * body + 1]! - cy, Vx = y[6 + 2 * body]! - ux, Vy = y[6 + 2 * body + 1]! - uy, R = Math.hypot(Rx, Ry);
    return { R, E: 0.5 * (2 / 3) * (Vx * Vx + Vy * Vy) - 2 / R };   // equal masses: μ = 2/3, m_k M = 2
  };
  let Rmax = 0, tR = 0, Tmin = Infinity, tT = 0;
  const marks: string[] = [];
  const at = [50, 100, 120, 150, 200, 400, 700, tmax];
  for (let t = 0.5; t <= tmax + 1e-9; t += 0.5) {
    while (st.t < t) if (st.step() !== "ok") throw new Error(`step failed at ${st.t}`);
    st.interpolate(t, y);
    const o = outer();
    if (o.R > Rmax) { Rmax = o.R; tR = t; }
    let T = 0; for (let c = 6; c < 12; c++) T += 0.5 * y[c]! ** 2;
    if (t > 1 && T < Tmin) { Tmin = T; tT = t; }
    if (at.some((m) => Math.abs(m - t) < 1e-9)) marks.push(`t ${t}: R ${o.R.toFixed(2)} E ${o.E.toExponential(3)}`);
  }
  console.log(`(${k}, ${l}) body ${body + 1}: farthest R ${Rmax.toFixed(1)} at t ${tR}; min kinetic energy after t = 1: ${Tmin.toExponential(2)} at t ${tT}`);
  console.log("   " + marks.join(" | "));
}
