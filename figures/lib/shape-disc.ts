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
import { coarsen, connectedParts, dataUrl, roomField, roomiestSpots, type PartitionGrid } from "./raster.ts";
import { colorOfName, FONT, INK, INK_SOFT, PAPER, PAPER_NAME, rgb } from "./style.ts";
import { attrs, label } from "./svg.ts";
import { RENAMINGS, wordMap, type Sample, type Sampler, type WordMapOptions } from "./word-map.ts";

const shape = new ThreeBodyShape([1, 1, 1]);
const DOT = 72 / 600; //  one dot of the 600 dpi raster, in points
const BLANK = [236, 235, 230] as const;
const HOLE = 0.052; //    the census left out a disc about the collision B of the domain
const CORE = 0.01; //     of which only this much is left blank: the rest takes the word just outside it

// A point (X, Y) of the unit disc is the shape s = (s1, s2, s3) with
// s1 + i s2 = e^{iα} (X − iY) and s3 = √(1 − X² − Y²) ≥ 0. The turn α and the
// flip put the collision of the paper's bodies 1 and 3 at the top and the Euler
// point E1 to its right, as in the paper's pictures.
// The disc is the hemisphere s3 ≥ 0 seen from above: orthographic by default, or (setDiscProjection("area"))
// Lambert equal-area, s3 = 1 − r², the paper's choice. The rim, and the center L, are the same in both.
const ALPHA = Math.PI / 6;
let AREA = false;
export const setDiscProjection = (p: "ortho" | "area"): void => { AREA = p === "area"; };
export const toShape = (X: number, Y: number): [number, number, number] => {
  const r2 = Math.min(1, X * X + Y * Y), f = AREA ? Math.sqrt(2 - r2) : 1, s3 = AREA ? 1 - r2 : Math.sqrt(1 - r2);
  return [f * (Math.cos(ALPHA) * X + Math.sin(ALPHA) * Y), f * (Math.sin(ALPHA) * X - Math.cos(ALPHA) * Y), s3];
};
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

/** The census's word at an equal-mass shape s (code coordinates), as a Sample: folded onto the Anosova domain, renamed to the paper's bodies. */
export const censusAtShape = (s: readonly [number, number, number]): Sample => fold(s);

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
  /** Border width (points) where words first differ at letter j; replaces discLineWidth and `thinnest`. */
  readonly lineWidth?: (j: number) => number;
  /**
   * Color the sets from the picture instead of `fill`: sets that touch get different colors of
   * this list (a greedy map coloring, the largest sets first).
   */
  readonly mapColors?: readonly (readonly [number, number, number])[];
  /** With mapColors: among the colors no neighbor has, take the one with the least area so far (all colors used about equally), not the first. */
  readonly balanceColors?: boolean;
  /**
   * With mapColors, on the domain: color connected regions, not words (the parts of one set may
   * differ), and carry colors over from an earlier panel of the same size: the largest region
   * inside each earlier region keeps its color where no neighbor has it, so big regions stay one
   * color across panels; the pieces that break off take new ones.
   */
  readonly inheritColors?: RegionColors | null;
  /** With mapColors off the domain (discs): an earlier panel's word colors (words of `depth` letters); the largest set inside each earlier set keeps its color where no neighbor has it. */
  readonly inheritWordColors?: { depth: number; colors: Map<string, number> } | null;
  /** With mapColors off the domain: called with this panel's word colors (index into mapColors). */
  readonly onWordColors?: (colors: Map<string, number>) => void;
  /** With mapColors on the domain: called with this panel's region colors, to pass on as inheritColors. */
  readonly onColors?: (colors: RegionColors) => void;
  /**
   * With labelEvery: the parts whose word does not fit inside are not given leaders here but handed
   * to this, with the page points of their dots, to be named elsewhere (outside the picture).
   */
  readonly onUnnamed?: (word: string, points: [number, number][]) => void;
  /** With labelEvery: the sizes to try, as fractions of labelSize (default 1, 0.85, 0.72). */
  readonly labelScales?: readonly number[];
  /** With labelEvery: words are turned along their set only up to this angle from level (degrees; default 90). */
  readonly maxTilt?: number;
  /** With labelEvery: try a level word at every size before turning one along its set. */
  readonly preferLevel?: boolean;
  /** Called with each word written in (without labelEvery), e.g. to name the others outside. */
  readonly onLabel?: (word: string) => void;
  /** The census zoom to read (0 … 6); default 5, right for whole-domain panels. */
  readonly censusZoom?: number;
  /** Name every part that can hold its word: at a smaller size, or turned along a thin set, if need be. */
  readonly labelEvery?: boolean;
}

