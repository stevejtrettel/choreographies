// V3 of docs/plans/escape-wedge.md: rotation check of the wedge geometry.
// 300 random wedge nodes the cheap pass trusted are rerun (cheap pass, same code) from the
// start rotated by +120° on the disk (not a grid node). Equal masses: the rotated start is the
// same motion with the bodies relabelled by one fixed cyclic permutation, so every escaping
// body must map by that one permutation.
//
//   node --experimental-strip-types slop/escape-wedge-v3.ts     → output/escape-wedge/v3.jsonl

import { readFileSync, writeFileSync } from "node:fs";
import { classifyShape, lambertToShape } from "./escape-sphere.ts";
import { wedgeUV } from "./escape-wedge.ts";

const root = new URL("../output/escape-wedge/", import.meta.url);
const recs = readFileSync(new URL("stage1.jsonl", root), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const trusted = recs.filter((r) => r.code < 3);
let seed = 20261120;
const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const pick = new Set<number>();
while (pick.size < 300) pick.add(Math.floor(rand() * trusted.length));
const out: object[] = [];
const map = new Map<string, number>();
for (const idx of pick) {
  const r = trusted[idx]!, [u, v] = wedgeUV(r.k, r.l), c = Math.cos((2 * Math.PI) / 3), s = Math.sin((2 * Math.PI) / 3);
  const rr = classifyShape([1, 1, 1], lambertToShape(c * u - s * v, s * u + c * v), r.k, r.l);
  out.push({ k: r.k, l: r.l, body: r.code, rotCode: rr.code });
  const key = `${r.code}->${rr.code}`; map.set(key, (map.get(key) ?? 0) + 1);
}
writeFileSync(new URL("v3.jsonl", root), out.map((o) => JSON.stringify(o)).join("\n") + "\n");
console.log("original body -> rotated verdict (3+ = not trusted):", Object.fromEntries([...map].sort()));
