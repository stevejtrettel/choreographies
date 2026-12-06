// The trusted equal-mass escape map at 1024 (docs/plans/escape-wedge.md), looked up from the
// Anosova domain. The data is a 60° wedge of the Lambert equal-area disk of shapes, grid node
// (k, l) at u = √2 (k/512 − 1), v = √2 (l/512 − 1); each node is coded 0, 1, 2 (the body that
// escapes), 3 (undecided) or 255 (outside the wedge).

import { readFileSync } from "node:fs";

import { PERMUTATIONS, ThreeBodyShape } from "../../src/index.ts";
import { colorOfName, rgb } from "./style.ts";

// data/escape-wedge/ (its README has the format).
const DIR = new URL("../../data/escape-wedge/", import.meta.url).pathname;
const meta = JSON.parse(readFileSync(DIR + "meta.json", "utf8")) as { W: number; H: number; k0: number; l1: number };
const raw = readFileSync(DIR + "data.bin");
const code = new Uint8Array(raw.buffer, raw.byteOffset, meta.W * meta.H);

export const UNDECIDED = 3;

/** The code at grid node (k, l): 0, 1, 2, 3, or 255 outside the wedge. */
export function codeAt(k: number, l: number): number {
  const c = k - meta.k0, r = meta.l1 - l;
  return c < 0 || c >= meta.W || r < 0 || r >= meta.H ? 255 : code[r * meta.W + c]!;
}

/**
 * The code at any grid node of the disk, by symmetry: a node outside the wedge is the image of a
 * point P of the wedge under a rotation by j·120° after a mirror v → −v (m = 1) or not; the body
 * escaping there is the one P's escaping body becomes: the mirror swaps bodies 0 and 1, the rotation
 * takes b to b + 1 (main.js of the published site; both checked there by rerunning image points).
 * P is read at its nearest node. 255 outside the disk.
 */
export function codeSym(k: number, l: number): number {
  const direct = codeAt(k, l);
  if (direct !== 255) return direct;
  const u = Math.SQRT2 * (k / 512 - 1), v = Math.SQRT2 * (l / 512 - 1);
  if (u * u + v * v >= 2) return 255;
  for (let j = 0; j < 3; j++) for (const m of [0, 1]) {
    // P = mirror^m(rotate(−j·120°)(u, v)).
    const a = (-j * 2 * Math.PI) / 3, ca = Math.cos(a), sa = Math.sin(a);
    const pu = ca * u - sa * v, pv0 = sa * u + ca * v, pv = m ? -pv0 : pv0;
    const theta = Math.atan2(pv, pu);
    if (theta < -Math.PI / 3 || theta > 0) continue;
    const c = codeAt(Math.round(512 * (pu / Math.SQRT2 + 1)), Math.round(512 * (pv / Math.SQRT2 + 1)));
    if (c === 255) continue;
    if (c === UNDECIDED) return c;
    return ((m ? [1, 0, 2][c]! : c) + j) % 3;
  }
  return 255;
}

/** A start of the domain as a point of the data's grid. */
export interface Node {
  /** Fractional grid coordinates. */
  readonly k: number;
  readonly l: number;
  /** name[c]: the paper's name (1, 2, 3) of the data's body c. */
  readonly name: readonly number[];
}

// m2 at (−1/2, 0), m3 at (1/2, 0), m1 at (x, y). The data's bodies 0, 1, 2 go to these three places
// in whichever order (and mirror) lands the shape in the data's wedge; the shape vector is computed
// with the same ThreeBodyShape the runs used, so the bodies match by construction.
const shape = new ThreeBodyShape([1, 1, 1]);
const PLACE_NAME = [2, 3, 1]; // the paper's name of the body at (−1/2, 0), (1/2, 0), (x, y)
const q = new Float64Array(6), s = new Float64Array(3);

/** The grid point of the start with m1 at (x, y) in the Anosova domain. */
export function nodeOf(x: number, y: number): Node | null {
  const places = [[-0.5, 0], [0.5, 0], [x, y]];
  for (const perm of PERMUTATIONS) for (const mirror of [1, -1]) {
    for (let c = 0; c < 3; c++) { const p = places[perm[c]!]!; q[2 * c] = p[0]!; q[2 * c + 1] = mirror * p[1]!; }
    shape.shape(q, s);
    if (s[2]! < 0) continue;
    const theta = Math.atan2(s[1]!, s[0]!);
    if (theta < -Math.PI / 3 - 1e-9 || theta > 1e-9) continue;
    const rho = Math.sqrt(2 * (1 - s[2]!)), f = Math.sqrt(Math.max(1e-300, 1 - (rho * rho) / 4));
    const u = s[0]! / f, v = s[1]! / f;
    return { k: 512 * (u / Math.SQRT2 + 1), l: 512 * (v / Math.SQRT2 + 1), name: [0, 1, 2].map((c) => PLACE_NAME[perm[c]!]!) };
  }
  return null;
}

/** Counts in the bin of `size` × `size` nodes with corner (bk·size, bl·size): bodies 0, 1, 2, undecided, all. */
const binCache = new Map<string, number[]>();
export function binCounts(bk: number, bl: number, size: number): number[] {
  const key = `${size}:${bk}:${bl}`;
  let c = binCache.get(key);
  if (!c) {
    c = [0, 0, 0, 0, 0];
    for (let dk = 0; dk < size; dk++) for (let dl = 0; dl < size; dl++) {
      const v = codeSym(bk * size + dk, bl * size + dl);
      if (v <= UNDECIDED) { c[v]!++; c[4]!++; }
    }
    binCache.set(key, c);
  }
  return c;
}

const lin = (c: number) => { const u = c / 255; return u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4; };
const gam = (u: number) => Math.round(255 * (u <= 0.0031308 ? 12.92 * u : 1.055 * u ** (1 / 2.4) - 0.055));
/** Mix two colors in linear light: t = 0 is a, 1 is b. */
export const mixLinear = (a: readonly number[], b: readonly number[], t: number): number[] =>
  a.map((x, i) => gam(lin(x) * (1 - t) + lin(b[i]!) * t));

export const PALE = rgb("#f1f0ec");
export const UNDECIDED_GRAY = rgb("#8d8c86");

/** One sample: the color of the escaping body, gray if undecided. */
export function sampleColor(c: number, name: readonly number[]): number[] | null {
  if (c > UNDECIDED) return null;
  return c === UNDECIDED ? UNDECIDED_GRAY : rgb(colorOfName(name[c]!));
}

/** A bin: the majority body's color, faded to pale as the majority weakens (undecided counts against it). */
export function binColor(counts: readonly number[], name: readonly number[], gamma = 1.2): number[] | null {
  if (counts[4] === 0) return null;
  return fadeColor([counts[0]! / counts[4]!, counts[1]! / counts[4]!, counts[2]! / counts[4]!], name, gamma);
}

/** The same from the fractions of starts at which body 0, 1, 2 escapes. */
export function fadeColor(f: readonly number[], name: readonly number[], gamma = 1.2): number[] {
  const p = Math.max(f[0]!, f[1]!, f[2]!), b = f.indexOf(p);
  const t = Math.max(0, (p - 1 / 3) / (2 / 3)) ** gamma;
  return mixLinear(PALE, rgb(colorOfName(name[b]!)), t);
}