/** The regions of a panel (connected parts of its sets, per pixel; −1 outside) and each region's color. */
export type RegionColors = { region: Int32Array; color: number[] };

/**
 * The Anosova domain with the words in the paper's body names: the census calls the bodies
 * at (−1/2, 0), (1/2, 0), (x, y) 1, 2, 3; the paper calls them PAPER_NAME[0], [1], [2].
 */
const PAPER_RENAMING = RENAMINGS.indexOf(PAPER_NAME.join("") as (typeof RENAMINGS)[number]);
export const domainSampler: Sampler = (u, v) => {
  const x = u * 0.5, y = (1 - v) * DOMAIN_HEIGHT;
  return inDomain(x, y) ? { x, y, renaming: PAPER_RENAMING } : null;
};

/**
 * A disc of triangle shapes from another source of words: `census` answers wordIndex(x, y) at
 * the (x, y) the sampler returns (no hole about B), e.g. a refinement run at other masses.
 */
export function drawDiscWith(census: Census, options: DiscOptions, sampler: Sampler, hole = false): string[] {
  const { left, top, diameter } = options;
  const cx = left + diameter / 2, cy = top + diameter / 2, id = `disc-${Math.round(left)}-${Math.round(top)}`;
  const clip = `<clipPath id="${id}"><circle${attrs({ cx, cy, r: diameter / 2 })}/></clipPath>`;
  const outline = `<circle${attrs({ cx, cy, r: diameter / 2, fill: "none", stroke: INK, "stroke-width": 0.7 })}/>`;
  return drawRegion(census, options, sampler, diameter, diameter, id, clip, outline, undefined, hole);
}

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
  return drawRegion(census, options, domainSampler, width, height, id, clip, outline, (x, y) => [x / 0.5, 1 - y / DOMAIN_HEIGHT]);
}

/** A square window [x0, y0, x1, y1] of the Anosova domain (x1 − x0 = y1 − y0), `diameter` points wide, with its cylinder sets. */
export function drawWindow(census: Census, options: DiscOptions, win: readonly [number, number, number, number]): string[] {
  const { left, top, diameter: side } = options, id = `win-${Math.round(left)}-${Math.round(top)}`;
  const [x0, y0, x1, y1] = win;
  const sampler: Sampler = (u, v) => { const x = x0 + u * (x1 - x0), y = y1 - v * (y1 - y0); return inDomain(x, y) ? { x, y, renaming: PAPER_RENAMING } : null; };
  const clip = `<clipPath id="${id}"><rect${attrs({ x: left, y: top, width: side, height: side })}/></clipPath>`;
  const outline = `<rect${attrs({ x: left, y: top, width: side, height: side, fill: "none", stroke: INK, "stroke-width": 0.7 })}/>`;
  return drawRegion(census, options, sampler, side, side, id, clip, outline);
}

