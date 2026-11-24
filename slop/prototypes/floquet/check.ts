// Checks of the Floquet prototype (NOTES.md §3). Run: node slop/prototypes/floquet/check.ts [1 2 3 4]
//   1. figure-eight: both methods vs Hristov 2022's stability angles
//   2. Li–Liao F1 (1, 0.8, 0.8) (no close passes): Cartesian vs Lemaître
//   3. the 3–4–2 progenitor (Lemaître only: it has a collision)
//   4. the brake orbits of output/brake-search/orbits.json

import { readFileSync } from "node:fs";
import { freeFallStart, initialState, NBodySystem, refineBrakeOrbit, type InitialConditionSet } from "../../../src/index.ts";
import { monodromyCartesian, monodromyLemaitre, traceTest, type Matrix, type TraceTest } from "./variational.ts";

const which = new Set(process.argv.slice(2).map(Number));
const run = (k: number) => which.size === 0 || which.has(k);
const load = (f: string) => JSON.parse(readFileSync(new URL(`../../../${f}`, import.meta.url), "utf8"));

function show(label: string, tt: TraceTest, extra: string): void {
  const T = tt.T ? tt.T.map((t) => t.toFixed(12)).join(", ") : "complex (Krein quartet)";
  const verdict = tt.stable ? `STABLE  ν = ${tt.nu!.map((v) => v.toFixed(12)).join(", ")}` : `unstable  |λ|max = ${tt.growth ? tt.growth.map((g) => g.toExponential(3)).join(", ") : "—"}`;
  console.log(`  ${label.padEnd(10)} T = ${T}\n             ${verdict}\n             ${extra}`);
}

function both(system: NBodySystem, y0: Float64Array, T: number, cartesian: boolean): { lem: TraceTest; cart?: TraceTest } {
  const t0 = performance.now();
  const L = monodromyLemaitre(system, y0, T);
  const lem = traceTest(L.M, 4);
  show("Lemaître", lem, `closure ${L.closure.toExponential(1)}, flow check ${L.flowCheck.toExponential(1)}, ${L.decks} deck maps (lift #${L.deckIndex}), ${(performance.now() - t0).toFixed(0)} ms`);
  if (!cartesian) return { lem };
  const t1 = performance.now();
  const C = monodromyCartesian(system, y0, T);
  const cart = traceTest(C.M, 8);
  show("Cartesian", cart, `closure ${C.closure.toExponential(1)}, flow check ${C.flowCheck.toExponential(1)}, symplectic defect ${symplecticDefect(C.M, system).toExponential(1)}, ${(performance.now() - t1).toFixed(0)} ms`);
  return { lem, cart };
}

/** max |Mᵀ Ω M − Ω| for Ω = [[0, m], [−m, 0]] (the form Σ m_i dq_i ∧ dv_i). */
function symplecticDefect(M: Matrix, system: NBodySystem): number {
  const n = M.length, d = n / 2, mass = (k: number) => system.masses[Math.floor((k % d) / 2)]!;
  const W = (r: number, c: number) => (r < d && c === r + d ? mass(r) : r >= d && c === r - d ? -mass(c) : 0);
  let worst = 0;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    let s = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const w = W(i, j); if (w) s += M[i]![r]! * w * M[j]![c]!; }
    worst = Math.max(worst, Math.abs(s - W(r, c)));
  }
  return worst;
}

if (run(1)) {
  console.log("1. Figure-eight (Hristov 2022: ν1 = 0.298092529004750, ν2 = 0.008422724708131)");
  const set = load("data/ics/figure-eight.json") as InitialConditionSet, ic = set.orbits[0]!;
  const { masses, y0 } = initialState(set, ic), system = new NBodySystem({ masses });
  system.toCenterOfMassFrame(y0, y0);
  both(system, y0, Number((ic as { period: string }).period), true);
}

if (run(2)) {
  console.log("\n2. Li–Liao F1 (1, 0.8, 0.8), refined; no close passes (closest 0.10)");
  const set = load("data/ics/li-liao-2018-free-fall.json") as InitialConditionSet;
  const ic = set.orbits.find((o) => o.name === "F1 (1, 0.8, 0.8)")!;
  const { masses, y0: raw } = initialState(set, ic), system = new NBodySystem({ masses });
  const { scale } = freeFallStart(system, raw[4]!, raw[5]!, -1);
  const r = refineBrakeOrbit(system, { x: raw[4]!, y: raw[5]!, tau: (Number((ic as { period: string }).period) / 2) * scale ** 1.5 });
  both(system, freeFallStart(system, r.x, r.y, -1).y0, 2 * r.tau, true);
}

const brake = (() => { try { return load("output/brake-search/orbits.json"); } catch { return null; } })();
const system342 = new NBodySystem({ masses: [3, 4, 2] });

if (run(3)) {
  console.log("\n3. The 3–4–2 progenitor (collinear; B–C collide at T/2)");
  const p = brake?.progenitor ?? { x: 0.07700356293284, tau: 1.77894476749354 };
  both(system342, freeFallStart(system342, p.x, 0, brake?.energy ?? -(9 ** (5 / 3)) / 2).y0, p.tau, false);
}

if (run(4) && brake) {
  console.log("\n4. Brake orbits from output/brake-search/orbits.json");
  for (const o of brake.orbits as { k: number; x: number; y: number; kind: string; period: number; inIsland: (boolean | null)[] }[]) {
    console.log(`\n k = ${o.k} ${o.kind}, start (${o.x.toFixed(10)}, ${o.y.toFixed(10)}), period ${o.period.toFixed(6)}, in island ${o.inIsland.join("/")}`);
    try { both(system342, freeFallStart(system342, o.x, o.y, brake.energy).y0, o.period, false); }
    catch (e) { console.log("  failed:", (e as Error).message); }
  }
}
