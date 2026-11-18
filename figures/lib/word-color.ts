// Ways to color a cylinder set by its word (in the paper's body names).

import { shade, wash } from "./style.ts";

type RGB = readonly [number, number, number];

/**
 * - "last":   the body in the middle at syzygy k (the word's k-th letter).
 * - "family": the hue is the first letter, for all k, so a set keeps the hue
 *             of the set it came from; the shade tells the sets of one hue apart.
 * - "none":   white.
 */
export type Coloring = "last" | "family" | "none";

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

/** The fill of a word's k-cylinder set under a coloring; null (gray) if the word is shorter than k. */
export function wordFill(coloring: Coloring, k: number): (word: string) => RGB | null {
  if (coloring === "none") return () => [255, 255, 255];
  if (coloring === "last") return (word) => (word.length < k ? null : wash(Number(word[k - 1])));
  return (word) => (word.length < k ? null : shade(Number(word[0]), k === 1 ? 0.5 : 0.12 + 0.76 * address(word, k)));
}
