// How many crossings does the drift need? (docs/plans/island-drift-fine-run.md, step 1.)
// For each saved orbit of a survey (grid and fine starts with ≥ the shortest N crossings), rerun
// `analyze` on its first N crossings, for several N, and write one results-like file per N:
// output/section/survey/<name>/calibrate/results-<N>.jsonl, where a start still bound at N counts as
// surviving ("returns") with the drift at N. The 10 000 reference is the survey's own results.jsonl.
//
//   node slop/prototypes/section/calibrate.ts [island] [--dir=…] [--n=1000,2000,3000,5000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { SectionPoint } from "./core.ts";
import { analyze } from "./frequency.ts";

const opt = (k: string) => process.argv.find((s) => s.startsWith(`--${k}=`))?.slice(k.length + 3);
const name = process.argv.slice(2).find((s) => !s.startsWith("--")) ?? "island";
const dir = opt("dir") ?? `${process.env.HOME}/Desktop/choreographies/output/section/survey/${name}`;
const NS = (opt("n") ?? "1000,2000,3000,5000").split(",").map(Number);

interface Row { id: number; phase: string; x: number; y: number; crossings: number; stopped: string; diffusion: number | null }
const rows = readFileSync(`${dir}/results.jsonl`, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as Row)
  .filter((r) => r.phase === "grid" || r.phase === "fine");
const out: Record<number, string[]> = Object.fromEntries(NS.map((n) => [n, []]));
let check = 0, checkMax = 0;
const t0 = Date.now();
rows.forEach((r, k) => {
  const long = r.crossings >= Math.min(...NS) && existsSync(`${dir}/orbits/${r.id}.bin`);
  let P: SectionPoint[] = [];
  if (long) {
    const b = readFileSync(`${dir}/orbits/${r.id}.bin`), f = new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4);
    P = Array.from({ length: f.length / 4 }, (_, i) => [f[4 * i]!, f[4 * i + 1]!, f[4 * i + 2]!, f[4 * i + 3]!] as unknown as SectionPoint);
    // Check against the survey: the full run, from the saved (Float32) crossings, on a few survivors.
    if (r.stopped === "returns" && k % 50 === 0) {
      const d = analyze(P).diffusion!;
      check++; checkMax = Math.max(checkMax, Math.abs(d - r.diffusion!));
    }
  }
  for (const n of NS) {
    const bound = r.crossings >= n;
    const diffusion = bound && long ? analyze(P.slice(0, n + 1)).diffusion : null;
    out[n]!.push(JSON.stringify({ ...r, stopped: bound ? "returns" : r.stopped, crossings: Math.min(r.crossings, n), diffusion, drift10k: r.diffusion, escapedLater: bound && r.stopped !== "returns" }));
  }
  if (k % 2000 === 0) console.log(`${k}/${rows.length}  ${((Date.now() - t0) / 1000).toFixed(0)} s`);
});
mkdirSync(`${dir}/calibrate`, { recursive: true });
for (const n of NS) writeFileSync(`${dir}/calibrate/results-${n}.jsonl`, out[n]!.join("\n") + "\n");
console.log(`check: ${check} survivors reanalysed from the saved Float32 crossings, largest drift difference ${checkMax.toFixed(3)}`);
console.log(`wrote ${dir}/calibrate/results-{${NS.join(",")}}.jsonl`);
