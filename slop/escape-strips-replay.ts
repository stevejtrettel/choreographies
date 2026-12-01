// Escape strips: replay quadtree refinement rules on grids already computed, to choose the rule from data
// (docs/plans/escape-strips-refine.md). Each grid is subsampled to a coarse lattice (spacing S nodes); a rule
// decides which cells are refined (their midpoints "computed" from the saved data), level by level down to
// spacing 1. Nodes never computed get the label of the smallest unrefined cell holding them (its corners' common
// label, or chaos when they differ). Reported per rule: share of nodes and of CPU time computed, and how the
// skipped nodes' inferred labels compare with the true ones.
//
//   node --experimental-strip-types slop/escape-strips-replay.ts [--S=8]
//
// Reads output/escape-strips/compact/*.jsonl (slop/escape-strips-compact.ts); writes
// output/escape-strips/analysis/replay.json and prints a table.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const S0 = Number(process.argv.find((a) => a.startsWith("--S="))?.slice(4) ?? 8);
const root = new URL("../output/escape-strips/", import.meta.url);
type C = { k: number; l: number; code: number; t: number; tLast: number | null; ms: number; ph: [string, number, number][] | null };

const ZOOM: Record<string, [number, number, number, number]> = {
  arcs: [236, 340, 64, 384], shoe: [228, 40, 64, 384], band: [280, 110, 64, 384], tips: [276, 342, 24, 384],
  rings: [272, 38, 24, 384], ringcore: [283, 47, 4, 384], ringcore2: [284.51, 49.2, 0.5, 384],
};
const SETS = ["pilot-1024", ...Object.keys(ZOOM).map((z) => `zoom-${z}`)];

const coarse = (r: C) => (r.ph ? r.ph.map((p) => p[0]).join(" ") + " >" + (r.code + 1) : "X");
const fine = (r: C) => (r.ph ? r.ph.map((p) => `${p[0]}:${p[1]}`).join(" ") + " >" + (r.code + 1) : "X");
// counts that differ by one at a strip edge (a syzygy just caught or missed) are the same strip
const fine2 = (r: C) => (r.ph ? r.ph.map((p) => `${p[0]}:${p[1] >> 1}`).join(" ") + " >" + (r.code + 1) : "X");

type Rule = { name: string; label: (r: C) => string; chaosStop: number; dilate: boolean };
const RULES: Rule[] = [
  { name: "coarse", label: coarse, chaosStop: 5, dilate: false },
  { name: "coarse+dil", label: coarse, chaosStop: 5, dilate: true },
  { name: "coarse/chaos3", label: coarse, chaosStop: 3, dilate: false },
  { name: "coarse/chaos2", label: coarse, chaosStop: 2, dilate: false },
  { name: "fine2", label: fine2, chaosStop: 5, dilate: false },
  { name: "fine2/chaos3", label: fine2, chaosStop: 3, dilate: false },
  { name: "fine2/chaos3+dil", label: fine2, chaosStop: 3, dilate: true },
  { name: "fine", label: fine, chaosStop: 5, dilate: false },
];

