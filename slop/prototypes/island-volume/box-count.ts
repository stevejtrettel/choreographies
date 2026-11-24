// Does the island's family of stored tori fill a 4D region of the İ = 0 section, or is it too
// thinly sampled to tell? Box counting: cut the section into k⁴ cells (each coordinate scaled to the
// tori's range), count the cells the tori's points hit, for k = 4 … 128. A thick 4D region gives
// count ∝ k⁴ (local slope 4); one torus gives slope 2; a sampled family of tori goes 4 → 2 once the
// cells are finer than the spacing between neighboring tori. Where that happens says how finely the
// survey resolves the region.
// Run: node slop/prototypes/island-volume/box-count.ts
// Uses the survey's grid and fine starts (not the line y = 0: collinear starts stay collinear, their
// tori lie in the 2D plane y′ = ẏ′ = 0).

import { readFileSync, existsSync } from "node:fs";

const dir = new URL("../../../output/section/survey/island/", import.meta.url).pathname;
const rows = readFileSync(dir + "results.jsonl", "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const stable = rows.filter((r) => r.stopped === "returns" && (r.phase === "grid" || r.phase === "fine"));
console.log(`stable starts off the line: ${stable.length} (grid ${stable.filter((r) => r.phase === "grid").length}, fine ${stable.filter((r) => r.phase === "fine").length})`);

const tori: Float32Array[] = [];
for (const r of stable) {
  const f = `${dir}orbits/${r.id}.bin`;
  if (existsSync(f)) { const b = readFileSync(f); tori.push(new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4)); }
}
const total = tori.reduce((s, t) => s + t.length / 4, 0);
console.log(`tori loaded: ${tori.length}, points: ${total.toLocaleString()}`);

// Each coordinate scaled to [0, 1) over all points.
const lo = [Infinity, Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity, -Infinity];
for (const t of tori) for (let k = 0; k < t.length; k += 4) for (let i = 0; i < 4; i++) { lo[i] = Math.min(lo[i]!, t[k + i]!); hi[i] = Math.max(hi[i]!, t[k + i]!); }
console.log("ranges:", lo.map((l, i) => `[${l.toExponential(2)}, ${hi[i]!.toExponential(2)}]`).join(" "));

function count(set: Float32Array[], k: number): number {
  const bits = new Uint8Array(Math.ceil(k ** 4 / 8)); let n = 0;
  const cell = (v: number, i: number) => Math.min(k - 1, Math.floor(((v - lo[i]!) / (hi[i]! - lo[i]!)) * k));
  for (const t of set) for (let p = 0; p < t.length; p += 4) {
    const c = ((cell(t[p]!, 0) * k + cell(t[p + 1]!, 1)) * k + cell(t[p + 2]!, 2)) * k + cell(t[p + 3]!, 3);
    if (!(bits[c >> 3]! & (1 << (c & 7)))) { bits[c >> 3]! |= 1 << (c & 7); n++; }
  }
  return n;
}

const ks = [4, 6, 8, 12, 16, 24, 32, 48, 64, 96, 128];
const one = [tori[Math.floor(tori.length / 2)]!]; // a single torus, for comparison
let prev: [number, number, number] | null = null;
console.log("\n   k   cells(all)   slope   cells(one torus)  slope");
for (const k of ks) {
  const a = count(tori, k), b = count(one, k);
  const s = prev ? [Math.log(a / prev[1]) / Math.log(k / prev[0]), Math.log(b / prev[2]) / Math.log(k / prev[0])] : [NaN, NaN];
  console.log(`${String(k).padStart(4)} ${a.toLocaleString().padStart(12)}   ${s[0]!.toFixed(2).padStart(5)}   ${b.toLocaleString().padStart(14)}   ${s[1]!.toFixed(2).padStart(5)}`);
  prev = [k, a, b];
}
