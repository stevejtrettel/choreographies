// Island size around every collinear brake orbit that is stable both ways (NOTES.md §7). For each
// such orbit and each of its rest points x (a, and b if different): a decay map of the starts
// (x ± 0.03, 0 … 0.03), spacing 0.002, tmax 300 τ (slop/decay-map.ts), and the score
//     island = fraction of the starts within 0.02 of (x, 0) that survive to 300 τ
// (3:4:2, P: 0.64 with these settings). The orbit's score is the larger of its two rest points'.
//   node slop/prototypes/mass-survey/islands.ts [survey names …]   default: h0.02-split band22 band40
// Writes output/mass-survey/islands.json.

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

type O = { a: number; b: number; period: number; along: number; off: number };
const names = process.argv.length > 2 ? process.argv.slice(2) : ["h0.02-split", "band22", "band40"];
const stable = (o: O) => Math.abs(o.along) < 2 && Math.abs(o.off) < 2;

// The stable orbits, without repeats (the same masses and rest point in two surveys).
const jobs: { masses: number[]; o: O }[] = [];
for (const n of names) {
  const { results } = JSON.parse(readFileSync(`output/mass-survey/survey-${n}.json`, "utf8")) as { results: { masses: number[]; orbits: O[] }[] };
  for (const r of results) for (const o of r.orbits.filter(stable))
    if (!jobs.some((j) => j.masses.every((m, i) => Math.abs(m - r.masses[i]!) < 1e-9) && Math.abs(j.o.a - o.a) < 1e-6)) jobs.push({ masses: r.masses, o });
}
console.log(`${jobs.length} stable orbits`);

/** Fraction of starts within r of (x, 0) that survive, from a fresh decay map around x. */
function score(masses: number[], x: number, r = 0.02): number {
  const name = "mass-isl";
  execFileSync("node", ["slop/decay-map.ts", `--masses=${masses.join(",")}`, `--window=${(x - 0.03).toFixed(5)},0,${(x + 0.03).toFixed(5)},0.03`, "--spacing=0.002", "--tmax=300", `--name=${name}`], { stdio: "ignore" });
  const d = JSON.parse(readFileSync(`output/decay-map/${name}.json`, "utf8")), codes: number[] = d.panels[0].codes;
  let tot = 0, surv = 0;
  codes.forEach((c, i) => { const px = d.x0 + (i % d.cols) * d.spacing, py = d.y0 + Math.floor(i / d.cols) * d.spacing; if (Math.hypot(px - x, py) < r) { tot++; if (c === 3) surv++; } });
  return surv / tot;
}

const out = [];
const t0 = Date.now();
for (const [i, { masses, o }] of jobs.entries()) {
  const sa = score(masses, o.a), sb = Math.abs(o.b - o.a) > 1e-6 ? score(masses, o.b) : sa;
  out.push({ masses, ...o, islandA: sa, islandB: sb, island: Math.max(sa, sb) });
  console.log(`${i + 1}/${jobs.length}  m ${masses.map((v) => v.toFixed(3)).join(":")}  a ${o.a.toFixed(5)} b ${o.b.toFixed(5)}  period ${o.period.toFixed(3)}  T ${o.along.toFixed(2)}, ${o.off.toFixed(2)}  island ${sa.toFixed(2)} / ${sb.toFixed(2)}   (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  writeFileSync("output/mass-survey/islands.json", JSON.stringify(out));
}
