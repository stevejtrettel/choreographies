// Checks before the survey (NOTES.md §2). Run: node slop/prototypes/eight-section/check.ts
//   1. E and H3 from Simó's data: passages per period, closure of the state and of the 𝒞 point.
//   2. Timing: Simó's sample points at 30 000 passages (his full run length).

import { PASSAGES_PER_MAP, SIMO, SIMO_DATA, sectionCoords, sectionRun, startState, system } from "./core.ts";
import { EventLocator, RegularizedStepper, signedArea, signedAreaRate } from "../../../src/index.ts";

const e = (v: number) => v.toExponential(2);

for (const [name, o] of Object.entries(SIMO)) {
  const y0 = startState(o.x, o.y);
  const st = new RegularizedStepper(system, { rtol: 1e-13, atol: 1e-13 });
  const ev = new EventLocator({ g: (_, s) => signedArea(s), slope: (_, s) => signedAreaRate(s) }, 12);
  st.reset(0, y0);
  ev.begin(0, st.y);
  let passages = 0, sixth: number[] | null = null;
  while (st.t < o.period) {
    st.step(o.period);
    for (const c of ev.scan(st)) if (++passages === PASSAGES_PER_MAP) sixth = sectionCoords(c.y);
  }
  const H = system.energy(y0.subarray(0, 6), y0.subarray(6));
  const dState = Math.max(...st.y.map((v, i) => Math.abs(v - y0[i]!)));
  const p0 = sectionCoords(y0);
  const dSec = sixth ? Math.max(...sixth.map((v, i) => Math.abs(v - p0[i]!))) : NaN;
  console.log(`${name}: a = ${y0[2]!.toFixed(10)}, h = ${H.toFixed(15)}; ${passages} passages in one period (the last at t = T, counted if found)`);
  console.log(`   |y(T) − y(0)| = ${e(dState)},  |6th 𝒞 point − start| = ${e(dSec)}   start 𝒞 = (${p0.map((v) => v.toFixed(6)).join(", ")})`);
}

console.log("\ntiming, 30 000 passages (tol 1e-12):");
if (!process.argv.includes("--no-timing")) for (const d of [{ x: SIMO.E.x, y: SIMO.E.y }, ...SIMO_DATA]) {
  const r = sectionRun(d.x, d.y, 30000);
  console.log(`  (${d.x.toFixed(4)}, ${d.y.toFixed(4)}): ${r.passages} passages, ${r.stopped}, closest ${r.closest.toFixed(3)}, ${r.seconds.toFixed(1)} s`);
}
