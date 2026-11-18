// The cylinder sets on the whole space of triangle shapes (the paper's §6).
//
// The disc is the upper hemisphere of the shape sphere seen from above: the
// center is the equilateral triangle L, the rim the collinear triangles, with
// the binary collisions B and Euler points E on it. Every triangle is a
// relabelled, perhaps mirrored, copy of one in the Anosova domain, so the
// census of the domain gives the syzygy word of every triangle: fold the disc
// onto the domain, read the word there, and rename its bodies.
//
// Two small discs show the first letter and the first two letters (the paper's
// two hand-drawn pictures); the large one draws every border up to --depth,
// heavier the earlier the letter at which the words first differ.
//
//   node figures/cylinder-disc.ts [ink | color] [--depth=12] [--fill=6]

import { ThreeBodyShape } from "../src/index.ts";
import { Census } from "./lib/census.ts";
import { coarsen, connectedParts, dataUrl, roomiestSpots } from "./lib/raster.ts";
import { done, writeFigure } from "./lib/render.ts";
import { colorOfName, FONT, INK, INK_SOFT, PAPER, PAPER_NAME, rgb, TEXT_WIDTH, tint } from "./lib/style.ts";
import { attrs, label, svgDocument } from "./lib/svg.ts";
import { RENAMINGS, wordMap, type Sample, type Sampler } from "./lib/word-map.ts";

const args = process.argv.slice(2);
const option = (name: string, fallback: number): number => {
  const a = args.find((s) => s.startsWith(`--${name}=`));
  return a ? Number(a.split("=")[1]) : fallback;
};
const STYLE = args.includes("ink") ? "ink" : "color";
const DEPTH = option("depth", 12), FILL_AT = option("fill", 6);

const census = new Census();
const shape = new ThreeBodyShape([1, 1, 1]);
const DOT = 72 / 600;
const BLANK = [236, 235, 230] as const;
const HOLE = 0.052; // the census left out a disc about the collision B of the domain

// ---- The disc and the shape sphere.
// A point (X, Y) of the unit disc is the shape s = (s1, s2, s3) with
// s1 + i s2 = e^{iα} (X − iY) and s3 = √(1 − X² − Y²) ≥ 0. The turn α and the
// flip put the collision of the paper's bodies 1 and 3 at the top and the Euler
// point E1 to its right, as in the paper's pictures.
const ALPHA = Math.PI / 6;
const toShape = (X: number, Y: number): [number, number, number] => [
  Math.cos(ALPHA) * X + Math.sin(ALPHA) * Y, Math.sin(ALPHA) * X - Math.cos(ALPHA) * Y, Math.sqrt(Math.max(0, 1 - X * X - Y * Y)),
];
const toDisc = (s: readonly number[]): [number, number] => [
  Math.cos(ALPHA) * s[0]! + Math.sin(ALPHA) * s[1]!, Math.sin(ALPHA) * s[0]! - Math.cos(ALPHA) * s[1]!,
];

/**
 * Fold a triangle onto the Anosova domain. There the longest side joins the
 * two bodies on the axis, and the third body is nearer the right-hand one. So:
 * find the longest side; its end farther from the third body goes to (−1/2, 0)
 * (the census's body 1), the other to (1/2, 0) (body 2), and the third body
 * lands at (x, |y|) (body 3).
 */
const q = new Float64Array(6);
function fold(s: readonly [number, number, number]): Sample {
  shape.configuration(s, 1, q);
  const d = (i: number, j: number) => Math.hypot(q[2 * i]! - q[2 * j]!, q[2 * i + 1]! - q[2 * j + 1]!);
  const d01 = d(0, 1), d02 = d(0, 2), d12 = d(1, 2);
  let free = 2;
  if (d02 >= d01 && d02 >= d12) free = 1; else if (d12 >= d01 && d12 >= d02) free = 0;
  const [a, b] = [0, 1, 2].filter((i) => i !== free) as [number, number];
  const [left, right] = d(a, free) >= d(b, free) ? [a, b] : [b, a];
  // Coordinates of the free body in the frame with `left` at (−1/2, 0), `right` at (1/2, 0).
  const ex = q[2 * right]! - q[2 * left]!, ey = q[2 * right + 1]! - q[2 * left + 1]!, L2 = ex * ex + ey * ey;
  const fx = q[2 * free]! - (q[2 * left]! + q[2 * right]!) / 2, fy = q[2 * free + 1]! - (q[2 * left + 1]! + q[2 * right + 1]!) / 2;
  const x = (fx * ex + fy * ey) / L2, y = Math.abs(fx * ey - fy * ex) / L2;
  // The census's bodies 1, 2, 3 are the paper's bodies PAPER_NAME[left], …
  const renaming = RENAMINGS.indexOf(`${PAPER_NAME[left]!}${PAPER_NAME[right]!}${PAPER_NAME[free]!}` as (typeof RENAMINGS)[number]);
  return { x: Math.max(0, x), y, renaming };
}

const discSampler: Sampler = (u, v) => {
  const X = 2 * u - 1, Y = 1 - 2 * v;
  return X * X + Y * Y <= 1 ? fold(toShape(X, Y)) : null;
};

const WASH = [1, 2, 3].map((name) => rgb(tint(colorOfName(name), 0.52)));
const lineWidth = (j: number): number => Math.max(0.07, 0.95 * 0.7 ** (j - 1));
const lineInk = (j: number): number => Math.max(0.42, 1 - 0.045 * (j - 1));