function drawRegion(census: Census, options: DiscOptions, sampler: Sampler, width: number, height: number, id: string, clip: string, outline: string, toUnit?: (x: number, y: number) => [number, number], hole = true): string[] {
  const { left, top, depth } = options, letters = options.labelLetters ?? 0, size = options.labelSize ?? FONT.label;
  const w = Math.round(width / DOT), h = Math.round(height / DOT), out: string[] = [];
  // Inside the hole the words are those around it (near B bodies 1 and 3 make a tight binary: its
  // syzygies 1313… go on, more of them nearer B): each start there reads the start just outside the
  // hole on the same ray from B. Only a small core about B stays blank.
  const filled: Sampler = (u, v) => {
    const s = sampler(u, v);
    if (s === null || !hole) return s;
    const r = Math.hypot(s.x - 0.5, s.y);
    if (r < CORE || r >= HOLE) return s;
    const f = (1.02 * HOLE) / r;
    return { ...s, x: 0.5 + (s.x - 0.5) * f, y: s.y * f };
  };
  const draw = (fill: WordMapOptions["fill"]) => wordMap(census, {
    sampler: filled, width: w, height: h, supersample: 2, zoom: options.censusZoom ?? 5, depth,
    lineRadius: (j) => (options.lineWidth ? options.lineWidth(j) : Math.max(options.thinnest ?? 0, discLineWidth(j))) / 2 / DOT, lineInk: discLineInk,
    fill, ink: rgb(INK), blank: BLANK,
    omit: (x, y) => hole && Math.hypot(x - 0.5, y) < CORE,
  });
  let map = draw(options.fill);
  if (options.mapColors) {
    const colors = options.mapColors;
    if (toUnit && options.onColors) {
      const rc = regionColoring(map, w, h, depth, colors.length, options.inheritColors ?? null);
      options.onColors(rc);
      // Each sample takes the color of the region under it (the word's own color where they disagree, at borders).
      const byWord = new Map<string, number>(), size = new Map<string, number>(), count = new Map<number, number>();
      for (let p = 0; p < w * h; p++) { const r = rc.region[p]!; if (r >= 0) count.set(r, (count.get(r) ?? 0) + 1); }
      for (let p = 0; p < w * h; p++) {
        const r = rc.region[p]!; if (r < 0) continue;
        const word = map.wordAt(p % w, Math.floor(p / w)).slice(0, depth), a = count.get(r)!;
        if ((size.get(word) ?? 0) < a) { size.set(word, a); byWord.set(word, rc.color[r]!); }
      }
      map = draw((word, sample) => {
        if (word.length < depth) return null;
        const cut = word.slice(0, depth);
        if (sample) {
          const [u, v] = toUnit(sample.x, sample.y), x = Math.min(w - 1, Math.max(0, Math.floor(u * w))), y = Math.min(h - 1, Math.max(0, Math.floor(v * h)));
          const r = rc.region[y * w + x]!;
          if (r >= 0 && map.wordAt(x, y).slice(0, depth) === cut) return colors[rc.color[r]!]!;
        }
        return colors[byWord.get(cut) ?? 0]!;
      });
    } else {
      const colorOf = mapColoring(map, w, h, depth, colors.length, options.balanceColors ?? false, options.inheritWordColors ?? null);
      options.onWordColors?.(colorOf);
      map = draw((word) => (word.length < depth ? null : colors[colorOf.get(word.slice(0, depth)) ?? 0]!));
    }
  }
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
    if (options.labelEvery) {
      out.push(...labelEveryPart(parts, perSample, (x, y) => map.wordAt(x * 2, y * 2).slice(0, letters), letters, size, left, top, options.onUnnamed, options.labelScales, options.maxTilt, options.preferLevel));
      return out;
    }
    const need = 0.85 * Math.hypot(0.27 * size * letters, 0.36 * size) + 0.6; // most of the word's half-diagonal
    for (const spot of roomiestSpots(parts).values()) {
      if (spot.room * perSample < need) continue;
      const text = map.wordAt(spot.x * 2, spot.y * 2).slice(0, letters);
      options.onLabel?.(text);
      out.push(label(left + (spot.x + 0.5) * perSample, top + (spot.y + 0.5) * perSample + 0.34 * size, text, { anchor: "middle", size, ...(options.halo ? { halo: true } : {}) }));
    }
  }
  return out;
}

