// Escape strips: budget-matched replay of two refinement orders on grids already computed
// (docs/plans/escape-strips-refine.md). Each fine grid is subsampled to spacing S; cells are refined in priority
// order until a budget (share of the fine grid's nodes) is spent. Words are the bound-pair phases with the
// turn count halved (pair:count>>1), then the escaper when the escape is trusted; a start without a trusted
// escape has its trusted prefix (slop/escape-strips-compact.ts pt) and no escaper.
//   level:  refine a cell when its corners' coarse labels differ (non-escape = one more label), coarsest level
//           first (breadth first; the plain label rule).
//   phase:  refine when two corners' words differ at a phase both trust; priority = the earliest such phase,
//           ties coarser first (the syzygy census's rule, on phases instead of letters). Corners that agree as
//           far as both are trusted never mark a cell.
// Never-computed nodes take the label of the smallest unrefined cell holding them (corners' common label, else
// none). Metrics over the fine grid: escapes whose coarse label is right, split into structured (in a
// same-label component of ≥ 16 fine nodes) and all; non-escapes drawn as escapes; nodes whose first two phases
// are right (the ring picture, inside escapes and chaos alike).
//
//   node --experimental-strip-types slop/escape-strips-replay2.ts [--S=8]
// Reads output/escape-strips/compact/*.jsonl; writes output/escape-strips/analysis/replay2-S<S>.json.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const S = Number(process.argv.find((a) => a.startsWith("--S="))?.slice(4) ?? 8);
const root = new URL("../output/escape-strips/", import.meta.url);
type Ph = [string, number, number];
type C = { k: number; l: number; code: number; ms: number; ph: Ph[] | null; pt: Ph[] | null };
const ZOOM: Record<string, [number, number, number, number]> = {
  arcs: [236, 340, 64, 384], shoe: [228, 40, 64, 384], band: [280, 110, 64, 384], tips: [276, 342, 24, 384],
  rings: [272, 38, 24, 384], ringcore: [283, 47, 4, 384], ringcore2: [284.51, 49.2, 0.5, 384],
};
const SETS = ["pilot-1024", ...Object.keys(ZOOM).map((z) => `zoom-${z}`)];
const BUDGETS = [0.1, 0.2, 0.35, 0.5];
const coarse = (r: C) => (r.ph ? r.ph.map((p) => p[0]).join(" ") + " >" + (r.code + 1) : "X");
const word = (r: C) => r.ph ? [...r.ph.map((p) => `${p[0]}:${p[1] >> 1}`), `>${r.code + 1}`] : (r.pt ?? []).map((p) => `${p[0]}:${p[1] >> 1}`);
const complete = (r: C) => r.ph !== null;
const diffAt = (a: string[], b: string[]) => { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return i < a.length && i < b.length ? i : Infinity; };

