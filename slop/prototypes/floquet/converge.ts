// How much do T1, T2 move with the integrator tolerance? (NOTES.md §4.) Run: node slop/prototypes/floquet/converge.ts
import { readFileSync } from "node:fs";
import { freeFallStart, NBodySystem } from "../../../src/index.ts";
import { monodromyLemaitre, traceTest } from "./variational.ts";

const brake = JSON.parse(readFileSync(new URL("../../../output/brake-search/orbits.json", import.meta.url), "utf8"));
const system = new NBodySystem({ masses: [3, 4, 2] });
const cases = [
  { label: "progenitor", x: brake.progenitor.x, y: 0, period: brake.progenitor.tau },
  ...brake.orbits.filter((o: { k: number; x: number }) => o.k === 11 && Math.abs(o.x - 0.0778358286) < 1e-8).map((o: { x: number; y: number; period: number }) => ({ label: "k=11 mirror", ...o })),
];
for (const c of cases) {
  console.log(`${c.label} (${c.x}, ${c.y}), period ${c.period}`);
  for (const tol of [1e-11, 1e-12, 1e-13, 1e-14]) {
    const L = monodromyLemaitre(system, freeFallStart(system, c.x, c.y, brake.energy).y0, c.period, tol);
    const tt = traceTest(L.M, 4);
    console.log(`  tol ${tol}: T = ${tt.T?.map((t) => t.toFixed(10)).join(", ")}  ${tt.stable ? "stable" : "unstable"}  closure ${L.closure.toExponential(1)}`);
  }
}