/**
 * A map coloring of the connected regions of a word map (words cut at `depth` letters, 4-connected
 * dots): regions that touch get different colors 0 … n − 1, from the largest region down, each the
 * free color with the least area so far. With an earlier panel's colors: the largest region inside
 * each earlier region (by most of its dots) keeps that region's color, if no neighbor has it.
 */
function regionColoring(map: { wordAt(x: number, y: number): string }, w: number, h: number, depth: number, n: number, earlier: RegionColors | null): RegionColors {
  const key = new Array<string>(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = map.wordAt(x, y); key[y * w + x] = s.length < depth ? "" : s.slice(0, depth); }
  const region = new Int32Array(w * h).fill(-1), area: number[] = [];
  const stack: number[] = [];
  for (let p0 = 0; p0 < w * h; p0++) {
    if (!key[p0] || region[p0]! >= 0) continue;
    const r = area.length; area.push(0); region[p0] = r; stack.push(p0);
    while (stack.length) {
      const p = stack.pop()!; area[r]!++;
      const x = p % w, y = (p - x) / w;
      for (const q of [x > 0 ? p - 1 : -1, x + 1 < w ? p + 1 : -1, y > 0 ? p - w : -1, y + 1 < h ? p + w : -1]) {
        if (q >= 0 && region[q]! < 0 && key[q] === key[p0]) { region[q] = r; stack.push(q); }
      }
    }
  }
  const R = area.length, touch: Set<number>[] = Array.from({ length: R }, () => new Set());
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = region[y * w + x]!; if (a < 0) continue;
    for (const b of [x + 1 < w ? region[y * w + x + 1]! : -1, y + 1 < h ? region[(y + 1) * w + x]! : -1]) if (b >= 0 && b !== a) { touch[a]!.add(b); touch[b]!.add(a); }
  }
  // The earlier region each region mostly lies in.
  const parent = new Int32Array(R).fill(-1);
  if (earlier) {
    const votes = Array.from({ length: R }, () => new Map<number, number>());
    for (let p = 0; p < w * h; p++) { const a = region[p]!, e = earlier.region[p]!; if (a >= 0 && e >= 0) votes[a]!.set(e, (votes[a]!.get(e) ?? 0) + 1); }
    votes.forEach((v, a) => { let best = -1, most = 0; for (const [e, c] of v) if (c > most) { most = c; best = e; } parent[a] = best; });
  }
  const color = new Array<number>(R).fill(-1), total = new Array(n).fill(0), claimed = new Set<number>();
  for (const a of [...area.keys()].sort((i, j) => area[j]! - area[i]!)) {
    const used = new Array(n).fill(0);
    for (const o of touch[a]!) if (color[o]! >= 0) used[color[o]!]++;
    const e = parent[a]!;
    if (earlier && e >= 0 && !claimed.has(e)) {
      claimed.add(e);
      const was = earlier.color[e]!;
      if (used[was] === 0) { color[a] = was; total[was] += area[a]!; continue; }
    }
    let pick = -1;
    for (let c = 0; c < n; c++) if (used[c] === 0 && (pick < 0 || total[c] < total[pick])) pick = c;
    if (pick < 0) pick = used.indexOf(Math.min(...used));
    color[a] = pick; total[pick] += area[a]!;
  }
  return { region, color };
}

/**
 * A map coloring of the sets of a word map (words cut at `depth` letters): sets whose dots touch
 * get different colors 0 … n − 1, assigned greedily from the largest set down. A set with no
 * free color left takes the one its neighbors use least.
 */
