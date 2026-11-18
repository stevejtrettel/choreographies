// The cylinder sets of the first few syzygies on the disc of triangle shapes,
// one disc for each k, with their words written in (the pictures of the
// paper's §6, continued).
//
//   node figures/cylinder-discs.ts [last | family | none] [--k=1,2,3,4] [--columns=2]
//
// The coloring (see lib/word-color.ts):
//   last     the body in the middle at syzygy k
//   family   the hue of the first letter throughout, shaded by the later ones
//   none     lines and words only

import { Census } from "./lib/census.ts";
import { done, writeFigure } from "./lib/render.ts";
import { drawDisc, rimLabels } from "./lib/shape-disc.ts";
import { FONT, INK_SOFT, TEXT_WIDTH } from "./lib/style.ts";
import { label, svgDocument } from "./lib/svg.ts";
import { wordFill, type Coloring } from "./lib/word-color.ts";

const args = process.argv.slice(2);
const option = (name: string, fallback: string): string => args.find((s) => s.startsWith(`--${name}=`))?.split("=")[1] ?? fallback;
const COLORING: Coloring = args.includes("family") ? "family" : args.includes("none") ? "none" : "last";
const KS = option("k", "1,2,3,4").split(",").map(Number);
const COLUMNS = Number(option("columns", "2"));

const ORDINAL = ["", "first", "first two", "first three", "first four", "first five", "first six"];
const RIM = 12, TITLE = 11, GAP = 8;
const cell = (TEXT_WIDTH - (COLUMNS - 1) * GAP) / COLUMNS, diameter = cell - 2 * RIM;
const rows = Math.ceil(KS.length / COLUMNS);
const W = TEXT_WIDTH, H = rows * (TITLE + cell) + (rows - 1) * GAP;

const census = new Census();
const out: string[] = [];
KS.forEach((k, i) => {
  const left = (i % COLUMNS) * (cell + GAP) + RIM, top = Math.floor(i / COLUMNS) * (TITLE + cell + GAP) + TITLE + RIM;
  out.push(...drawDisc(census, {
    left, top, diameter, depth: k, fill: wordFill(COLORING, k),
    labelLetters: k, labelSize: k <= 2 ? FONT.label : k === 3 ? FONT.small : FONT.tiny,
  }));
  out.push(...rimLabels(left, top, diameter, FONT.tiny));
  const title = k === 1 ? "first syzygy" : `${ORDINAL[k] ?? `first ${k}`} syzygies`;
  out.push(label(left + diameter / 2, top - RIM - 1.5, `\\text{${title}}`, { anchor: "middle", size: FONT.small, fill: INK_SOFT }));
});

await writeFigure(`cylinder-discs-${COLORING}`, svgDocument(W, H, out.join("\n")));
await done();
