// Escape strips: replay "tracked-strip" refinement on grids already computed (docs/plans/escape-strips-refine.md).
// On the coarse lattice (spacing S) the escapes are grouped into connected components of one coarse label
// (4-neighbours at spacing S); components of ≥ m coarse nodes are tracked strips. A cell is refined only when its
// corners are mixed with respect to membership of some tracked strip (some corners in it, some not); label
// differences between untracked starts (dust, chaos) never refine. A new midpoint joins strip s when it has s's
// label and its cell has a corner in s. Down to spacing 1; never-computed nodes take the strip of an unrefined
// cell whose corners are all in it, else nothing.
// Optional --adopt: at each level, a midpoint whose label matches ≥ 2 other new midpoints of the same parent
// cell, not in any tracked strip, starts a new tracked strip (to catch the next arc or ring as it widens).
//
//   node --experimental-strip-types slop/escape-strips-replay3.ts [--S=8] [--m=3]
// Reads output/escape-strips/compact/*.jsonl; writes output/escape-strips/analysis/replay3-S<S>-m<m>.json.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const arg = (n: string, d: number) => Number(process.argv.find((a) => a.startsWith(`--${n}=`))?.split("=")[1] ?? d);
const S = arg("S", 8), MIN = arg("m", 3);
const root = new URL("../output/escape-strips/", import.meta.url);
type C = { k: number; l: number; code: number; ms: number; tLast: number | null; ph: [string, number, number][] | null };
const ZOOM: Record<string, [number, number, number, number]> = {
  arcs: [236, 340, 64, 384], shoe: [228, 40, 64, 384], band: [280, 110, 64, 384], tips: [276, 342, 24, 384],
  rings: [272, 38, 24, 384], ringcore: [283, 47, 4, 384], ringcore2: [284.51, 49.2, 0.5, 384],
};
const SETS = ["pilot-1024", ...Object.keys(ZOOM).map((z) => `zoom-${z}`)];
const coarse = (r: C) => (r.ph ? r.ph.map((p) => p[0]).join(" ") + " >" + (r.code + 1) : "X");

