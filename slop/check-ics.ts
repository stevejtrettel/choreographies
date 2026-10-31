// Closure of every orbit in data/ics/: integrate one period with DOP853 and
// measure |y(T) − R(θ) y(0)| (θ = 0 unless the entry has a rotation).
//
//   node slop/check-ics.ts [set-id …] [--tol=1e-12]
//
// Prints, per set: the type of each orbit, how many close to 1e-10, 1e-8, 1e-6,
// 1e-4, the worst ones, and the closest approach seen. "rel" is the closure
// divided by the largest |component| of y(0).

import { readdirSync, readFileSync } from "node:fs";

import { Dop853, initialState, nBodySystem, orbitType, runLength, type InitialConditionSet } from "../src/index.ts";

const args = process.argv.slice(2), tol = Number(args.find((a) => a.startsWith("--tol="))?.slice(6) ?? 1e-12);
const only = args.filter((a) => !a.startsWith("--"));
const DIR = new URL("../data/ics/", import.meta.url);
const sets = readdirSync(DIR).filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(readFileSync(new URL(f, DIR), "utf8")) as InitialConditionSet)
  .filter((s) => only.length === 0 || only.includes(s.id));

for (const set of sets) {
  const results: { name: string; abs: number; rel: number; rmin: number; type: string }[] = [];
  const t0 = performance.now();
  for (const ic of set.orbits) {
    const { masses, y0 } = initialState(set, ic), { period: T, rotation } = runLength(ic);
    if (T === undefined) continue;
    const sys = nBodySystem({ masses }), n = y0.length, st = new Dop853(sys.odeSystem(), { rtol: tol, atol: tol });
    st.reset(0, y0);
    let rmin = Infinity, ok = true;
    while (st.t !== T) {
      if (st.step(T) !== "ok") { ok = false; break; }
      const q = st.y;
      for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) rmin = Math.min(rmin, Math.hypot(q[2 * i]! - q[2 * j]!, q[2 * i + 1]! - q[2 * j + 1]!));
    }
    const target = new Float64Array(n);
    sys.rotateAboutCenterOfMass(y0, rotation ?? 0, target);
    let abs = 0, scale = 0;
    for (let k = 0; k < n; k++) { abs = Math.max(abs, Math.abs(st.y[k]! - target[k]!)); scale = Math.max(scale, Math.abs(y0[k]!)); }
    results.push({ name: ic.name, abs: ok ? abs : Infinity, rel: ok ? abs / scale : Infinity, rmin, type: orbitType(set, ic) });
  }
  const types = new Map<string, number>();
  for (const r of results) types.set(r.type, (types.get(r.type) ?? 0) + 1);
  const within = (e: number) => results.filter((r) => r.rel <= e).length;
  console.log(`\n${set.id} (${results.length} orbits, ${((performance.now() - t0) / 1000).toFixed(1)} s): ${[...types].map(([t, k]) => `${k} ${t}`).join(", ")}`);
  console.log(`  rel closure ≤ 1e-10: ${within(1e-10)}, ≤ 1e-8: ${within(1e-8)}, ≤ 1e-6: ${within(1e-6)}, ≤ 1e-4: ${within(1e-4)}`);
  for (const r of [...results].sort((a, b) => b.rel - a.rel).slice(0, 4)) {
    console.log(`  worst: ${r.name.padEnd(36)} abs ${r.abs.toExponential(1)}  rel ${r.rel.toExponential(1)}  r_min ${r.rmin.toExponential(1)}`);
  }
}
