// The cylinder sets of the first few syzygies, one panel for each k, with their
// words written in: on the disc of triangle shapes (the pictures of the paper's
// §6, continued), or with `domain` on the Anosova domain (the paper's Fig. 5:
// --k=3,4,7).
//
//   node figures/cylinder-discs.ts [domain] [checker | syzygy | last | family | none] [--k=1,2,3,4] [--columns=2]
//
// The coloring (see lib/word-color.ts):
//   checker  the hue is the body in the middle at syzygy k, in a pale or a deep
//            shade that changes across every border, so neighboring sets always
//            look different (default)
//   syzygy   the same hue, with a brightness that varies within a set: where the
//            middle body is between the other two (needs data/syzygy-map/)
//   last     the hue alone
//   family   the hue of the first letter throughout, shaded by the later ones
//   none     lines and words only

import { Census } from "./lib/census.ts";
import { done, writeFigure } from "./lib/render.ts";
import { drawDisc, drawDomain, rimLabels } from "./lib/shape-disc.ts";
import { FONT, glow, INK_SOFT, TEXT_WIDTH } from "./lib/style.ts";
import { attrs, label, svgDocument } from "./lib/svg.ts";
import { SyzygyMap } from "./lib/syzygy-map.ts";
import { RATIO_DEEP, syzygyFill, wordFill, type Coloring } from "./lib/word-color.ts";

const args = process.argv.slice(2);
const option = (name: string, fallback: string): string => args.find((s) => s.startsWith(`--${name}=`))?.split("=")[1] ?? fallback;
const COLORING: Coloring = (["syzygy", "last", "family", "none"] as const).find((c) => args.includes(c)) ?? "checker";
const DOMAIN = args.includes("domain");
const KS = option("k", DOMAIN ? "3,4,7" : "1,2,3,4").split(",").map(Number);
const COLUMNS = Number(option("columns", DOMAIN ? String(KS.length) : "2"));

// A panel is a cell: the disc (or the domain) with room around it for the rim's names.
const RIM = DOMAIN ? 10 : 14, TITLE = 11, GAP = 8, KEY = COLORING === "syzygy" ? 44 : 0;
const cell = (TEXT_WIDTH - (COLUMNS - 1) * GAP) / COLUMNS, diameter = cell - 2 * RIM;
const cellHeight = DOMAIN ? diameter * Math.sqrt(3) + 2 * RIM : cell;
const rows = Math.ceil(KS.length / COLUMNS);
const W = TEXT_WIDTH, H = rows * (TITLE + cellHeight) + (rows - 1) * GAP + KEY;

const census = new Census();
const syzygyMap = COLORING === "syzygy" ? new SyzygyMap() : null;
const out: string[] = [];
KS.forEach((k, i) => {
  const left = (i % COLUMNS) * (cell + GAP) + RIM, top = Math.floor(i / COLUMNS) * (TITLE + cellHeight + GAP) + TITLE + RIM;
  out.push(...(DOMAIN ? drawDomain : drawDisc)(census, {
    left, top, diameter, depth: k, fill: COLORING === "syzygy" ? syzygyFill(syzygyMap!, k) : wordFill(COLORING, k),
    // Words are written in while most sets have room for theirs: up to five letters.
    labelLetters: k <= 5 ? k : 0, labelSize: k <= 2 ? FONT.label : k === 3 ? FONT.small : FONT.tiny,
    thinnest: 0.2,
  }));
  if (!DOMAIN) out.push(...rimLabels(left, top, diameter, FONT.tiny));
  out.push(label(left + diameter / 2, top - RIM - 1.5, `k = ${k}`, { anchor: "middle", size: FONT.label }));
});

// The key to the "syzygy" coloring: one bar per middle body, deep to pale, over a
// shared scale of ρ (where the middle body is between the other two).
if (COLORING === "syzygy") {
  const BAR = 150, x0 = (W - BAR) / 2, top = H - KEY + 6, low = Math.log10(RATIO_DEEP), high = Math.log10(0.5);
  const hex = (c: readonly number[]) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
  [1, 2, 3].forEach((name, i) => {
    const stops = Array.from({ length: 11 }, (_, s) => `<stop offset="${s / 10}" stop-color="${hex(glow(name, s / 10))}"/>`).join("");
    out.push(`<defs><linearGradient id="key${name}">${stops}</linearGradient></defs>`);
    out.push(`<rect${attrs({ x: x0, y: top + i * 6.5, width: BAR, height: 5.5, fill: `url(#key${name})` })}/>`);
    out.push(label(x0 - 4, top + i * 6.5 + 4.9, `${name}`, { anchor: "end", size: FONT.tiny, fill: INK_SOFT }));
  });
  out.push(label(x0 - 13, top + 11.4, "\\text{middle body}", { anchor: "end", size: FONT.small, fill: INK_SOFT }));
  const ticks: [number, string][] = [[low, `≤10^{${low}}`], [-3, "10^{−3}"], [-2, "10^{−2}"], [-1, "10^{−1}"], [high, "1/2"]];
  for (const [value, text] of ticks) {
    const x = x0 + ((value - low) / (high - low)) * BAR, y = top + 3 * 6.5;
    out.push(`<line${attrs({ x1: x, y1: y, x2: x, y2: y + 2.5, stroke: INK_SOFT, "stroke-width": 0.4 })}/>`);
    out.push(label(x, y + 9.5, text.replace("-", "−"), { anchor: "middle", size: FONT.tiny, fill: INK_SOFT }));
  }
  out.push(label(x0 + BAR + 8, top + 11.4, "ρ", { size: FONT.label, fill: INK_SOFT }));
}

await writeFigure(`cylinder-${DOMAIN ? "domains" : "discs"}-${KS.join("")}-${COLORING}`, svgDocument(W, H, out.join("\n")));
await done();
