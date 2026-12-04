// The disc of triangle shapes, and syzygy words on it.
//
// The disc is the upper hemisphere of the shape sphere seen from above: the
// center is the equilateral triangle L, the rim the collinear triangles, with
// the binary collisions B and Euler points E on it. Every triangle is a
// relabelled, perhaps mirrored, copy of one in the Anosova domain, so the
// census of the domain gives the syzygy word of every triangle: fold the disc
// onto the domain, read the word there, and rename its bodies.

import { DOMAIN_HEIGHT, foldTriangle, inDomain, ThreeBodyShape, type Fold } from "../../src/index.ts";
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
 * Fold a triangle onto the Anosova domain (foldTriangle, src/coords/anosova.ts). There the
 * longest side joins the two bodies on the axis, and the third body is nearer the
 * right-hand one: the end of the longest side farther from the third body is at (−1/2, 0)
 * (the census's body 1), the other at (1/2, 0) (body 2), and the third body at (x, |y|)
 * (body 3). The words come out in the paper's body names.
 */
const q = new Float64Array(6), folded: Fold = { x: 0, y: 0, perm: [0, 1, 2], mirrored: false };
function fold(s: readonly [number, number, number]): Sample {
  shape.configuration(s, 1, q);
  const { x, y, perm: [left, right, free] } = foldTriangle(q, folded);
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

/**
 * The Anosova domain with the words in the paper's body names: the census calls the bodies
 * at (−1/2, 0), (1/2, 0), (x, y) 1, 2, 3; the paper calls them PAPER_NAME[0], [1], [2].
 */
const PAPER_RENAMING = RENAMINGS.indexOf(PAPER_NAME.join("") as (typeof RENAMINGS)[number]);
export const domainSampler: Sampler = (u, v) => {
  const x = u * 0.5, y = (1 - v) * DOMAIN_HEIGHT;
  return inDomain(x, y) ? { x, y, renaming: PAPER_RENAMING } : null;
};

/** A disc of triangle shapes with its cylinder sets, as SVG. */
export function drawDisc(census: Census, options: DiscOptions): string[] {
  const { left, top, diameter } = options;
  const cx = left + diameter / 2, cy = top + diameter / 2, id = `disc-${Math.round(left)}-${Math.round(top)}`;
  const clip = `<clipPath id="${id}"><circle${attrs({ cx, cy, r: diameter / 2 })}/></clipPath>`;
  const outline = `<circle${attrs({ cx, cy, r: diameter / 2, fill: "none", stroke: INK, "stroke-width": 0.7 })}/>`;
  return drawRegion(census, options, discSampler, diameter, diameter, id, clip, outline);
}

/**
 * The Anosova domain with its cylinder sets, as SVG, `diameter` points wide (and √3 times
 * as tall), framed as in the paper's Fig. 2: corners E, B, L.
 */
export function drawDomain(census: Census, options: DiscOptions): string[] {
  const { left, top, diameter: width } = options, height = width * 2 * DOMAIN_HEIGHT;
  const X = (x: number) => left + (x / 0.5) * width, Y = (y: number) => top + (1 - y / DOMAIN_HEIGHT) * height;
  const id = `domain-${Math.round(left)}-${Math.round(top)}`, unit = 2 * width;
  const path = `M${X(0).toFixed(2)},${Y(0).toFixed(2)}L${X(0.5).toFixed(2)},${Y(0).toFixed(2)}A${unit.toFixed(2)},${unit.toFixed(2)} 0 0 0 ${X(0).toFixed(2)},${Y(DOMAIN_HEIGHT).toFixed(2)}Z`;
  const clip = `<clipPath id="${id}"><path d="${path}"/></clipPath>`;
  const corner = (x: number, y: number) => `<circle${attrs({ cx: X(x), cy: Y(y), r: 1.4, fill: INK, stroke: PAPER, "stroke-width": 0.5 })}/>`;
  const small = { size: FONT.small, fill: INK_SOFT } as const;
  const outline = `<path d="${path}"${attrs({ fill: "none", stroke: INK, "stroke-width": 0.7, "stroke-linejoin": "round" })}/>` +
    corner(0, 0) + corner(0.5, 0) + corner(0, DOMAIN_HEIGHT) +
    label(X(0) - 2.5, Y(0) + 8, "E", { anchor: "end", ...small }) +
    label(X(0.5) + 2.5, Y(0) + 8, "B", { anchor: "start", ...small }) +
    label(X(0) - 2.5, Y(DOMAIN_HEIGHT) + 2.5, "L", { anchor: "end", ...small });
  return drawRegion(census, options, domainSampler, width, height, id, clip, outline);
}

function drawRegion(census: Census, options: DiscOptions, sampler: Sampler, width: number, height: number, id: string, clip: string, outline: string): string[] {
  const { left, top, depth } = options, letters = options.labelLetters ?? 0, size = options.labelSize ?? FONT.label;
  const w = Math.round(width / DOT), h = Math.round(height / DOT), out: string[] = [];
  const map = wordMap(census, {
    sampler, width: w, height: h, supersample: 2, zoom: 5, depth,
    lineRadius: (j) => Math.max(options.thinnest ?? 0, discLineWidth(j)) / 2 / DOT, lineInk: discLineInk,
    fill: options.fill, ink: rgb(INK), blank: BLANK,
    omit: (x, y) => Math.hypot(x - 0.5, y) < HOLE,
  });
  out.push(`<defs>${clip}</defs>`);
  out.push(`<image${attrs({ x: left, y: top, width, height, preserveAspectRatio: "none", "clip-path": `url(#${id})` })} href="${dataUrl(map.image)}"/>`);
  out.push(outline);

  if (letters > 0) {
    // Each connected part of a set gets its word at its roomiest spot, if the word fits there.
    const idOf = new Float64Array(w * h), inside = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const word = map.wordAt(x, y);
      if (word.length >= letters) { inside[y * w + x] = 1; idOf[y * w + x] = Number(word.slice(0, letters)); }
    }
    const { parts } = connectedParts(coarsen({ width: w, height: h, id: idOf, inside }, 2));
    const perSample = width / parts.width;
    const need = 0.85 * Math.hypot(0.27 * size * letters, 0.36 * size) + 0.6; // most of the word's half-diagonal
    for (const spot of roomiestSpots(parts).values()) {
      if (spot.room * perSample < need) continue;
      const text = map.wordAt(spot.x * 2, spot.y * 2).slice(0, letters);
      out.push(label(left + (spot.x + 0.5) * perSample, top + (spot.y + 0.5) * perSample + 0.34 * size, text, { anchor: "middle", size, ...(options.halo ? { halo: true } : {}) }));
    }
  }
  return out;
}

/**
 * The rim of a disc as in the paper's Fig. 1(b): the collinear shapes in six arcs, each in
 * the color of the body in the middle there; the collisions B and Euler points E as dots,
 * named outside the rim; and, if asked, the equilateral shape L at the center.
 */
export function rimLabels(left: number, top: number, diameter: number, size: number, center = false): string[] {
  const out: string[] = [], cx = left + diameter / 2, cy = top + diameter / 2, R = diameter / 2;
  const special = shape.specialPoints();
  const angle = (s: readonly number[]) => { const [X, Y] = toDisc(s); return Math.atan2(Y, X); };
  const at = (t: number) => `${(cx + R * Math.cos(t)).toFixed(2)},${(cy - R * Math.sin(t)).toFixed(2)}`;
  for (const e of special.euler) for (const c of special.collisions.filter((c) => c.pair.includes(e.middle))) {
    const a = angle(e.s), b = angle(c.s);
    const sweep = ((b - a + 3 * Math.PI) % (2 * Math.PI)) - Math.PI > 0 ? 0 : 1; // the short way round
    out.push(`<path d="M${at(a)}A${R.toFixed(2)},${R.toFixed(2)} 0 0 ${sweep} ${at(b)}"${attrs({ fill: "none", stroke: colorOfName(PAPER_NAME[e.middle]!), "stroke-width": 1.4 })}/>`);
  }
  const put = (s: readonly number[], text: string, fill: string) => {
    const t = angle(s), ux = Math.cos(t), uy = Math.sin(t);
    out.push(`<circle${attrs({ cx: cx + R * ux, cy: cy - R * uy, r: 1.4, fill, stroke: PAPER, "stroke-width": 0.5 })}/>`);
    const gap = 0.55 * size + 2.5;
    out.push(label(cx + (R + gap) * ux, cy - (R + gap) * uy + 0.34 * size, text, { anchor: Math.abs(ux) < 0.3 ? "middle" : ux > 0 ? "start" : "end", size, fill: INK_SOFT }));
  };
  for (const c of special.collisions) put(c.s, `B_{${c.pair.map((b) => PAPER_NAME[b]!).sort().join("")}}`, INK);
  for (const e of special.euler) put(e.s, `E_${PAPER_NAME[e.middle]!}`, colorOfName(PAPER_NAME[e.middle]!));
  if (center) {
    out.push(`<circle${attrs({ cx, cy, r: 1.4, fill: INK, stroke: PAPER, "stroke-width": 0.5 })}/>`);
    out.push(label(cx + 3, cy - 3, "L", { size, fill: INK_SOFT, halo: true }));
  }
  return out;
}
