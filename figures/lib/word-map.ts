// A map of syzygy words as a raster to embed in a vector figure. Its lines are
// the borders between cylinder sets, drawn as on a map of countries, provinces
// and districts: a border at which words first differ at an early letter is
// heavy, at a late letter fine. So one picture shows the cylinder sets of every
// length at once, nested.
//
// The map does not know what it is a map of. A `Sampler` says, for each point
// of the picture, which start of the census it shows and how that start's
// bodies are to be renamed: the Anosova domain itself (anosovaWindow), or the
// whole space of triangles folded onto it (figures/cylinder-disc.ts).

import { inDomain } from "../../src/index.ts";
import { Census } from "./census.ts";
import type { Image } from "./png.ts";

/** The six ways to rename bodies: RENAMINGS[p][c − 1] is the new name of the census's body c. */
export const RENAMINGS = ["123", "132", "213", "231", "312", "321"] as const;

/** What the picture shows at one point. */
export interface Sample {
  /** The start (x, y) in the Anosova domain whose word belongs here. */
  readonly x: number;
  readonly y: number;
  /** Index into RENAMINGS: how to rename the bodies of that start's word. */
  readonly renaming: number;
}

/**
 * The picture's content at the point (u, v), both from 0 to 1, u rightwards and
 * v downwards. null: outside the picture (transparent).
 */
export type Sampler = (u: number, v: number) => Sample | null;

/** The sampler that shows the rectangle [x0, y0, x1, y1] of the Anosova domain. */
export const anosovaWindow = ([x0, y0, x1, y1]: readonly [number, number, number, number]): Sampler =>
  (u, v) => {
    const x = x0 + u * (x1 - x0), y = y1 - v * (y1 - y0);
    return inDomain(x, y) ? { x, y, renaming: 0 } : null;
  };

export interface WordMapOptions {
  readonly sampler: Sampler;
  /** Size of the image in dots. */
  readonly width: number;
  readonly height: number;
  /** Samples per dot, each way (2 or 3): averaging them smooths the lines. */
  readonly supersample: number;
  /** The census zoom (0 to 6) to read: its pixels should be about the size of a sample. */
  readonly zoom: number;
  /** Draw borders where words first differ at letter 1, 2, …, `depth`. */
  readonly depth: number;
  /** Half-width, in dots, of a border where words first differ at letter j. */
  lineRadius(j: number): number;
  /** Its darkness, 0 to 1. */
  lineInk(j: number): number;
  /**
   * The fill [r, g, b] under the lines for a start with this (renamed) word;
   * null: blank. If the function takes the second argument, the start itself,
   * it is asked sample by sample, so the fill can vary within a set.
   */
  fill(word: string, sample?: Sample): readonly [number, number, number] | null;
  readonly ink: readonly [number, number, number];
  /** The color where the census has no trusted word. */
  readonly blank: readonly [number, number, number];
  /** Starts to leave blank although the census has them (e.g. a disc it sampled raggedly). */
  readonly omit?: (x: number, y: number) => boolean;
  /** Passes of seam healing, each closing gaps about 4 samples wider (default 3). */
  readonly heal?: number;
}

export interface WordMap {
  /** RGBA; transparent outside the picture. */
  readonly image: Image;
  /** The (renamed) word at each dot's center, row by row from the top; "" where there is none. */
  wordAt(x: number, y: number): string;
}

const OUTSIDE = -2, NONE = -1;

