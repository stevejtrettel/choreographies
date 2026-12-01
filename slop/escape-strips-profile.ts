// Escape strips: profile the saved runs for the refinement plan (docs/plans/escape-strips-refine.md).
//  1. Time: escape-time and divergence-time quantiles, CPU share by outcome, and what a lower T_MAX would save
//     and lose (CPU assumed proportional to integrated time within a start).
//  2. Strip sizes: connected components (same coarse label, 4-neighbour) on each fine grid; how much of the
//     escape area is in components of each size, and for the escapes inside cells whose 4 corners (spacing S)
//     are all non-escapes, the size of the component they belong to (dust or a whole strip slipping through).
//
//   node --experimental-strip-types slop/escape-strips-profile.ts [--S=8]
// Reads output/escape-strips/compact/*.jsonl; writes output/escape-strips/analysis/profile-S<S>.json.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const S = Number(process.argv.find((a) => a.startsWith("--S="))?.slice(4) ?? 8);
const root = new URL("../output/escape-strips/", import.meta.url);
type C = { k: number; l: number; code: number; t: number; tDiv: number | null; tLast: number | null; ms: number; nsyz: number; nAfter: number; ph: [string, number, number][] | null };
const ZOOM: Record<string, [number, number, number, number]> = {
  arcs: [236, 340, 64, 384], shoe: [228, 40, 64, 384], band: [280, 110, 64, 384], tips: [276, 342, 24, 384],
  rings: [272, 38, 24, 384], ringcore: [283, 47, 4, 384], ringcore2: [284.51, 49.2, 0.5, 384],
};
const SETS = ["pilot-1024", ...Object.keys(ZOOM).map((z) => `zoom-${z}`)];
const lab = (r: C) => (r.ph ? r.ph.map((p) => p[0]).join(" ") + " >" + (r.code + 1) : "X");
const q = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? NaN; };
const out: Record<string, unknown> = {};

