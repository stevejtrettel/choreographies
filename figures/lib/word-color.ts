// Ways to color a cylinder set by its word (in the paper's body names).

import { colorOfName, fromOklab, glow, shade, toOklab, wash } from "./style.ts";
import type { SyzygyMap } from "./syzygy-map.ts";
import type { Sample } from "./word-map.ts";

type RGB = readonly [number, number, number];

/**
 * - "checker": the hue is the body in the middle at syzygy k (the word's k-th
 *             letter), in a pale or a deep shade that changes across every
 *             border, like the squares of a checkerboard. See `parity`.
 * - "syzygy": the same hue, with a brightness that varies within a set: where
 *             the middle body is between the other two at syzygy k, pale at
 *             the midpoint (the Euler configuration), deep when it is close to
 *             one of them (a near-collision). See syzygyFill.
 * - "last":   the hue alone: the body in the middle at syzygy k.
 * - "family": the hue is the first letter, for all k, so a set keeps the hue
 *             of the set it came from; the shade tells the sets of one hue apart.
 * - "tree":   the hue family is the first letter; each later letter moves the colour within the
 *             family, so every border is a change of colour, bigger for earlier splits. See treeColor.
 * - "none":   white.
 */
export type Coloring = "checker" | "syzygy" | "last" | "family" | "tree" | "none";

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

/**
 * The parity (0 or 1) of the first k letters of a word: whether the number of
 * pairs of letters that are out of order is even or odd. "Out of order" is
 * meant cyclically, 1 → 2 → 3 → 1: a pair of letters a … b (a earlier in the
 * word) is out of order when b comes just before a in that cycle (so 1 … 3,
 * 2 … 1 and 3 … 2).
 *
 * Why this colors the map like a checkerboard: crossing a border between two
 * cylinder sets swaps two neighboring letters of the word (the border is a
 * binary collision; see figures/README.md). The swap reverses that one pair,
 * and of two different letters exactly one order is "out of order", so the
 * count changes by one. Counting cyclically makes the coloring keep the
 * picture's threefold symmetry: renaming the bodies 1 → 2 → 3 → 1 changes no
 * pair's status.
 */
export function parity(word: string, k: number): 0 | 1 {
  let count = 0;
  for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) {
    if ((Number(word[i]) - Number(word[j]) + 3) % 3 === 1) count++; // the later letter is the one before the earlier
  }
  return (count % 2) as 0 | 1;
}

/**
 * The "tree" colour of a word's first k letters. The first letter picks the hue family: the color
 * of body `nameOf(letter)` (1 blue, 2 orange, 3 green). Each later letter is one binary choice: the
 * next body in the cycle 1 → 2 → 3 or the previous one (a repeat counts half). Read as an address in
 * the tree of words, the odd choices shift the lightness and the even ones the hue (±15°), each as a
 * binary fraction, the middle of its interval. So sets that split early differ much in colour, sets
 * that split late a little, and every border is a change of colour.
 * `from` (1-based, default 1): the letter that picks the family; letters before it are ignored
 * (on the Anosova domain every word begins 13, so its picture starts the tree at letter 3).
 */
export function treeColor(word: string, k: number, nameOf: (letter: number) => number = (b) => b, from = 1): RGB {
  const [, a0, b0] = toOklab(colorOfName(nameOf(Number(word[from - 1])))), hue0 = Math.atan2(b0, a0);
  const axis = [0, 0], weight = [0.5, 0.5];
  for (let j = from; j < k; j++) {
    const step = (Number(word[j]) - Number(word[j - 1]) + 3) % 3, bit = step === 1 ? 1 : step === 2 ? 0 : 0.5, ax = (j - from + 1) % 2;
    axis[ax]! += weight[ax]! * bit; weight[ax]! /= 2;
  }
  const h = axis[0]! + weight[0]!, l = axis[1]! + weight[1]!;
  const hue = hue0 + ((h - 0.5) * 30 * Math.PI) / 180, L = 0.55 + 0.4 * l, C = 0.14 - 0.09 * l;
  return fromOklab(L, C * Math.cos(hue), C * Math.sin(hue));
}

/** The fill of a word's k-cylinder set under a flat coloring; null (gray) if the word is shorter than k. */
export function wordFill(coloring: Exclude<Coloring, "syzygy">, k: number, treeFrom = 1): (word: string) => RGB | null {
  if (coloring === "none") return () => [255, 255, 255];
  if (coloring === "last") return (word) => (word.length < k ? null : wash(Number(word[k - 1])));
  if (coloring === "tree") return (word) => (word.length < k ? null : k < treeFrom ? treeColor(word, k, undefined, k) : treeColor(word, k, undefined, treeFrom));
  if (coloring === "checker") return (word) => {
    if (word.length < k) return null;
    return glow(Number(word[k - 1]), parity(word, k) === 0 ? 0.9 : 0.6);
  };
  return (word) => (word.length < k ? null : shade(Number(word[0]), k === 1 ? 0.5 : 0.12 + 0.76 * address(word, k)));
}
