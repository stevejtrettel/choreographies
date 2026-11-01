// Which syzygy words occur in a refined census, and which don't.
//
//   node slop/syzygy-word-stats.ts <name> [--length=20]
//
// Reads every saved start of output/refine/<name>/ and keeps the first `length`
// letters of each word trusted that far. An escape's word continues as its
// binary's ijij… forever (census-core.ts), so an escape is extended by that tail.
// Prints, and writes to output/word-stats/<name>-<length>.json:
//   - distinct beginnings of each length n ≤ length, against 3^n and 3·2^(n−1)
//     (the count with no letter repeated);
//   - the factors (subwords) of length ≤ 8 that occur, and the minimal missing
//     ones: missing, while both of their subwords one letter shorter occur;
//   - the words that use only two letters, from the start.
// A word "missing" here was not seen at the census's resolution: a word whose
// region is thinner than the finest spacing can be missed. So each count is also
// given for words seen at least 10 times, to show what rests on single starts.
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { readJobFile, roundDir, rounds } from "./refine-store.ts";
import { REASONS } from "./census-core.ts";

const [name, ...args] = process.argv.slice(2);
if (!name) throw new Error("usage: node slop/syzygy-word-stats.ts <name> [--length=20]");
const N = Number(args.find((a) => a.startsWith("--length="))?.slice(9) ?? 20);
const ESCAPE = REASONS.indexOf("escape");

/** The first N letters of a line's word, or undefined if it isn't trusted that far. */
function head(w: string, r: number): string | undefined {
  if (w.length >= N) return w.slice(0, N);
  if (r !== ESCAPE || w.length < 2) return undefined;
  // The escaping body is the one missing from the last two letters' binary.
  const [a, b] = [w[w.length - 2], w[w.length - 1]];
  if (a === b) return undefined;
  let out = w;
  while (out.length < N) out += out.length % 2 === w.length % 2 ? a : b;
  return out;
}

// Count each N-letter word over all saved starts.
const count = new Map<string, number>();
let starts = 0, used = 0, escapes = 0;
for (const n of rounds(name)) {
  const dir = roundDir(name, n);
  for (const f of readdirSync(dir)) {
    if (!f.endsWith(".jsonl") && !f.endsWith(".jsonl.part")) continue;
    for (const l of readJobFile(dir, f).split("\n")) {
      if (l.trim() === "") continue;
      let o: { w: string; r: number };
      try { o = JSON.parse(l); } catch { continue; }
      starts++;
      const h = head(o.w, o.r);
      if (h === undefined) continue;
      used++;
      if (o.w.length < N) escapes++;
      count.set(h, (count.get(h) ?? 0) + 1);
    }
  }
}
console.log(`${name}: ${starts} starts, ${used} trusted to ${N} letters (${escapes} of them escapes, extended by their tails); ${count.size} distinct ${N}-letter words`);

// Distinct beginnings by length, all and seen ≥ 10 times.
const MIN = 10;
const byLength: { n: number; all: number; seen10: number; possible: number; noRepeat: number }[] = [];
for (let n = 1; n <= N; n++) {
  const c = new Map<string, number>();
  for (const [w, k] of count) c.set(w.slice(0, n), (c.get(w.slice(0, n)) ?? 0) + k);
  byLength.push({ n, all: c.size, seen10: [...c.values()].filter((k) => k >= MIN).length, possible: 3 ** n, noRepeat: 3 * 2 ** (n - 1) });
}
console.log("\nDistinct beginnings of length n:");
console.log("   n        seen    seen≥10       3^n   no repeats");
for (const b of byLength) console.log(`  ${String(b.n).padStart(2)} ${String(b.all).padStart(11)} ${String(b.seen10).padStart(10)} ${String(b.possible).padStart(9)} ${String(b.noRepeat).padStart(12)}`);

// Factors (subwords anywhere in the N letters) of length ≤ 8, with how many
// starts show each; minimal missing factors.
const F = Math.min(8, N);
const factors: Map<string, number>[] = [new Map([["", used]])];
for (let m = 1; m <= F; m++) {
  const c = new Map<string, number>();
  for (const [w, k] of count) {
    const seen = new Set<string>();
    for (let i = 0; i + m <= w.length; i++) seen.add(w.slice(i, i + m));
    for (const s of seen) c.set(s, (c.get(s) ?? 0) + k);
  }
  factors.push(c);
}
const all = (m: number): string[] => (m === 0 ? [""] : all(m - 1).flatMap((s) => ["1", "2", "3"].map((a) => s + a)));
const minimalMissing: { word: string; m: number }[] = [];
const rare: { word: string; starts: number }[] = [];
for (let m = 1; m <= F; m++) for (const s of all(m)) {
  const k = factors[m]!.get(s) ?? 0;
  const parents = (factors[m - 1]!.get(s.slice(1)) ?? 0) > 0 && (factors[m - 1]!.get(s.slice(0, -1)) ?? 0) > 0;
  if (k === 0 && parents) minimalMissing.push({ word: s, m });
  if (k > 0 && k < MIN) rare.push({ word: s, starts: k });
}
console.log(`\nFactors seen, by length (of 3^m): ${factors.slice(1).map((c, i) => `${i + 1}: ${c.size}/${3 ** (i + 1)}`).join(", ")}`);
console.log(`Minimal missing factors (length ≤ ${F}): ${minimalMissing.length}`);
for (let m = 1; m <= F; m++) {
  const ws = minimalMissing.filter((x) => x.m === m).map((x) => x.word);
  if (ws.length) console.log(`  ${m}: ${ws.length > 40 ? ws.slice(0, 40).join(" ") + ` … (+${ws.length - 40})` : ws.join(" ")}`);
}
console.log(`Factors seen fewer than ${MIN} times: ${rare.length}${rare.length ? ": " + rare.slice(0, 30).map((x) => `${x.word}(${x.starts})`).join(" ") : ""}`);

// Two-letter words.
const two = [...count].filter(([w]) => new Set(w).size <= 2).sort((a, b) => b[1] - a[1]);
console.log(`\n${N}-letter words using only two letters: ${two.length}`);
for (const [w, k] of two.slice(0, 30)) console.log(`  ${w}  ${k} starts`);

mkdirSync(new URL("../output/word-stats/", import.meta.url), { recursive: true });
const out = new URL(`../output/word-stats/${name}-${N}.json`, import.meta.url);
writeFileSync(out, JSON.stringify({
  name, length: N, starts, used, escapes, byLength,
  factors: factors.slice(1).map((c) => Object.fromEntries([...c].sort((a, b) => b[1] - a[1]))),
  minimalMissing, twoLetter: Object.fromEntries(two),
  words: Object.fromEntries([...count].sort((a, b) => b[1] - a[1])),
}));
console.log(`\nwrote ${out.pathname}`);