function mapColoring(map: { wordAt(x: number, y: number): string }, w: number, h: number, depth: number, n: number, balance = false, inherit: { depth: number; colors: Map<string, number> } | null = null): Map<string, number> {
  const area = new Map<string, number>(), touch = new Map<string, Set<string>>();
  const at = (x: number, y: number) => { const s = map.wordAt(x, y); return s.length < depth ? "" : s.slice(0, depth); };
  const link = (a: string, b: string) => {
    if (!a || !b || a === b) return;
    (touch.get(a) ?? touch.set(a, new Set()).get(a)!).add(b);
    (touch.get(b) ?? touch.set(b, new Set()).get(b)!).add(a);
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = at(x, y);
    if (!a) continue;
    area.set(a, (area.get(a) ?? 0) + 1);
    if (x + 1 < w) link(a, at(x + 1, y));
    if (y + 1 < h) link(a, at(x, y + 1));
  }
  const color = new Map<string, number>(), total = new Array(n).fill(0), claimed = new Set<string>();
  const order = [...area.keys()].sort((a, b) => area.get(b)! - area.get(a)!);
  const usedBy = (word: string) => {
    const used = new Array(n).fill(0);
    for (const o of touch.get(word) ?? []) { const c = color.get(o); if (c !== undefined) used[c]++; }
    return used;
  };
  // First, the largest set inside each earlier set keeps that set's color (where no neighbor has it yet).
  if (inherit) for (const word of order) {
    const parent = word.slice(0, inherit.depth), was = inherit.colors.get(parent);
    if (was === undefined || claimed.has(parent)) continue;
    claimed.add(parent);
    if (usedBy(word)[was] === 0) { color.set(word, was); total[was] += area.get(word)!; }
  }
  for (const word of order) {
    if (color.has(word)) continue;
    const used = usedBy(word);
    let pick = used.indexOf(0);
    if (balance) for (let c = 0; c < n; c++) if (used[c] === 0 && total[c] < total[pick]) pick = c;
    if (pick < 0) pick = used.indexOf(Math.min(...used));
    color.set(word, pick);
    total[pick] += area.get(word)!;
  }
  return color;
}

/**
 * A word in every part that can hold one: at the part's roomiest spots, upright at full size if
 * it fits, else turned along the part (its local direction, from the part's dots around the spot),
 * else smaller. Parts too thin for the smallest size stay unnamed.
 */
