// The syzygy census (data/census/, see its README) for figures: the word of
// the free-fall start at any point (x, y) of the Anosova domain.
//
// A census word is in the code's body numbers: 1 and 2 are the bodies that
// start at (−1/2, 0) and (1/2, 0), and 3 the one at (x, y).

import { existsSync, readFileSync } from "node:fs";

import { decodePng } from "./png.ts";

const DIR = new URL("../../data/census/", import.meta.url);
/** The height of the Anosova domain, √3/2: the square the tiles cover has this side. */
export const S = Math.sqrt(3) / 2;
const TILE = 256;

/** Is (x, y) in the Anosova domain x ≥ 0, y ≥ 0, (x + 1/2)² + y² ≤ 1? */
export const inDomain = (x: number, y: number): boolean => x >= 0 && y >= 0 && (x + 0.5) ** 2 + y * y <= 1;

export class Census {
  /** The words, by index. A word stops where its letters stopped being trusted. */
  readonly words: readonly string[];
  /** Each word packed into a number, two bits a letter, first letter lowest: see prefix(). */
  private readonly packed: Float64Array;
  private readonly tiles = new Map<string, Uint32Array | null>();

  constructor() {
    const file = JSON.parse(readFileSync(new URL("words.json", DIR), "utf8")) as { words: [string, number, number][] };
    this.words = file.words.map((w) => w[0]);
    this.packed = Float64Array.from(this.words, (w) => {
      let p = 0;
      for (let i = w.length - 1; i >= 0; i--) p = p * 4 + Number(w[i]);
      return p;
    });
  }

  private tile(z: number, tx: number, ty: number): Uint32Array | null {
    const key = `${z}/${tx}_${ty}`;
    let t = this.tiles.get(key);
    if (t === undefined) {
      const url = new URL(`tiles/${key}.png`, DIR);
      t = null;
      if (existsSync(url)) {
        const { data } = decodePng(readFileSync(url));
        t = new Uint32Array(TILE * TILE);
        for (let i = 0; i < t.length; i++) t[i] = (data[3 * i]! << 16) | (data[3 * i + 1]! << 8) | data[3 * i + 2]!;
      }
      this.tiles.set(key, t);
    }
    return t;
  }

  /** The side of a pixel at zoom z (0 to 6). */
  static pixel(z: number): number { return S / TILE / 2 ** z; }

  /** The index of the word at (x, y), read from the tiles of zoom z; −1 where there is none. */
  wordIndex(x: number, y: number, z: number): number {
    const p = Census.pixel(z), col = Math.floor(x / p), row = Math.floor((S - y) / p);
    if (col < 0 || row < 0) return -1;
    const t = this.tile(z, col >> 8, row >> 8);
    if (t === null) return -1;
    return (t[(row & 255) * TILE + (col & 255)]! & 0x3ffff) - 1; // bits 0–17: word index + 1
  }

  /**
   * The first k letters of word `index`, as a number that identifies them
   * (0 when the word is shorter than k letters, or index is −1).
   */
  prefix(index: number, k: number): number {
    if (index < 0 || this.words[index]!.length < k) return 0;
    return this.packed[index]! % 4 ** k;
  }

  /** The k-th letter (1-based) of word `index`: 1, 2 or 3, or 0 when the word is shorter. */
  letter(index: number, k: number): number {
    if (index < 0) return 0;
    const w = this.words[index]!;
    return w.length < k ? 0 : w.charCodeAt(k - 1) - 48;
  }
}