for (const set of SETS) {
  const file = new URL(`compact/${set}.jsonl`, root);
  if (!existsSync(file)) continue;
  const recs: C[] = readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const res: Record<string, unknown> = {};
  const esc = recs.filter((r) => r.ph), div = recs.filter((r) => r.code === 3), none = recs.filter((r) => r.code === 6);
  const msAll = recs.reduce((a, r) => a + r.ms, 0);
  console.log(`\n${set}: ${recs.length} starts, ${(msAll / 3.6e6).toFixed(2)} CPU-h, mean ${(msAll / recs.length).toFixed(0)} ms`);
  console.log(`  trusted escapes ${esc.length}: tLast q50 ${q(esc.map((r) => r.tLast!), 0.5)}, q90 ${q(esc.map((r) => r.tLast!), 0.9)}, q99 ${q(esc.map((r) => r.tLast!), 0.99)}; detection lag t − tLast q50 ${q(esc.map((r) => r.t - r.tLast!), 0.5).toFixed(1)}, q90 ${q(esc.map((r) => r.t - r.tLast!), 0.9).toFixed(1)}; mean ms ${(esc.reduce((a, r) => a + r.ms, 0) / esc.length).toFixed(0)}`);
  console.log(`  diverged ${div.length}: tDiv q10 ${q(div.map((r) => r.tDiv!), 0.1)}, q50 ${q(div.map((r) => r.tDiv!), 0.5)}, q90 ${q(div.map((r) => r.tDiv!), 0.9)}; mean ms ${(div.reduce((a, r) => a + r.ms, 0) / Math.max(1, div.length)).toFixed(0)}; no escape by 1000: ${none.length}, mean ms ${(none.reduce((a, r) => a + r.ms, 0) / Math.max(1, none.length)).toFixed(0)}`);
  const caps: Record<string, unknown> = {};
  const capLine: string[] = [];
  for (const Tc of [100, 200, 300, 500]) {
    let saved = 0, lost = 0;
    for (const r of recs) { const tEnd = r.code === 3 ? r.tDiv! : r.t; if (tEnd > Tc) saved += r.ms * (1 - Tc / tEnd); }
    for (const r of esc) if (r.t > Tc) lost++;
    caps[Tc] = { cpuSaved: saved / msAll, escapesLost: lost / esc.length };
    capLine.push(`T ${Tc}: −${(100 * saved / msAll).toFixed(0)}% CPU, −${(100 * lost / esc.length).toFixed(1)}% escapes`);
  }
  console.log("  time cap: " + capLine.join("; "));
  // syzygy volume after tLast (what the compact record drops)
  const nS = recs.reduce((a, r) => a + r.nsyz, 0), nA = esc.reduce((a, r) => a + r.nAfter, 0);
  console.log(`  syzygies stored ${nS} (${(nS / recs.length).toFixed(0)}/start); after tLast in escapes ${(100 * nA / nS).toFixed(0)}%`);
  res.time = { escTLast: [0.5, 0.9, 0.99].map((p) => q(esc.map((r) => r.tLast!), p)), lag: [0.5, 0.9].map((p) => q(esc.map((r) => r.t - r.tLast!), p)), tDiv: [0.1, 0.5, 0.9].map((p) => q(div.map((r) => r.tDiv!), p)), caps };

  // components on the fine grid
  const z = ZOOM[set.replace("zoom-", "")];
  const ij = (r: C): [number, number] => z ? [Math.round(((r.k - 513 - z[0]) * z[3]) / z[2] - 0.5), Math.round(((511 - r.l - z[1]) * z[3]) / z[2] - 0.5)] : [r.k, r.l];
  const W = 4096, L = new Map<number, string>();
  for (const r of recs) { const [i, j] = ij(r); L.set(i * W + j, lab(r)); }
  const comp = new Map<number, number>(), size: number[] = [];
  for (const [c, l] of L) {
    if (l === "X" || comp.has(c)) continue;
    const id = size.length, st = [c]; comp.set(c, id); let n = 0;
    while (st.length) { const x = st.pop()!; n++; for (const y of [x - W, x + W, x - 1, x + 1]) if (!comp.has(y) && L.get(y) === l) { comp.set(y, id); st.push(y); } }
    size.push(n);
  }
  const bins = [1, 4, 16, 64, 256, 1024, Infinity], hist = (keys: number[]) => {
    const h = bins.map(() => 0); for (const c of keys) { const s = size[comp.get(c)!]!; h[bins.findIndex((b) => s <= b)]!++; } return h.map((x) => x / Math.max(1, keys.length));
  };
  const allEsc = [...comp.keys()];
  // escapes inside all-X base cells
  const off = z ? 0 : 1, inside: number[] = [];
  for (const c of allEsc) {
    const i = Math.floor(c / W), j = c % W, i0 = off + Math.floor((i - off) / S) * S, j0 = off + Math.floor((j - off) / S) * S;
    if (i === i0 && j === j0) continue;
    const cs = [[i0, j0], [i0 + S, j0], [i0, j0 + S], [i0 + S, j0 + S]].map(([a, b]) => L.get(a! * W + b!));
    if (cs.every((x) => x === undefined || x === "X") && cs.some((x) => x === "X")) inside.push(c);
  }
  const fmt = (h: number[]) => h.map((x, b) => `≤${bins[b] === Infinity ? "∞" : bins[b]}: ${(100 * x).toFixed(0)}%`).join("  ");
  console.log(`  escape area by component size:          ${fmt(hist(allEsc))}`);
  console.log(`  escapes in all-chaos cells (${(100 * inside.length / allEsc.length).toFixed(1)}% of escapes): ${fmt(hist(inside))}`);
  res.components = { bins: bins.map(String), all: hist(allEsc), insideChaosCells: hist(inside), insideShare: inside.length / allEsc.length };
  out[set] = res;
}
mkdirSync(new URL("analysis/", root), { recursive: true });
writeFileSync(new URL(`analysis/profile-S${S}.json`, root), JSON.stringify(out, null, 1));