function labelEveryPart(parts: PartitionGrid, perSample: number, wordOf: (x: number, y: number) => string,
  letters: number, size: number, left: number, top: number, onUnnamed?: (word: string, points: [number, number][]) => void,
  scales: readonly number[] = [1, 0.85, 0.72], maxTilt = 90, preferLevel = false): string[] {
  const { width: W, height: H, id, inside } = parts, room = roomField(parts), out: string[] = [];
  const byPart = new Map<number, number[]>();
  for (let i = 0; i < W * H; i++) if (id[i]! > 0) (byPart.get(id[i]!) ?? byPart.set(id[i]!, []).get(id[i]!)!).push(i);
  // Boxes taken by words, in samples: [x0, y0, x1, y1].
  const boxes: [number, number, number, number][] = [];
  const unnamed: number[] = [];
  for (const [p, cells] of byPart) {
    const spots = [...cells].sort((a, b) => room[b]! - room[a]!).slice(0, 60);
    let placed = false;
    // With preferLevel: level words first, at every size; only then words turned along their set.
    for (const pass of preferLevel ? [0, 1] : [2]) for (const s of scales.map((f) => f * size)) {
      if (placed) break;
      const half = (0.29 * s * letters + 0.4) / perSample, thick = (0.4 * s + 0.25) / perSample; // half length, half height, in samples
      for (const spot of spots) {
        if (room[spot]! < thick) break;
        const cx = spot % W, cy = Math.floor(spot / W);
        // The part's direction near the spot: the main axis of its dots within the label's half length.
        let sxx = 0, syy = 0, sxy = 0, n = 0;
        const r = Math.ceil(half);
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          const x = cx + dx, y = cy + dy;
          if (x < 0 || y < 0 || x >= W || y >= H || dx * dx + dy * dy > r * r || id[y * W + x] !== p) continue;
          sxx += dx * dx; syy += dy * dy; sxy += dx * dy; n++;
        }
        const along = n > 2 ? 0.5 * Math.atan2(2 * sxy, sxx - syy) : 0;
        for (let t of pass === 0 ? [0] : pass === 1 ? [along] : [0, along]) {
          if (t > Math.PI / 2) t -= Math.PI; else if (t < -Math.PI / 2) t += Math.PI;
          if (Math.abs(t) > (maxTilt * Math.PI) / 180) continue;
          const c = Math.cos(t), sn = Math.sin(t);
          let fits = true;
          for (let a = -half; a <= half && fits; a += 0.7) for (let b = -thick; b <= thick && fits; b += 0.7) {
            const x = Math.round(cx + a * c - b * sn), y = Math.round(cy + a * sn + b * c);
            if (x < 0 || y < 0 || x >= W || y >= H || id[y * W + x] !== p) fits = false;
          }
          if (!fits) continue;
          const px = left + (cx + 0.5) * perSample, py = top + (cy + 0.5) * perSample, deg = (t * 180) / Math.PI;
          const text = label(px, py + 0.34 * s, wordOf(cx, cy), { anchor: "middle", size: s });
          out.push(Math.abs(deg) < 0.5 ? text : `<g transform="rotate(${deg.toFixed(1)} ${px.toFixed(2)} ${py.toFixed(2)})">${text}</g>`);
          const ex = Math.abs(half * c) + Math.abs(thick * sn), ey = Math.abs(half * sn) + Math.abs(thick * c);
          boxes.push([cx - ex, cy - ey, cx + ex, cy + ey]);
          placed = true;
          break;
        }
        if (placed) break;
      }
      if (placed) break;
    }
    if (!placed) unnamed.push(p);
  }

  // The rest, if more than a speck: the word set nearby, upright and haloed, over a roomy part of the
  // picture where it hides no other word, with a hairline leader to the set.
  const s = 0.72 * size, half = (0.29 * s * letters + 0.5) / perSample, thick = (0.4 * s + 0.4) / perSample;
  const SPECK = (2.5 / perSample) ** 2; // parts smaller than about 2.5 × 2.5 points
  let leaders = 0, left_out = 0;
  const free = (bx: number, by: number) => {
    const b = [bx - half, by - thick, bx + half, by + thick];
    for (const o of boxes) if (b[0]! < o[2] + 1 && b[2]! > o[0] - 1 && b[1]! < o[3] + 1 && b[3]! > o[1] - 1) return false;
    for (let x = Math.floor(b[0]!); x <= b[2]!; x += 2) for (let y = Math.floor(b[1]!); y <= b[3]!; y += 2) {
      if (x < 0 || y < 0 || x >= W || y >= H || inside[y * W + x] === 0) return false;
    }
    return true;
  };
  if (onUnnamed) {
    const specks: string[] = [];
    for (const p of unnamed) {
      const cells = byPart.get(p)!;
      if (cells.length < SPECK) { specks.push(`${wordOf(cells[0]! % W, Math.floor(cells[0]! / W))} (${cells.length})`); continue; }
      onUnnamed(wordOf(cells[0]! % W, Math.floor(cells[0]! / W)), cells.map((c) => [left + ((c % W) + 0.5) * perSample, top + (Math.floor(c / W) + 0.5) * perSample]));
    }
    console.log(`  ${byPart.size - unnamed.length} named in place, ${unnamed.length - specks.length} handed on, ${specks.length} specks left out: ${specks.join(", ")}`);
    return out;
  }
  for (const p of unnamed.sort((a, b) => byPart.get(b)!.length - byPart.get(a)!.length)) {
    const cells = byPart.get(p)!;
    if (cells.length < SPECK) continue;
    // The leader may start anywhere roomy along the part (a long sliver's roomiest spot can be far
    // from the nearest free place for its word): the shortest leader from any of these wins.
    const most = Math.max(...cells.map((c) => room[c]!)), roomy = cells.filter((c) => room[c]! >= 0.6 * most);
    const anchors = roomy.filter((_, i) => i % Math.max(1, Math.floor(roomy.length / 32)) === 0);
    let best: [number, number, number, number] | null = null;
    search: for (let rPt = 7; rPt <= 34; rPt += 2.5) for (const spot of anchors) for (let k = 0; k < 24; k++) {
      const ax = spot % W, ay = Math.floor(spot / W);
      const t = (k * Math.PI) / 12, bx = ax + (rPt / perSample) * Math.cos(t), by = ay + (rPt / perSample) * Math.sin(t);
      if (free(bx, by)) { best = [ax, ay, bx, by]; break search; }
    }
    if (!best) { left_out++; continue; }
    const [ax, ay, bx, by] = best;
    boxes.push([bx - half, by - thick, bx + half, by + thick]);
    // The leader ends at the box's edge, on the way to its center.
    const dx = bx - ax, dy = by - ay, f = Math.min(Math.abs(half / (dx || 1e-9)), Math.abs(thick / (dy || 1e-9)), 1);
    const P = (x: number, y: number) => [left + (x + 0.5) * perSample, top + (y + 0.5) * perSample] as const;
    const [x1, y1] = P(ax, ay), [x2, y2] = P(bx - f * dx, by - f * dy), [lx, ly] = P(bx, by);
    out.push(`<line${attrs({ x1, y1, x2, y2, stroke: INK_SOFT, "stroke-width": 0.3 })}/>`);
    out.push(`<circle${attrs({ cx: x1, cy: y1, r: 0.55, fill: INK })}/>`);
    out.push(label(lx, ly + 0.34 * s, wordOf(ax, ay), { anchor: "middle", size: s, halo: true }));
    leaders++;
  }
  console.log(`  ${byPart.size - unnamed.length} named in place, ${leaders} by leader, ${left_out} with no room for a leader`);
  return out;
}

