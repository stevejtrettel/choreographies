// Where the free fall first "stutters": the first letter k at which a start's syzygy word repeats
// the letter before it (the same body in the middle at two syzygies in a row, …11, …22 or …33).
// On the Anosova domain, from the census: each start colored by that k, up to K letters. White: no
// stutter in the first K letters; gray: the word is trusted to fewer letters than its first stutter
// would need. The sliver 11 next to the left edge (the paper's §6) is the stutter at k = 2.
//
//   node figures/stutter-map.ts [--k=17]

import { Census } from "./lib/census.ts";
import { done, writeFigure } from "./lib/render.ts";
import { drawDomain } from "./lib/shape-disc.ts";
import { FONT, INK, INK_SOFT, STROKE, TEXT_WIDTH } from "./lib/style.ts";
import { attrs, label, svgDocument } from "./lib/svg.ts";

const args = process.argv.slice(2);
const K = Number(args.find((s) => s.startsWith("--k="))?.split("=")[1] ?? "17");

// Viridis, sampled: early stutters dark, late ones light.
const VIRIDIS = [[68, 1, 84], [72, 40, 120], [62, 74, 137], [49, 104, 142], [38, 130, 142], [31, 158, 137], [53, 183, 121], [109, 205, 89], [180, 222, 44], [253, 231, 37]];
function ramp(t: number): [number, number, number] {
  const s = Math.min(1, Math.max(0, t)) * (VIRIDIS.length - 1), i = Math.min(VIRIDIS.length - 2, Math.floor(s)), f = s - i;
  return [0, 1, 2].map((c) => Math.round(VIRIDIS[i]![c]! * (1 - f) + VIRIDIS[i + 1]![c]! * f)) as [number, number, number];
}
const colorOf = (k: number) => ramp((k - 2) / (K - 2));

/** The first k (2 … K) at which letter k repeats letter k − 1; 0: none in the first K; −1: the word stops first. */
function firstStutter(word: string): number {
  for (let k = 2; k <= Math.min(K, word.length); k++) if (word[k - 1] === word[k - 2]) return k;
  return word.length >= K ? 0 : -1;
}

// Layout, in points: the domain on the left, the key on the right.
const WIDTH = 190, LEFT = 22, TOP = 8, HEIGHT = WIDTH * Math.sqrt(3);
const out: string[] = [];
const census = new Census();
out.push(...drawDomain(census, {
  left: LEFT, top: TOP, diameter: WIDTH, depth: 2,
  fill: (word) => { const k = firstStutter(word); return k < 0 ? null : k === 0 ? [255, 255, 255] : colorOf(k); },
  lineWidth: () => 0.25,
}));

// The key: one swatch per k.
const KX = LEFT + WIDTH + 40, KY = TOP + 20, SW = 9, ROW = 11.5;
out.push(label(KX, KY - 8, "\\text{first stutter at } k", { size: FONT.small, fill: INK }));
for (let k = 2; k <= K; k++) {
  const y = KY + (k - 2) * ROW;
  out.push(`<rect${attrs({ x: KX, y, width: SW, height: SW, fill: `rgb(${colorOf(k).join(",")})`, stroke: INK_SOFT, "stroke-width": STROKE.hair })}/>`);
  out.push(label(KX + SW + 5, y + 7.5, String(k), { size: FONT.small, fill: INK_SOFT }));
}
const yn = KY + (K - 1) * ROW + 4;
out.push(`<rect${attrs({ x: KX, y: yn, width: SW, height: SW, fill: "#ffffff", stroke: INK_SOFT, "stroke-width": STROKE.hair })}/>`);
out.push(label(KX + SW + 5, yn + 7.5, `\\text{none by } ${K}`, { size: FONT.small, fill: INK_SOFT }));
void INK;

await writeFigure(`stutter-map-${K}`, svgDocument(TEXT_WIDTH, TOP + HEIGHT + 16, out.join("\n")));
await done();