const results: Record<string, unknown> = {};
for (const set of SETS) {
  const file = new URL(`compact/${set}.jsonl`, root);
  if (!existsSync(file)) continue;
  const recs: C[] = readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const z = ZOOM[set.replace("zoom-", "")];
  const ij = (r: C): [number, number] => z ? [Math.round(((r.k - 513 - z[0]) * z[3]) / z[2] - 0.5), Math.round(((511 - r.l - z[1]) * z[3]) / z[2] - 0.5)] : [r.k, r.l];
  const W = 4096, off = z ? 0 : 1, at = new Map<number, C>();
  let iMax = 0, jMax = 0;
  for (const r of recs) { const [i, j] = ij(r); at.set(i * W + j, r); iMax = Math.max(iMax, i); jMax = Math.max(jMax, j); }
  const iTop = off + Math.floor((iMax - off) / S) * S, jTop = off + Math.floor((jMax - off) / S) * S;
  const keys = [...at.keys()].filter((c) => { const i = Math.floor(c / W), j = c % W; return i >= off && j >= off && i <= iTop && j <= jTop; });
  const CL = new Map<number, string>(); for (const c of keys) CL.set(c, coarse(at.get(c)!));
  // fine-grid truth: structured escapes = same-label components ≥ 16 fine nodes
  const fcomp = new Map<number, number>(), fsize: number[] = [];
  for (const c of keys) {
    const l = CL.get(c)!; if (l === "X" || fcomp.has(c)) continue;
    const id = fsize.length, st = [c]; fcomp.set(c, id); let n = 0;
    while (st.length) { const x = st.pop()!; n++; for (const y of [x - W, x + W, x - 1, x + 1]) if (!fcomp.has(y) && CL.get(y) === l) { fcomp.set(y, id); st.push(y); } }
    fsize.push(n);
  }
  const structured = (c: number) => fcomp.has(c) && fsize[fcomp.get(c)!]! >= 16;
  const nStruct = keys.filter(structured).length, nEsc = keys.filter((c) => CL.get(c) !== "X").length;
  let msAll = 0; for (const c of keys) msAll += at.get(c)!.ms;
  console.log(`\n${set}: ${keys.length} nodes; escapes ${(100 * nEsc / keys.length).toFixed(1)}%, structured ${(100 * nStruct / keys.length).toFixed(1)}%`);
  console.log("  rule          computed  CPU    | structured esc right  all esc right  false esc | strips tracked");
  const res: Record<string, unknown> = {};
  for (const adopt of [false, true]) {
    const member = new Map<number, number>();   // node → tracked strip id
    const stripLabel: string[] = [];
    const computed = new Set<number>(), refined = new Set<string>();
    const take = (i: number, j: number) => { const c = i * W + j; if (at.has(c)) computed.add(c); return at.has(c) ? c : -1; };
    for (let i = off; i <= iTop; i += S) for (let j = off; j <= jTop; j += S) take(i, j);
    // base components
    const seen = new Set<number>();
    for (const c of computed) {
      const l = CL.get(c)!; if (l === "X" || seen.has(c)) continue;
      const st = [c], comp: number[] = []; seen.add(c);
      while (st.length) { const x = st.pop()!; comp.push(x); for (const y of [x - S * W, x + S * W, x - S, x + S]) if (computed.has(y) && !seen.has(y) && CL.get(y) === l) { seen.add(y); st.push(y); } }
      if (comp.length >= MIN) { const id = stripLabel.length; stripLabel.push(l); for (const x of comp) member.set(x, id); }
    }
    const cornersOf = (i: number, j: number, s: number) => [[i, j], [i + s, j], [i, j + s], [i + s, j + s]].map(([a, b]) => a! * W + b!).filter((c) => at.has(c));
    const mixed = (cs: number[]) => { const ids = new Set(cs.map((c) => member.get(c)).filter((x) => x !== undefined)); for (const id of ids) if (!cs.every((c) => member.get(c) === id)) return true; return false; };
    let level: [number, number][] = [];
    for (let i = off; i < iTop; i += S) for (let j = off; j < jTop; j += S) if (mixed(cornersOf(i, j, S))) level.push([i, j]);
    for (let s = S; s > 1; s /= 2) {
      const next: [number, number][] = [], h = s / 2;
      for (const [i, j] of level) {
        refined.add(`${i},${j},${s}`);
        const cs = cornersOf(i, j, s), ids = new Set(cs.map((c) => member.get(c)).filter((x) => x !== undefined) as number[]);
        const mids = [[i + h, j], [i, j + h], [i + h, j + h], [i + s, j + h], [i + h, j + s]].map(([a, b]) => take(a!, b!)).filter((c) => c >= 0);
        for (const c of mids) if (!member.has(c)) for (const id of ids) if (CL.get(c) === stripLabel[id]) member.set(c, id);
        if (adopt) {
          const counts = new Map<string, number[]>();
          for (const c of mids) if (!member.has(c) && CL.get(c) !== "X") (counts.get(CL.get(c)!) ?? counts.set(CL.get(c)!, []).get(CL.get(c)!)!).push(c);
          for (const [l, cs2] of counts) if (cs2.length >= 3) { const id = stripLabel.length; stripLabel.push(l); for (const c of cs2) member.set(c, id); }
        }
      }
      for (const [i, j] of level) for (const [a, b] of [[i, j], [i + h, j], [i, j + h], [i + h, j + h]] as [number, number][]) if (mixed(cornersOf(a, b, h))) next.push([a, b]);
      level = next;
    }
    let ms = 0, sRight = 0, eRight = 0, falseE = 0;
    for (const c of keys) {
      let lab: string;
      if (computed.has(c)) { ms += at.get(c)!.ms; lab = member.has(c) ? stripLabel[member.get(c)!]! : "untracked"; }
      else {
        const a = Math.floor(c / W), b = c % W;
        let i = off + Math.floor((a - off) / S) * S, j = off + Math.floor((b - off) / S) * S, s = S;
        while (refined.has(`${i},${j},${s}`)) { const h = s / 2; if (a - i >= h) i += h; if (b - j >= h) j += h; s = h; }
        const cs = cornersOf(i, j, s), id = member.get(cs[0]!);
        lab = id !== undefined && cs.every((x) => member.get(x) === id) ? stripLabel[id]! : "untracked";
      }
      const truth = CL.get(c)!;
      if (truth !== "X" && lab === truth) { eRight++; if (structured(c)) sRight++; }
      if (truth === "X" && lab !== "untracked") falseE++;
    }
    const pct = (x: number, y: number) => (100 * x / Math.max(1, y)).toFixed(1).padStart(5) + "%";
    const name = adopt ? "tracked+adopt" : "tracked";
    console.log(`  ${name.padEnd(13)} ${pct(computed.size, keys.length)} ${pct(ms, msAll)} |       ${pct(sRight, nStruct)}           ${pct(eRight, nEsc)}       ${pct(falseE, keys.length)} | ${stripLabel.length}`);
    res[name] = { computed: computed.size, nodes: keys.length, cpuShare: ms / msAll, structuredRight: sRight / nStruct, escRight: eRight / nEsc, falseEsc: falseE / keys.length, strips: stripLabel.length };
  }
  results[set] = res;
}
mkdirSync(new URL("analysis/", root), { recursive: true });
writeFileSync(new URL(`analysis/replay3-S${S}-m${MIN}.json`, root), JSON.stringify(results, null, 1));
