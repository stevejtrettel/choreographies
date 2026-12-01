// The disc of triangle shapes, and syzygy words on it.
//
// The disc is the upper hemisphere of the shape sphere seen from above: the
// center is the equilateral triangle L, the rim the collinear triangles, with
// the binary collisions B and Euler points E on it. Every triangle is a
// relabelled, perhaps mirrored, copy of one in the Anosova domain, so the
// census of the domain gives the syzygy word of every triangle: fold the disc
// onto the domain, read the word there, and rename its bodies.

import { ThreeBodyShape } from "../../src/index.ts";
import { Census } from "./census.ts";
import { coarsen, connectedParts, dataUrl, roomiestSpots } from "./raster.ts";
import { colorOfName, FONT, INK, INK_SOFT, PAPER, PAPER_NAME, rgb } from "./style.ts";
import { attrs, label } from "./svg.ts";
import { RENAMINGS, wordMap, type Sample, type Sampler, type WordMapOptions } from "./word-map.ts";

const shape = new ThreeBodyShape([1, 1, 1]);
const DOT = 72 / 600; //  one dot of the 600 dpi raster, in points
const BLANK = [236, 235, 230] as const;
const HOLE = 0.052; //    the census left out a disc about the collision B of the domain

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
 * A shape s of the code (src/coords/shape.ts) as a point of the shape sphere
 * as the paper draws it: the sphere whose view from above the north pole is
 * the disc here. Draw spheres through this, and a sphere seen from outside
 * agrees with the discs and with the Anosova plane (E1, then B13 to its right).
 */
export const paperSphere = (s: readonly number[]): [number, number, number] => [...toDisc(s), s[2]!];

/**
 * Fold a triangle onto the Anosova domain. There the longest side joins the
 * two bodies on the axis, and the third body is nearer the right-hand one. So:
 * find the longest side; its end farther from the third body goes to (−1/2, 0)
 * (the census's body 1), the other to (1/2, 0) (body 2), and the third body
 * lands at (x, |y|) (body 3). The words come out in the paper's body names.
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

/** The sampler of the whole disc, for wordMap. */
export const discSampler: Sampler = (u, v) => {
  const X = 2 * u - 1, Y = 1 - 2 * v;
  return X * X + Y * Y <= 1 ? fold(toShape(X, Y)) : null;
};

/** Border weights on a disc: widths in points, by the letter j at which words first differ. */
export const discLineWidth = (j: number): number => Math.max(0.07, 0.95 * 0.7 ** (j - 1));
export const discLineInk = (j: number): number => Math.max(0.42, 1 - 0.045 * (j - 1));

export interface DiscOptions {
  /** Top-left corner and diameter on the page, in points. */
  readonly left: number;
  readonly top: number;
  readonly diameter: number;
  /** Draw borders where words first differ at letters 1 … depth. */
  readonly depth: number;
  /** The fill for a start with this word (in the paper's body names); null: gray. See WordMapOptions.fill. */
  readonly fill: WordMapOptions["fill"];
  /** Write each set's word of this many letters where it has room (0: no words). */
  readonly labelLetters?: number;
  readonly labelSize?: number;
  /** A white edge around the words, for when lines run behind them. */
  readonly halo?: boolean;
  /** No border is drawn thinner than this (points). Default 0.07, a hairline. */
  readonly thinnest?: number;
}

/** A disc of triangle shapes with its cylinder sets, as SVG. */
export function drawDisc(census: Census, options: DiscOptions): string[] {
  const { left, top, diameter, depth } = options, letters = options.labelLetters ?? 0, size = options.labelSize ?? FONT.label;
  const dots = Math.round(diameter / DOT), out: string[] = [];
  const map = wordMap(census, {
    sampler: discSampler, width: dots, height: dots, supersample: 2, zoom: 5, depth,
    lineRadius: (j) => Math.max(options.thinnest ?? 0, discLineWidth(j)) / 2 / DOT, lineInk: discLineInk,
    fill: options.fill, ink: rgb(INK), blank: BLANK,
    omit: (x, y) => Math.hypot(x - 0.5, y) < HOLE,
  });
  const cx = left + diameter / 2, cy = top + diameter / 2, id = `disc-${Math.round(left)}-${Math.round(top)}`;
  out.push(`<defs><clipPath id="${id}"><circle${attrs({ cx, cy, r: diameter / 2 })}/></clipPath></defs>`);
  out.push(`<image${attrs({ x: left, y: top, width: diameter, height: diameter, "clip-path": `url(#${id})` })} href="${dataUrl(map.image)}"/>`);
  out.push(`<circle${attrs({ cx, cy, r: diameter / 2, fill: "none", stroke: INK, "stroke-width": 0.7 })}/>`);

  if (letters > 0) {
    // Each connected part of a set gets its word at its roomiest spot, if the word fits there.
    const idOf = new Float64Array(dots * dots), inside = new Uint8Array(dots * dots);
    for (let y = 0; y < dots; y++) for (let x = 0; x < dots; x++) {
      const word = map.wordAt(x, y);
      if (word.length >= letters) { inside[y * dots + x] = 1; idOf[y * dots + x] = Number(word.slice(0, letters)); }
    }
    const { parts } = connectedParts(coarsen({ width: dots, height: dots, id: idOf, inside }, 2));
    const perSample = diameter / parts.width;
    const need = 0.85 * Math.hypot(0.27 * size * letters, 0.36 * size) + 0.6; // most of the word's half-diagonal
    for (const spot of roomiestSpots(parts).values()) {
      if (spot.room * perSample < need) continue;
      const text = map.wordAt(spot.x * 2, spot.y * 2).slice(0, letters);
      out.push(label(left + (spot.x + 0.5) * perSample, top + (spot.y + 0.5) * perSample + 0.34 * size, text, { anchor: "middle", size, ...(options.halo ? { halo: true } : {}) }));
    }
  }
  return out;
}

/** The names of the collisions B and Euler points E around a disc's rim, with dots. */
export function rimLabels(left: number, top: number, diameter: number, size: number): string[] {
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
