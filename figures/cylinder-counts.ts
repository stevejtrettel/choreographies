// How many cylinder sets are there? For each k, on a logarithmic scale:
//
//   - the k-cylinder sets found in the Anosova domain: the different beginnings
//     of length k among the census's words;
//   - those of them without a repeated letter ("reduced" words, like 1321 but
//     not 1311);
//   - the ceiling for the latter, 2^(k−2): in the domain every word begins 13
//     (or 11), and each later letter of a reduced word is one of two;
//   - the effective number of sets, 2^H, where H is the entropy (in bits) of the
//     sets' areas: the number of equal sets that would be as hard to guess.
//
// The counts are lower bounds, and the gray bands show how much they depend on
// the sampling: the band runs from the count on a coarse uniform grid (spacing
// 0.0004) up to the count over every start of the census (down to 0.00004 at the
// borders). Thin sets are missed by coarse sampling; the effective number, which
// weighs sets by area, does not notice.
//
//   node figures/cylinder-counts.ts [--letters=20]
//
// Counting on the whole disc of triangles instead multiplies every curve by 6.

import { readFileSync } from "node:fs";

import { inDomain } from "../src/index.ts";
import { Census, S } from "./lib/census.ts";
import { done, writeFigure } from "./lib/render.ts";
import { FONT, INK, INK_SOFT, PAPER, RULE, TEXT_WIDTH } from "./lib/style.ts";
import { attrs, label, n, svgDocument } from "./lib/svg.ts";

const K = Number(process.argv.find((s) => s.startsWith("--letters="))?.split("=")[1] ?? 20);
const reduced = (word: string): boolean => !/(.)\1/.test(word);
/**
 * Inside the domain the first syzygy has the free body in the middle (the
 * census's body 3). The census has one word that begins otherwise, at three
 * starts within 0.00004 of the arc that bounds the domain, where the first
 * syzygy is a collision: it is left out.
 */
const counted = (word: string): boolean => word.startsWith("3");

// ---- Every start of the census: the different beginnings of each length.
const file = JSON.parse(readFileSync(new URL("../data/census/words.json", import.meta.url), "utf8")) as { words: [string, number, number][] };
const found: number[] = [], foundReduced: number[] = [];
for (let k = 1; k <= K; k++) {
  const beginnings = new Set<string>();
  for (const [word] of file.words) if (word.length >= k && counted(word)) beginnings.add(word.slice(0, k));
  found.push(beginnings.size);
  foundReduced.push([...beginnings].filter(reduced).length);
}

// ---- A uniform grid (the census tiles at one zoom): counts again, and the area of each set.
function onGrid(zoom: number): { sets: number[]; reducedSets: number[]; entropy: number[] } {
  const census = new Census(), p = Census.pixel(zoom), W = Math.floor(0.5 / p), H = Math.floor(S / p);
  const pixels: Map<string, number>[] = Array.from({ length: K }, () => new Map<string, number>());
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = (i + 0.5) * p, y = S - (j + 0.5) * p;
    if (!inDomain(x, y)) continue;
    const index = census.wordIndex(x, y, zoom);
    if (index < 0) continue;
    const word = census.words[index]!;
    if (!counted(word)) continue;
    for (let k = 1; k <= Math.min(K, word.length); k++) {
      const key = word.slice(0, k), m = pixels[k - 1]!;
      m.set(key, (m.get(key) ?? 0) + 1);
    }
  }
  const sets: number[] = [], reducedSets: number[] = [], entropy: number[] = [];
  for (const m of pixels) {
    let total = 0, h = 0;
    for (const v of m.values()) total += v;
    for (const v of m.values()) h -= (v / total) * Math.log2(v / total);
    sets.push(m.size); reducedSets.push([...m.keys()].filter(reduced).length); entropy.push(h);
  }
  return { sets, reducedSets, entropy };
}
const coarse = onGrid(3), fine = onGrid(4);
const effective = fine.entropy.map((h) => 2 ** h);
const ceiling = Array.from({ length: K }, (_, i) => (i === 0 ? 1 : 2 ** (i - 1)));