const results: Record<string, unknown> = {};
for (const set of SETS) {
  const file = new URL(`compact/${set}.jsonl`, root);
  if (!existsSync(file)) continue;
  const recs: C[] = readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  if (!("pt" in recs[0]!)) { console.log(`${set}: compact file has no pt; rerun escape-strips-compact.ts`); continue; }
  const z = ZOOM[set.replace("zoom-", "")];
  const ij = (r: C): [number, number] => z ? [Math.round(((r.k - 513 - z[0]) * z[3]) / z[2] - 0.5), Math.round(((511 - r.l - z[1]) * z[3]) / z[2] - 0.5)] : [r.k, r.l];
  const W = 4096, off = z ? 0 : 1, at = new Map<number, C>();
  let iMax = 0, jMax = 0;
  for (const r of recs) { const [i, j] = ij(r); at.set(i * W + j, r); iMax = Math.max(iMax, i); jMax = Math.max(jMax, j); }
  const iTop = off + Math.floor((iMax - off) / S) * S, jTop = off + Math.floor((jMax - off) / S) * S;
  const keys = [...at.keys()].filter((c) => { const i = Math.floor(c / W), j = c % W; return i >= off && j >= off && i <= iTop && j <= jTop; });
  const CL = new Map<number, string>(), WD = new Map<number, string[]>();
  for (const c of keys) { CL.set(c, coarse(at.get(c)!)); WD.set(c, word(at.get(c)!)); }
  // structured escapes: same coarse label component ≥ 16 fine nodes
  const comp = new Map<number, number>(), size: number[] = [];
  for (const c of keys) {
    const l = CL.get(c)!; if (l === "X" || comp.has(c)) continue;
    const id = size.length, st = [c]; comp.set(c, id); let n = 0;
    while (st.length) { const x = st.pop()!; n++; for (const y of [x - W, x + W, x - 1, x + 1]) if (!comp.has(y) && CL.get(y) === l) { comp.set(y, id); st.push(y); } }
    size.push(n);
  }
  const structured = (c: number) => comp.has(c) && size[comp.get(c)!]! >= 16;
  const nStruct = keys.filter(structured).length, nEsc = keys.filter((c) => CL.get(c) !== "X").length;
  const pre2 = (c: number) => { const r = at.get(c)!, w = WD.get(c)!; return w.length >= 2 || complete(r) ? w.slice(0, 2).join(" ") : null; };
  const nPre = keys.filter((c) => pre2(c) !== null).length;
  console.log(`\n${set}: ${keys.length} nodes; escapes ${(100 * nEsc / keys.length).toFixed(1)}%, structured (component ≥ 16) ${(100 * nStruct / keys.length).toFixed(1)}%; first two phases known for ${(100 * nPre / keys.length).toFixed(1)}%`);
  console.log("  rule   budget  CPU   | structured esc right  all esc right  false esc  first-2-phases right");
  const res: Record<string, unknown> = {};
  for (const rule of ["level", "phase"] as const) for (const B of BUDGETS) {
    const computed = new Set<number>(), refined = new Set<string>();
    const take = (i: number, j: number) => { const c = i * W + j; if (at.has(c)) computed.add(c); };
    const corners = (i: number, j: number, s: number) => [[i, j], [i + s, j], [i, j + s], [i + s, j + s]].map(([a, b]) => a! * W + b!).filter((c) => at.has(c));
    const prio = (i: number, j: number, s: number): number => {
      const cs = corners(i, j, s);
      if (rule === "level") return new Set(cs.map((c) => CL.get(c))).size > 1 ? 0 : Infinity;
      let p = Infinity;
      for (let a = 0; a < cs.length; a++) for (let b = a + 1; b < cs.length; b++) p = Math.min(p, diffAt(WD.get(cs[a]!)!, WD.get(cs[b]!)!));
      return p;
    };
    const buckets = new Map<number, [number, number, number][]>();
    const push = (i: number, j: number, s: number) => { if (s <= 1) return; const p = prio(i, j, s); if (p === Infinity) return; const key = Math.min(p, 999) * 16 + Math.log2(S / s); (buckets.get(key) ?? buckets.set(key, []).get(key)!).push([i, j, s]); };
    for (let i = off; i <= iTop; i += S) for (let j = off; j <= jTop; j += S) take(i, j);
    for (let i = off; i < iTop; i += S) for (let j = off; j < jTop; j += S) push(i, j, S);
    const budget = B * keys.length;
    while (computed.size < budget && buckets.size) {
      const key = Math.min(...buckets.keys()), list = buckets.get(key)!, [i, j, s] = list.pop()!;
      if (!list.length) buckets.delete(key);
      const h = s / 2;
      take(i + h, j); take(i, j + h); take(i + h, j + h); take(i + s, j + h); take(i + h, j + s);
      refined.add(`${i},${j},${s}`);
      for (const [a, b] of [[i, j], [i + h, j], [i, j + h], [i + h, j + h]] as [number, number][]) push(a, b, h);
    }
    let ms = 0, msAll = 0, sRight = 0, eRight = 0, falseE = 0, pRight = 0;
    for (const c of keys) {
      const r = at.get(c)!; msAll += r.ms;
      let labC: string, p2: string | null;
      if (computed.has(c)) { ms += r.ms; labC = CL.get(c)!; p2 = pre2(c); }
      else {
        const a = Math.floor(c / W), b = c % W;
        let i = off + Math.floor((a - off) / S) * S, j = off + Math.floor((b - off) / S) * S, s = S;
        while (refined.has(`${i},${j},${s}`)) { const h = s / 2; if (a - i >= h) i += h; if (b - j >= h) j += h; s = h; }
        const cs = corners(i, j, s), ls = new Set(cs.map((x) => CL.get(x)));
        labC = ls.size === 1 ? [...ls][0]! : "X";
        const ps = cs.map((x) => WD.get(x)!.slice(0, 2).join(" "));
        p2 = cs.every((x) => WD.get(x)!.length >= 2 || complete(at.get(x)!)) && new Set(ps).size === 1 ? ps[0]! : null;
      }
      const truth = CL.get(c)!;
      if (truth !== "X" && labC === truth) { eRight++; if (structured(c)) sRight++; }
      if (truth === "X" && labC !== "X") falseE++;
      if (pre2(c) !== null && p2 === pre2(c)) pRight++;
    }
    const pct = (x: number, y: number) => (100 * x / Math.max(1, y)).toFixed(1).padStart(5) + "%";
    console.log(`  ${rule.padEnd(6)} ${pct(computed.size, keys.length)} ${pct(ms, msAll)} |       ${pct(sRight, nStruct)}           ${pct(eRight, nEsc)}       ${pct(falseE, keys.length)}       ${pct(pRight, nPre)}${buckets.size ? "" : "   (queue empty)"}`);
    res[`${rule}-${B}`] = { computed: computed.size, nodes: keys.length, cpuShare: ms / msAll, structuredRight: sRight / nStruct, escRight: eRight / nEsc, falseEsc: falseE / keys.length, prefix2Right: pRight / nPre, queueEmpty: !buckets.size };
  }
  results[set] = res;
}
mkdirSync(new URL("analysis/", root), { recursive: true });
writeFileSync(new URL(`analysis/replay2-S${S}.json`, root), JSON.stringify(results, null, 1));
