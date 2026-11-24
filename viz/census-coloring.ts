// Coloring any start of the plane from the census (docs/plans/plane-coloring.md): fold it
// into the census triangle (src/ics/free-fall-symmetry.ts), read its word from the census
// tiles (viz/census-tiles.ts) at about the resolution the caller needs there, and color
// it. Shared by the plane map (viz/census-plane.ts) and the shape sphere
// (viz/census-sphere.ts).
//
// A caller draws in frames: beginFrame(), then colorAt() per sample, then endFrame(),
// which fetches the tiles the frame wanted. The tiles arrive later (onLoad), so a frame
// drawn while `busy` may use coarser tiles in places: draw again when it isn't.

import type { Fold } from "../src/ics/free-fall-symmetry.ts";
import { beginningsOf, wordColor, type Beginnings, type Census, type RGB } from "./census-map.ts";
import { CensusTiles, type Tile } from "./census-tiles.ts";
import type { Theme } from "./theme.ts";

/**
 * "true": each labeled beginning its own color. "census": by the census word (the same
 * picture in every copy). "blend": a mix of the bodies' colors over the word's letters,
 * the first letter weighing 1, the next `decay`, then decay², … (see setBlend).
 */
export type PlaneColoring = "true" | "census" | "blend";

/** Coarse tiles (zoom ≤ this) are always wanted, as a fallback while finer ones load. */
const FALLBACK = 2;
/** 0 for the identity relabeling; the others 1–5. */
export const permIndex = (p: readonly number[]) => 2 * p[0]! + (p[1]! > p[2]! ? 1 : 0);
/** The permutation with permIndex k. */
const PERMS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]] as const;
export const pack = (c: RGB, a = 255) => ((a << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;
export const hex = (s: string): RGB => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];

/**
 * (x, y) moved at least m inside the census triangle. The tiles have no starts in a
 * band of half a pixel along its edges (a pixel is cleared when its center is outside
 * the region), and the edges are where the copies meet: read just inside instead.
 */
function inside(x: number, y: number, m: number): [number, number] {
  x = Math.max(x, m); y = Math.max(y, m);
  const r = Math.hypot(x + 0.5, y);
  if (r > 1 - m) { const k = (1 - m) / r; x = -0.5 + (x + 0.5) * k; y *= k; }
  return [x, y];
}

// sRGB ↔ OKLab (Björn Ottosson's matrices), for blending colors the way they look.
type Lab = [number, number, number];
const toLinear = (c: number) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const fromLinear = (x: number) => Math.round(255 * Math.min(1, Math.max(0, x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)));
function oklab([r8, g8, b8]: RGB): Lab {
  const r = toLinear(r8), g = toLinear(g8), b = toLinear(b8);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
/** The unit hue direction of a Lab color. */
const hueOf = (c: Lab): [number, number] => { const n = Math.hypot(c[1], c[2]) || 1; return [c[1] / n, c[2] / n]; };
function rgbOf([L, a, b]: Lab): RGB {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)];
}

export interface CensusColoringOptions {
  readonly letters?: number;
  readonly coloring?: PlaneColoring;
}

export class CensusColoring {
  readonly census: Census;
  readonly store: CensusTiles;
  private L: number;
  private B: Beginnings;
  private paint: PlaneColoring;
  private untrusted: RGB = [0, 0, 0];
  private blendLab: [Lab, Lab, Lab];
  private decay = 0.5;
  private memo = new Map<number, number>();
  private wanted = new Set<string>();
  private lastKey = -1;
  private lastTile: Tile | undefined;

  /** `onLoad` is called whenever a tile arrives (to draw again). */
  constructor(census: Census, theme: Theme, onLoad: () => void, options: CensusColoringOptions = {}) {
    this.census = census;
    this.store = new CensusTiles(census, onLoad);
    this.L = Math.max(1, Math.min(census.letters, options.letters ?? 13));
    this.B = beginningsOf(census, this.L);
    this.paint = options.coloring ?? "true";
    this.blendLab = theme.bodies.map((c) => oklab(hex(c))) as [Lab, Lab, Lab];
    this.applyTheme(theme);
  }

  // --- Settings. Each returns whether the colors changed.

  get letters(): number { return this.L; }
  /** The beginnings at the current number of letters. */
  get beginnings(): Beginnings { return this.B; }
  setLetters(L: number): boolean {
    L = Math.max(1, Math.min(this.census.letters, L));
    if (L === this.L) return false;
    this.L = L; this.B = beginningsOf(this.census, L); this.memo.clear();
    return true;
  }
  get coloring(): PlaneColoring { return this.paint; }
  setColoring(c: PlaneColoring): boolean { this.paint = c; this.memo.clear(); return true; }
  /** The "blend" coloring: a color per body (1, 2, 3), and how much each next letter weighs relative to the one before. */
  setBlend(bodies: readonly [RGB, RGB, RGB], decay: number): boolean {
    this.blendLab = bodies.map(oklab) as [Lab, Lab, Lab];
    this.decay = decay;
    if (this.paint !== "blend") return false;
    this.memo.clear();
    return true;
  }
  get untrustedColor(): RGB { return this.untrusted; }
  applyTheme(t: Theme): void { this.untrusted = t.dark ? [64, 63, 60] : [226, 224, 218]; this.memo.clear(); }
  /** Whether tiles are still being fetched: a frame drawn now may be coarse in places. */
  get busy(): boolean { return this.store.busy; }

  // --- Colors.