export function wordMap(census: Census, options: WordMapOptions): WordMap {
  const { width: w, height: h, supersample: ss, depth, zoom } = options;
  const W = w * ss, H = h * ss;

  // What each sample shows, as one number: OUTSIDE, NONE (no word), or
  // 6 × (census word index) + renaming.
  const code = new Int32Array(W * H);
  // A fill function with two parameters wants each sample's start: keep them.
  const bySample = options.fill.length >= 2;
  const startX = bySample ? new Float32Array(W * H) : null, startY = bySample ? new Float32Array(W * H) : null;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const s = options.sampler((i + 0.5) / W, (j + 0.5) / H);
    let c = OUTSIDE;
    if (s !== null) {
      const index = options.omit?.(s.x, s.y) ? -1 : census.wordIndex(s.x, s.y, zoom);
      c = index < 0 ? NONE : 6 * index + s.renaming;
      if (startX && startY) { startX[j * W + i] = s.x; startY[j * W + i] = s.y; }
    }
    code[j * W + i] = c;
  }

  // The renamed word of a code (kept, since few codes cover many samples).
  const renamed = new Map<number, string>();
  const wordOf = (c: number): string => {
    if (c < 0) return "";
    let s = renamed.get(c);
    if (s === undefined) {
      const raw = census.words[Math.floor(c / 6)]!, names = RENAMINGS[c % 6]!;
      s = c % 6 === 0 ? raw : [...raw].map((letter) => names[Number(letter) - 1]).join("");
      renamed.set(c, s);
    }
    return s;
  };

  // Heal the seams. Along a curve of starts that run into a collision the census
  // has no word, or only a few letters: a thin gap, right where a border belongs.
  // Grow the good samples into such gaps, a few samples per pass, so the two
  // sides meet and the border is drawn unbroken. Wide blanks stay blank.
  const poor = (c: number) => c === NONE || (c >= 0 && census.words[Math.floor(c / 6)]!.length < Math.min(depth, 6));
  const near: [number, number][] = [];
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if ((dx !== 0 || dy !== 0) && dx * dx + dy * dy <= 4) near.push([dx, dy]);
  near.sort((a, b) => a[0] ** 2 + a[1] ** 2 - (b[0] ** 2 + b[1] ** 2));
  for (let pass = 0; pass < (options.heal ?? 3); pass++) {
    const healed = Int32Array.from(code);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const at = y * W + x;
      if (!poor(code[at]!)) continue;
      for (const [dx, dy] of near) {
        const X = x + dx, Y = y + dy;
        if (X < 0 || X >= W || Y < 0 || Y >= H) continue;
        const c = code[Y * W + X]!;
        if (c >= 0 && !poor(c)) { healed[at] = c; break; }
      }
    }
    code.set(healed);
  }

  // The first letter (1-based) at which two samples' words differ, up to `depth`;
  // 0 if they agree as far as both go.
  const firstDifference = (a: number, b: number): number => {
    if (a === b || a < 0 || b < 0) return 0;
    const u = wordOf(a), v = wordOf(b), m = Math.min(u.length, v.length, depth);
    for (let k = 0; k < m; k++) if (u.charCodeAt(k) !== v.charCodeAt(k)) return k + 1;
    return 0;
  };

  // Ink: at each border sample, stamp a disc of the border's weight, keeping the darkest.
  const ink = new Float32Array(W * H);
  const discs = new Map<number, [number, number][]>();
  const disc = (j: number): [number, number][] => {
    let d = discs.get(j);
    if (d === undefined) {
      const radius = options.lineRadius(j) * ss, r = Math.ceil(radius);
      d = [];
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= radius * radius) d.push([dx, dy]);
      if (d.length === 0) d.push([0, 0]);
      discs.set(j, d);
    }
    return d;
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const at = y * W + x;
    const right = x + 1 < W ? firstDifference(code[at]!, code[at + 1]!) : 0;
    const below = y + 1 < H ? firstDifference(code[at]!, code[at + W]!) : 0;
    const j = right !== 0 && below !== 0 ? Math.min(right, below) : right || below;
    if (j === 0) continue;
    const amount = options.lineInk(j);
    for (const [dx, dy] of disc(j)) {
      const X = x + dx, Y = y + dy;
      if (X >= 0 && X < W && Y >= 0 && Y < H && ink[Y * W + X]! < amount) ink[Y * W + X] = amount;
    }
  }

  // Average each ss × ss block of samples into a dot.
  const data = new Uint8Array(4 * w * h);
  const fills = new Map<number, readonly [number, number, number]>();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, covered = 0;
    for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
      const at = (y * ss + sy) * W + x * ss + sx, c = code[at]!;
      if (c === OUTSIDE) continue;
      let color: readonly [number, number, number] | undefined;
      if (c === NONE) color = options.blank;
      else if (startX && startY) {
        // (A healed sample has a neighbor's word, so the renaming is the word's, c % 6.)
        color = options.fill(wordOf(c), { x: startX[at]!, y: startY[at]!, renaming: c % 6 }) ?? options.blank;
      } else {
        color = fills.get(c);
        if (color === undefined) { color = options.fill(wordOf(c)) ?? options.blank; fills.set(c, color); }
      }
      const m = ink[at]!;
      r += color[0] * (1 - m) + options.ink[0] * m; g += color[1] * (1 - m) + options.ink[1] * m; b += color[2] * (1 - m) + options.ink[2] * m;
      covered++;
    }
    const o = 4 * (y * w + x);
    if (covered > 0) { data[o] = Math.round(r / covered); data[o + 1] = Math.round(g / covered); data[o + 2] = Math.round(b / covered); }
    data[o + 3] = Math.round((255 * covered) / (ss * ss));
  }
  const half = ss >> 1;
  return {
    image: { width: w, height: h, channels: 4, data },
    wordAt: (x, y) => wordOf(code[(y * ss + half) * W + x * ss + half]!),
  };
}

/** The census zoom whose pixels are no bigger than about `size` (a length in the Anosova domain). */
export function zoomFor(size: number): number {
  let zoom = 0;
  while (zoom < 6 && Census.pixel(zoom) > 1.2 * size) zoom++;
  return zoom;
}