/**
 * The rim of a disc as in the paper's Fig. 1(b): the collinear shapes in six arcs, each in
 * the color of the body in the middle there; the collisions B and Euler points E as dots,
 * named outside the rim; and, if asked, the equilateral shape L at the center.
 */
export function rimLabels(left: number, top: number, diameter: number, size: number, center = false, nudge: Record<string, [number, number]> = {}, names = true): string[] {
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
    const gap = 0.55 * size + 2.5, [nx, ny] = nudge[text] ?? [0, 0];
    out.push(label(cx + (R + gap) * ux + nx, cy - (R + gap) * uy + 0.34 * size + ny, text, { anchor: Math.abs(ux) < 0.3 ? "middle" : ux > 0 ? "start" : "end", size, fill: INK_SOFT }));
  };
  if (!names) {
    // Only the collisions (where they are for any masses), as dots: the Euler points move with the masses.
    for (const c of special.collisions) { const t = angle(c.s); out.push(`<circle${attrs({ cx: cx + R * Math.cos(t), cy: cy - R * Math.sin(t), r: 1.2, fill: INK, stroke: PAPER, "stroke-width": 0.4 })}/>`); }
    return out;
  }
  for (const c of special.collisions) put(c.s, `B_{${c.pair.map((b) => PAPER_NAME[b]!).sort().join("")}}`, INK);
  for (const e of special.euler) put(e.s, `E_${PAPER_NAME[e.middle]!}`, colorOfName(PAPER_NAME[e.middle]!));
  if (center) {
    out.push(`<circle${attrs({ cx, cy, r: 1.4, fill: INK, stroke: PAPER, "stroke-width": 0.5 })}/>`);
    out.push(label(cx + 3, cy - 3, "L", { size, fill: INK_SOFT, halo: true }));
  }
  return out;
}