const results: Record<string, unknown> = {};
for (const set of SETS) {
  const file = new URL(`compact/${set}.jsonl`, root);
  if (!existsSync(file)) { console.log(`${set}: no compact file`); continue; }
  const recs: C[] = readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const z = ZOOM[set.replace("zoom-", "")];
  const ij = (r: C): [number, number] => z
    ? [Math.round(((r.k - 513 - z[0]) * z[3]) / z[2] - 0.5), Math.round(((511 - r.l - z[1]) * z[3]) / z[2] - 0.5)]
    : [r.k, r.l];
  const off = z ? 0 : 1, W = 4096, at = new Map<number, C>();
  for (const r of recs) { const [i, j] = ij(r); at.set(i * W + j, r); }
  let iMax = 0, jMax = 0;
  for (const r of recs) { const [i, j] = ij(r); iMax = Math.max(iMax, i); jMax = Math.max(jMax, j); }
  // nodes covered by whole base cells
  const iTop = off + Math.floor((iMax - off) / S0) * S0, jTop = off + Math.floor((jMax - off) / S0) * S0;
  const covered = [...at.entries()].filter(([key]) => { const i = Math.floor(key / W), j = key % W; return i >= off && j >= off && i <= iTop && j <= jTop; });
  const msAll = covered.reduce((a, [, r]) => a + r.ms, 0);
  const res: Record<string, unknown> = {};
  console.log(`\n${set}: ${covered.length} nodes covered, base spacing ${S0}, ${(msAll / 3.6e6).toFixed(2)} CPU-h; trusted escapes ${(100 * covered.filter(([, r]) => r.ph).length / covered.length).toFixed(1)}%`);
  console.log("  rule               computed  CPU    | skipped: wrong label(coarse)  wrong(fine2)  missed escape  false escape | escapes right (coarse)");
  for (const rule of RULES) {
    const lab = new Map<number, string>();
    for (const [key, r] of at) lab.set(key, rule.label(r));
    const computed = new Set<number>(), inferred = new Map<number, string>();
    const get = (i: number, j: number) => lab.get(i * W + j);
    const take = (i: number, j: number) => { if (at.has(i * W + j)) computed.add(i * W + j); };
    const corners = (i: number, j: number, s: number) => [get(i, j), get(i + s, j), get(i, j + s), get(i + s, j + s)].filter((x) => x !== undefined) as string[];
    const marks = (cs: string[]) => cs.length > 0 && new Set(cs).size > 1 && cs.filter((x) => x === "X").length < rule.chaosStop;
    const process = (i: number, j: number, s: number, marked: boolean) => {
      if (marked && s > 1) {
        const h = s / 2;
        take(i + h, j); take(i, j + h); take(i + h, j + h); take(i + s, j + h); take(i + h, j + s);
        for (const [a, b] of [[i, j], [i + h, j], [i, j + h], [i + h, j + h]] as [number, number][]) process(a, b, h, marks(corners(a, b, h)));
      } else {
        const cs = corners(i, j, s), L = cs.length && new Set(cs).size === 1 ? cs[0]! : "X";
        for (let a = i; a <= i + s; a++) for (let b = j; b <= j + s; b++) { const key = a * W + b; if (!inferred.has(key)) inferred.set(key, L); }
      }
    };
    const base: [number, number][] = [];
    for (let i = off; i <= iTop; i += S0) for (let j = off; j <= jTop; j += S0) take(i, j);
    for (let i = off; i < iTop; i += S0) for (let j = off; j < jTop; j += S0) base.push([i, j]);
    const m0 = new Set<number>();
    for (const [i, j] of base) if (marks(corners(i, j, S0))) m0.add(i * W + j);
    if (rule.dilate) for (const key of [...m0]) { const i = Math.floor(key / W), j = key % W; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) m0.add((i + a * S0) * W + j + b * S0); }
    for (const [i, j] of base) process(i, j, S0, m0.has(i * W + j));
    let nC = 0, msC = 0, skip = 0, wrongC = 0, wrongF = 0, missed = 0, falseE = 0, escAll = 0, escRight = 0;
    for (const [key, r] of covered) {
      const trueC = coarse(r), trueF = fine2(r);
      if (r.ph) escAll++;
      if (computed.has(key)) { nC++; msC += r.ms; if (r.ph) escRight++; continue; }
      skip++;
      const inf = inferred.get(key) ?? "X";
      // the inferred label is in the rule's own labelling; compare in coarse and fine2 terms
      const infC = inf === "X" ? "X" : inf.replace(/:\d+/g, "");
      if (inf === "X" && trueC !== "X") missed++;
      else if (inf !== "X" && trueC === "X") falseE++;
      else if (inf !== "X" && infC !== trueC) wrongC++;
      if (inf !== "X" && trueC !== "X" && rule.label !== coarse && inf !== (rule.label === fine ? fine(r) : trueF)) wrongF++;
      if (inf !== "X" && infC === trueC) escRight++;
    }
    const pct = (x: number, y: number) => (100 * x / Math.max(1, y)).toFixed(1).padStart(5) + "%";
    console.log(`  ${rule.name.padEnd(18)} ${pct(nC, covered.length)} ${pct(msC, msAll)} |   ${pct(wrongC, skip)}  ${rule.label === coarse ? "     –" : pct(wrongF, skip)}        ${pct(missed, skip)}       ${pct(falseE, skip)}     | ${pct(escRight, escAll)}`);
    res[rule.name] = { nodes: covered.length, computed: nC, cpuShare: msC / msAll, skipped: skip, wrongCoarse: wrongC, wrongFine: wrongF, missedEscape: missed, falseEscape: falseE, escapes: escAll, escapesRight: escRight };
  }
  // CPU by outcome
  const by: Record<string, [number, number]> = {};
  for (const [, r] of covered) { const c = r.ph ? "trusted escape" : r.code < 3 ? "untrusted escape" : ["", "", "", "diverged", "disagree", "failed", "no escape"][r.code]!; by[c] ??= [0, 0]; by[c][0]++; by[c][1] += r.ms; }
  console.log("  CPU by outcome: " + Object.entries(by).map(([c, [n, ms]]) => `${c} ${(100 * n / covered.length).toFixed(1)}% of starts, ${(100 * ms / msAll).toFixed(1)}% of CPU`).join("; "));
  res.cpuByOutcome = by; res.cpuHours = msAll / 3.6e6;
  results[set] = res;
}
mkdirSync(new URL("analysis/", root), { recursive: true });
writeFileSync(new URL(`analysis/replay-S${S0}.json`, root), JSON.stringify(results, null, 1));