/** A disc of the given diameter (points) at (left, top): borders to `depth`, wash by letter `fillAt` (0: none). */
function disc(left: number, top: number, diameter: number, depth: number, fillAt: number, labelLetters: number): string[] {
  const dots = Math.round(diameter / DOT), out: string[] = [];
  const map = wordMap(census, {
    sampler: discSampler, width: dots, height: dots, supersample: 2, zoom: 5, depth,
    lineRadius: (j) => lineWidth(j) / 2 / DOT, lineInk,
    fill: (word) => (fillAt === 0 ? [255, 255, 255] : word.length < fillAt ? null : WASH[Number(word[fillAt - 1]) - 1]!),
    ink: rgb(INK), blank: BLANK,
    omit: (x, y) => Math.hypot(x - 0.5, y) < HOLE,
  });
  const cx = left + diameter / 2, cy = top + diameter / 2, id = `disc-${Math.round(left)}-${Math.round(top)}`;
  out.push(`<defs><clipPath id="${id}"><circle${attrs({ cx, cy, r: diameter / 2 })}/></clipPath></defs>`);
  out.push(`<image${attrs({ x: left, y: top, width: diameter, height: diameter, "clip-path": `url(#${id})` })} href="${dataUrl(map.image)}"/>`);
  out.push(`<circle${attrs({ cx, cy, r: diameter / 2, fill: "none", stroke: INK, "stroke-width": 0.7 })}/>`);

  // Words of `labelLetters` letters, where their sets have room.
  if (labelLetters > 0) {
    const idOf = new Float64Array(dots * dots), inside = new Uint8Array(dots * dots);
    for (let y = 0; y < dots; y++) for (let x = 0; x < dots; x++) {
      const word = map.wordAt(x, y);
      if (word.length >= labelLetters) { inside[y * dots + x] = 1; idOf[y * dots + x] = Number(word.slice(0, labelLetters)); }
    }
    const { parts } = connectedParts(coarsen({ width: dots, height: dots, id: idOf, inside }, 2));
    const perSample = diameter / parts.width;
    for (const spot of roomiestSpots(parts).values()) {
      if (spot.room * perSample < 6) continue;
      const text = map.wordAt(spot.x * 2, spot.y * 2).slice(0, labelLetters);
      out.push(label(left + (spot.x + 0.5) * perSample, top + (spot.y + 0.5) * perSample + 0.34 * FONT.label, text, { anchor: "middle", halo: fillAt === 0 || depth > labelLetters }));
    }
  }
  return out;
}

/** Names of the special points around a disc's rim, and L at its center. */
function rimLabels(left: number, top: number, diameter: number, size: number): string[] {
  const out: string[] = [], cx = left + diameter / 2, cy = top + diameter / 2, R = diameter / 2;
  const special = shape.specialPoints();
  const put = (s: readonly number[], text: string, fill: string) => {
    const [X, Y] = toDisc(s);
    out.push(`<circle${attrs({ cx: cx + R * X, cy: cy - R * Y, r: 1.5, fill, stroke: PAPER, "stroke-width": 0.5 })}/>`);
    out.push(label(cx + (R + 0.95 * size) * X, cy - (R + 0.95 * size) * Y + 0.34 * size, text, { anchor: "middle", size, fill: INK_SOFT }));
  };
  for (const c of special.collisions) put(c.s, `B_{${c.pair.map((b) => PAPER_NAME[b]!).sort().join("")}}`, INK);
  for (const e of special.euler) put(e.s, `E_${PAPER_NAME[e.middle]!}`, colorOfName(PAPER_NAME[e.middle]!));
  return out;
}

// ---------------------------------------------------------------- layout
const SMALL = 92, BIG = 226, RIM = 13;
const W = TEXT_WIDTH, H = BIG + 2 * RIM + 4;
const bigLeft = W - BIG - RIM - 4, bigTop = RIM + 2;
const smallLeft = 16, gap = (H - 2 * SMALL - 2 * 12) / 3;

const out: string[] = [];
const color = STYLE === "color";
// The first letter, and the first two.
[1, 2].forEach((k, i) => {
  const top = gap + 12 + i * (SMALL + gap + 12);
  out.push(...disc(smallLeft, top, SMALL, k, color ? k : 0, k));
  out.push(label(smallLeft + SMALL / 2, top - 5.5, k === 1 ? "\\text{first syzygy}" : "\\text{first two syzygies}", { anchor: "middle", size: FONT.small, fill: INK_SOFT }));
});
// Every border up to DEPTH.
out.push(...disc(bigLeft, bigTop, BIG, DEPTH, color ? FILL_AT : 0, 0));
out.push(...rimLabels(bigLeft, bigTop, BIG, FONT.small));
out.push(`<circle${attrs({ cx: bigLeft + BIG / 2, cy: bigTop + BIG / 2, r: 1.5, fill: INK, stroke: PAPER, "stroke-width": 0.5 })}/>`);
out.push(label(bigLeft + BIG / 2 + 5, bigTop + BIG / 2 - 5, "L", { size: FONT.label }));

await writeFigure(`cylinder-disc-${STYLE}`, svgDocument(W, H, out.join("\n")));
await done();
