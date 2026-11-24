// Check the two-frequency analysis (naff.ts) on Simó's data 1–5 (their long runs, compare-data*.bin
// from compare-tori.ts) and on E. Prints the strongest tones of each body's velocity signal and how
// each is explained (ν₁, ν₂, or a combination).
//   node slop/prototypes/eight-demo/naff-check.ts
import { readFileSync } from "node:fs";
import { SIMO, sectionRun } from "../eight-section/core.ts";
import { fastSlow, tones, twoFrequencies } from "./naff.ts";

const dir = new URL("../../../output/eight-section/survey/demo/", import.meta.url).pathname;
const runs: [string, Float32Array][] = [1, 2, 3, 4, 5].map((n) => [`data ${n}`, new Float32Array(readFileSync(`${dir}compare-data${n}.bin`).buffer.slice(0))]);
const e = sectionRun(SIMO.E.x, SIMO.E.y, 30000).points;
runs.unshift(["E", Float32Array.from(e.flat())]);

for (const [name, pts] of runs) {
  const n = pts.length / 4;
  console.log(`\n${name}: ${n - 1} returns`);
  for (const [label, i, j] of [["body 2", 0, 1], ["body 3", 2, 3]] as const) {
    const re = new Float64Array(n), im = new Float64Array(n);
    for (let k = 0; k < n; k++) { re[k] = pts[4 * k + i]!; im[k] = pts[4 * k + j]!; }
    const t0 = performance.now(), ts = tones(re, im, 24), f = twoFrequencies(ts);
    const fs = f.nu2 === null ? null : fastSlow(f.nu1, f.nu2);
    console.log(`  ${label}: ν₁ = ${f.nu1.toFixed(8)}, ν₂ = ${f.nu2?.toFixed(8) ?? "—"}  → fast ${fs?.fast.toFixed(8) ?? "—"}, slow ${fs?.slow.toFixed(8) ?? "—"}  (${(performance.now() - t0).toFixed(0)} ms)`);
    if (process.argv[2] === "-v") console.log("    " + ts.map((t, k) => `${t.nu.toFixed(6)} [${t.amp.toExponential(1)}] ${f.explained[k] ?? "?"}`).join("\n    "));
  }
}