console.log("k   sets found   without a repeat   ceiling 2^(k-2)   entropy (bits)   effective number");
for (let i = 0; i < K; i++) {
  console.log(`${String(i + 1).padStart(2)}  ${String(found[i]).padStart(7)} (${coarse.sets[i]} coarse)  ${String(foundReduced[i]).padStart(6)} (${coarse.reducedSets[i]} coarse)  ${String(ceiling[i]).padStart(8)}  ${fine.entropy[i]!.toFixed(2).padStart(8)}  ${effective[i]!.toFixed(1).padStart(8)}`);
}
const slope = (fine.entropy[K - 1]! - fine.entropy[9]!) / (K - 10);
console.log(`entropy grows by ${slope.toFixed(3)} bits per letter from k = 10 to ${K}: a factor ${(2 ** slope).toFixed(2)} per letter`);

// ---------------------------------------------------------------- the chart
const W = TEXT_WIDTH, H = 214;
const plot = { left: 30, top: 14, width: 214, height: 172 };
const decades = Math.ceil(Math.log10(ceiling[K - 1]!));
const X = (k: number) => plot.left + ((k - 1) / (K - 1)) * plot.width;
const Y = (count: number) => plot.top + plot.height * (1 - Math.log10(Math.max(1, count)) / decades);
const out: string[] = [];

// Grid and axes: a line per power of ten, a tick per two letters.
for (let d = 0; d <= decades; d++) {
  out.push(`<line${attrs({ x1: plot.left, y1: Y(10 ** d), x2: plot.left + plot.width, y2: Y(10 ** d), stroke: d === 0 ? INK_SOFT : RULE, "stroke-width": d === 0 ? 0.5 : 0.3 })}/>`);
  out.push(label(plot.left - 5, Y(10 ** d) + 2.4, d === 0 ? "1" : d === 1 ? "10" : `10^${d}`, { anchor: "end", size: FONT.small, fill: INK_SOFT }));
}
for (let k = 2; k <= K; k += 2) {
  out.push(`<line${attrs({ x1: X(k), y1: Y(1), x2: X(k), y2: Y(1) + 3, stroke: INK_SOFT, "stroke-width": 0.5 })}/>`);
  out.push(label(X(k), Y(1) + 11, `${k}`, { anchor: "middle", size: FONT.small, fill: INK_SOFT }));
}
out.push(label(plot.left + plot.width / 2, Y(1) + 22, "\\text{number of syzygies }k", { anchor: "middle", size: FONT.small, fill: INK_SOFT }));
out.push(label(plot.left - 22, plot.top - 4, "\\text{number of sets}", { size: FONT.small, fill: INK_SOFT }));

const points = (values: readonly number[]) => values.map((v, i) => `${n(X(i + 1))},${n(Y(v))}`).join(" ");
/** The band between two counts: how far the count depends on the sampling. */
const band = (low: readonly number[], high: readonly number[]) =>
  `<polygon points="${points(high)} ${low.map((v, i) => `${n(X(i + 1))},${n(Y(v))}`).reverse().join(" ")}" fill="#000000" fill-opacity="0.09"/>`;
const line = (values: readonly number[], style: Record<string, string | number>) =>
  `<polyline points="${points(values)}"${attrs({ fill: "none", stroke: INK, "stroke-width": 0.9, "stroke-linejoin": "round", ...style })}/>`;
const markers = (values: readonly number[], fill: string) =>
  values.map((v, i) => `<circle${attrs({ cx: X(i + 1), cy: Y(v), r: 1.5, fill, stroke: INK, "stroke-width": 0.6 })}/>`).join("");

const ACCENT = "#8e3b8c"; // not a body's color: this curve is not about a body
out.push(line(ceiling, { stroke: INK_SOFT, "stroke-width": 0.6, "stroke-dasharray": "3 2" }));
out.push(band(coarse.sets, found), band(coarse.reducedSets, foundReduced));
out.push(line(found, {}), markers(found, PAPER));
out.push(line(foundReduced, {}), markers(foundReduced, INK));
out.push(line(effective, { stroke: ACCENT, "stroke-width": 1.1 }));

// Each curve's name, at its right end.
const right = plot.left + plot.width + 7;
const name = (value: number, lines: string[], fill = INK) => lines.forEach((text, i) =>
  out.push(label(right, Y(value) + 2.6 + i * 8.5 - (lines.length - 1) * 4.2, text, { size: FONT.small, fill })));
name(ceiling[K - 1]!, ["\\text{every word without}", "\\text{a repeat, }2^{k−2}"], INK_SOFT);
name(found[K - 1]!, ["\\text{sets found}"]);
name(foundReduced[K - 1]!, ["\\text{sets found, word}", "\\text{without a repeat}"]);
name(effective[K - 1]!, ["\\text{effective number, }2^H"]);

await writeFigure("cylinder-counts", svgDocument(W, H, out.join("\n")));
await done();
