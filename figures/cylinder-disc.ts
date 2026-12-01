// The cylinder sets on the whole space of triangle shapes, to a depth (the
// paper's §6, continued far past its two hand-drawn pictures).
//
// Two small discs show the first letter and the first two letters; the large
// one draws every border up to --depth, heavier the earlier the letter at which
// the words first differ. How the disc is made: lib/shape-disc.ts. The first
// few syzygies, one disc each with the words written in: cylinder-discs.ts.
//
//   node figures/cylinder-disc.ts [ink | color] [--depth=12] [--fill=6]
//
//   ink     lines only
//   color   the lines over a wash: the color of the body in the middle at the
//           syzygy number --fill (in the small discs: at syzygy 1 and 2)

import { Census } from "./lib/census.ts";
import { done, writeFigure } from "./lib/render.ts";
import { drawDisc, rimLabels } from "./lib/shape-disc.ts";
import { FONT, INK, INK_SOFT, PAPER, TEXT_WIDTH } from "./lib/style.ts";
import { attrs, label, svgDocument } from "./lib/svg.ts";
import { wordFill, type Coloring } from "./lib/word-color.ts";

const args = process.argv.slice(2);
const option = (name: string, fallback: number): number => {
  const a = args.find((s) => s.startsWith(`--${name}=`));
  return a ? Number(a.split("=")[1]) : fallback;
};
const STYLE = args.includes("ink") ? "ink" : "color";
const COLORING: Coloring = STYLE === "ink" ? "none" : "last";
const DEPTH = option("depth", 12), FILL_AT = option("fill", 6);

const census = new Census();
const SMALL = 92, BIG = 226, RIM = 13;
const W = TEXT_WIDTH, H = BIG + 2 * RIM + 4;
const bigLeft = W - BIG - RIM - 4, bigTop = RIM + 2;
const smallLeft = 16, gap = (H - 2 * SMALL - 2 * 12) / 3;

const out: string[] = [];
// The first letter, and the first two.
[1, 2].forEach((k, i) => {
  const top = gap + 12 + i * (SMALL + gap + 12);
  out.push(...drawDisc(census, { left: smallLeft, top, diameter: SMALL, depth: k, fill: wordFill(COLORING, k), labelLetters: k }));
  out.push(label(smallLeft + SMALL / 2, top - 5.5, k === 1 ? "\\text{first syzygy}" : "\\text{first two syzygies}", { anchor: "middle", size: FONT.small, fill: INK_SOFT }));
});
// Every border up to DEPTH.
out.push(...drawDisc(census, { left: bigLeft, top: bigTop, diameter: BIG, depth: DEPTH, fill: wordFill(COLORING, FILL_AT) }));
out.push(...rimLabels(bigLeft, bigTop, BIG, FONT.small));
out.push(`<circle${attrs({ cx: bigLeft + BIG / 2, cy: bigTop + BIG / 2, r: 1.5, fill: INK, stroke: PAPER, "stroke-width": 0.5 })}/>`);
out.push(label(bigLeft + BIG / 2 + 5, bigTop + BIG / 2 - 5, "L", { size: FONT.label }));

await writeFigure(`cylinder-disc-${STYLE}`, svgDocument(W, H, out.join("\n")));
await done();