  /** The color of word index wi seen in the copy with permutation index k. */
  colorOf(wi: number, k: number): RGB {
    if (this.paint === "blend") return this.blendColor(wi, k);
    const g = this.B.of[wi]!;
    if (g < 0) return this.untrusted;
    // True words: the identity copy as in the triangle map; the relabeled copies further
    // along the same sequence of colors, so every labeled beginning has its own.
    return wordColor(this.paint === "true" ? g + k * this.B.names.length : g);
  }
  /**
   * Blend: the mix of the colors of the bodies its first n letters name, in the copy's
   * own labels (its true word), weighing 1, decay, decay², …. Lightness and chroma are
   * averaged, and only the hue is blended (the direction of the averaged (a, b)), so a
   * mix of vivid colors stays vivid instead of drifting to grey. Letters the census
   * doesn't trust weigh in as the untrusted grey.
   */
  private blendColor(wi: number, k: number): RGB {
    const [word, r] = this.census.words[wi]!, perm = PERMS[k]!, trusted = r === 0 ? this.census.letters : word.length;
    const grey = oklab(this.untrusted);
    let w = 1, total = 0, L = 0, C = 0, a = 0, b = 0;
    for (let i = 0; i < this.L; i++) {
      const c = i < trusted ? this.blendLab[perm[Number(word[i]) - 1]!]! : grey;
      L += w * c[0]; C += w * Math.hypot(c[1], c[2]); a += w * c[1]; b += w * c[2];
      total += w; w *= this.decay;
    }
    L /= total; C /= total;
    const n = Math.hypot(a, b);
    if (n > 1e-6) return rgbOf([L, (C * a) / n, (C * b) / n]);
    // The hues cancel: the first letter's hue, or grey for a word with no trusted letter.
    if (trusted === 0 || word.length === 0) return rgbOf([L, 0, 0]);
    const [ua, ub] = hueOf(this.blendLab[perm[Number(word[0]) - 1]!]!);
    return rgbOf([L, C * ua, C * ub]);
  }
  /** Packed RGBA (little-endian) of tile code v (0: no start, transparent) in copy k. */
  packed(v: number, k: number): number {
    const key = v * 6 + k;
    let c = this.memo.get(key);
    if (c === undefined) { c = v === 0 ? 0 : pack(this.colorOf((v & 0x3ffff) - 1, k)); this.memo.set(key, c); }
    return c;
  }

  // --- Reading the tiles.

  /** The zoom whose pixels are about `size` (a length in the census triangle). */
  zoomFor(size: number): number {
    return Math.max(0, Math.min(this.census.maxZoom, Math.ceil(Math.log2(this.store.pixel(0) / Math.max(size, 1e-12)) - 0.2)));
  }

  /**
   * The code at (x, y) in the census triangle, from the deepest ready tile at zoom ≤ z,
   * and the center of its pixel. Wants only the deepest tile there and the coarsest ones
   * (zoom ≤ FALLBACK), so a frame never asks for more tiles than the store keeps.
   */
  codeAt(x0: number, y0: number, z: number): { v: number; cx: number; cy: number } {
    const T = this.census.tile, S = this.census.S;
    let deepest = true;
    for (let zz = z; zz >= 0; zz--) {
      const p = this.store.pixel(zz), [x, y] = inside(x0, y0, 0.75 * p), tx = Math.floor(x / (T * p)), ty = Math.floor((S - y) / (T * p));
      if (!this.store.exists(zz, tx, ty)) continue;
      const key = `${zz}/${tx}_${ty}`;
      let t: Tile | undefined;
      if ((deepest || zz <= FALLBACK) && !this.wanted.has(key)) { this.wanted.add(key); t = this.store.want(zz, tx, ty); } else t = this.store.get(zz, tx, ty);
      deepest = false;
      if (!t || t.state !== "ready") continue;
      const c = Math.floor(x / p) - tx * T, r = Math.floor((S - y) / p) - ty * T;
      if (c < 0 || r < 0 || c >= T || r >= T) return { v: 0, cx: x, cy: y };
      return { v: t.codes![r * T + c]!, cx: (tx * T + c + 0.5) * p, cy: S - (ty * T + r + 0.5) * p };
    }
    return { v: 0, cx: x0, cy: y0 };
  }

  beginFrame(): void { this.store.frame++; this.wanted.clear(); this.lastKey = -1; this.lastTile = undefined; }
  endFrame(): void { this.store.pump(); }

  /** The code at (x, y) at zoom z, as codeAt, with a fast path for consecutive reads in one tile (within a frame). */
  code(x: number, y: number, z: number): number {
    const T = this.census.tile, S = this.census.S, p = this.store.pixel(z), [ix, iy] = inside(x, y, 0.75 * p);
    const tx = Math.floor(ix / (T * p)), ty = Math.floor((S - iy) / (T * p)), key = (z * 8192 + tx) * 8192 + ty;
    if (key === this.lastKey && this.lastTile && this.lastTile.state === "ready") {
      return this.lastTile.codes![(Math.floor((S - iy) / p) - ty * T) * T + Math.floor(ix / p) - tx * T] ?? 0;
    }
    this.lastKey = key; this.lastTile = this.store.get(z, tx, ty);
    return this.codeAt(x, y, z).v;
  }

  /** The packed color of a folded sample f whose pixel measures `size` in the triangle. */
  colorAt(f: Readonly<Fold>, size: number): number {
    return this.packed(this.code(f.x, f.y, this.zoomFor(size)), permIndex(f.perm));
  }
}
