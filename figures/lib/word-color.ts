// Ways to color a cylinder set by its word (in the paper's body names).

import { glow, shade, wash } from "./style.ts";
import type { SyzygyMap } from "./syzygy-map.ts";
import type { Sample } from "./word-map.ts";

type RGB = readonly [number, number, number];

/**
 * - "syzygy": the k-th syzygy itself, as a point of the equator of the shape
 *             sphere. The hue is the body in the middle (the word's k-th
 *             letter), and the brightness where it is between the other two:
 *             pale at the midpoint (the Euler configuration), deep when it is
 *             close to one of them (a near-collision). See syzygyFill.
 * - "pair":   the last two letters, flat: the hue is the body in the middle at
 *             syzygy k, and it is pale or deep by which of the other two
 *             bodies was in the middle at syzygy k − 1 (pale: the next body in
 *             the cyclic order 1 → 2 → 3 → 1; deep: the previous one; in
 *             between: the same body twice). Six colors, one per ordered pair.
 * - "last":   the hue alone: the body in the middle at syzygy k.
 * - "family": the hue is the first letter, for all k, so a set keeps the hue
 *             of the set it came from; the shade tells the sets of one hue apart.
 * - "none":   white.
 */
export type Coloring = "syzygy" | "pair" | "last" | "family" | "none";

/**
 * Where a word sits among the words that begin with its first letter, from 0
 * to 1. After the first letter, each letter of a word without repeats is one
 * of two: the next body in the cyclic order 1 → 2 → 3 → 1, or the previous
 * one. Reading "next" as the binary digit 1 and "previous" as 0 makes the
 * word a binary fraction (a repeated letter counts as a half digit). A set's
 * two halves at the next k then get shades on either side of its own.
 */
function address(word: string, k: number): number {
  let t = 0, digit = 0.5;
  for (let j = 1; j < k; j++) {
    const step = (Number(word[j]) - Number(word[j - 1]) + 3) % 3; // 1: next, 2: previous, 0: repeat
    t += digit * (step === 1 ? 1 : step === 2 ? 0 : 0.5);
    digit /= 2;
  }
  return t + digit; // the middle of the interval of words that begin this way
}

/**
 * The brightness scale of the "syzygy" coloring: ρ from RATIO_DEEP (and
 * anything nearer a collision) to 1/2, evenly in log ρ. A logarithmic scale
 * because most syzygies are near-collisions: at the first syzygy the median ρ
 * is 0.004.
 */
export const RATIO_DEEP = 1e-4;

/**
 * The "syzygy" coloring of syzygy k. The returned function takes the start as
 * well as the word, so it is asked sample by sample (see WordMapOptions.fill).
 */
export function syzygyFill(map: SyzygyMap, k: number): (word: string, sample?: Sample) => RGB | null {
  const low = Math.log10(RATIO_DEEP), high = Math.log10(0.5);
  return (word: string, sample: Sample | undefined) => {
    if (word.length < k) return null;
    const name = Number(word[k - 1]);
    if (sample === undefined) return wash(name);
    const logRatio = map.logRatio(sample.x, sample.y, k);
    return glow(name, Number.isNaN(logRatio) ? 0.5 : Math.min(1, Math.max(0, (logRatio - low) / (high - low))));
  };
}

/** The fill of a word's k-cylinder set under a flat coloring; null (gray) if the word is shorter than k. */
export function wordFill(coloring: Exclude<Coloring, "syzygy">, k: number): (word: string) => RGB | null {
  if (coloring === "none") return () => [255, 255, 255];
  if (coloring === "last") return (word) => (word.length < k ? null : wash(Number(word[k - 1])));
  if (coloring === "pair") return (word) => {
    if (word.length < k) return null;
    const name = Number(word[k - 1]);
    if (k === 1) return glow(name, 0.55);
    const step = (name - Number(word[k - 2]) + 3) % 3; // 1: the previous letter is the body before this one in 1 → 2 → 3 → 1
    return glow(name, step === 1 ? 0.85 : step === 2 ? 0.3 : 0.55);
  };
  return (word) => (word.length < k ? null : shade(Number(word[0]), k === 1 ? 0.5 : 0.12 + 0.76 * address(word, k)));
}
