// Escape strips: compact one run file (slop/escape-strips.ts output) into per-start summary records, the record
// format proposed in docs/plans/escape-strips-refine.md. Reads output/escape-strips/<file>.jsonl, writes
// output/escape-strips/compact/<file>.jsonl, one line per start:
//   {k, l, code, t, tDiv, tLast, ms, agree, nsyz, nAfter, ph: [[pair, count, tEnd], …]}
// ph: the bound-pair phases before tLast (runs of ≥ 4 syzygies alternating between the same two bodies; a
// repeat of the same pair merges, counts added), from the 1e-13 run; null when the escape is not trusted
// (code ≥ 3, or the two runs disagree on a letter before tLast). nAfter: syzygies after tLast (the departing
// binary spinning), which the full files store and the compact ones drop. pt: see below.
//
//   node --experimental-strip-types slop/escape-strips-compact.ts zoom-rings

import { createReadStream, createWriteStream, mkdirSync } from "node:fs";
import { createInterface } from "node:readline";

const name = process.argv[2]!;
const root = new URL("../output/escape-strips/", import.meta.url);
mkdirSync(new URL("compact/", root), { recursive: true });
const out = createWriteStream(new URL(`compact/${name}.jsonl`, root));

type Rec = { k: number; l: number; code: number; t: number; tDiv: number | null; tLast: number | null; syz: [number, number, number][]; agree: number; ms: number };

export function phases(w: number[], tt: number[], R = 4): [string, number, number][] {
  const out: [string, number, number][] = [];
  let i = 0;
  while (i < w.length) {
    let j = i + 1;
    if (j < w.length && w[j] !== w[i]) { j = i + 2; while (j < w.length && w[j] === w[j - 2]) j++; }
    if (j - i >= R) {
      const p = [w[i], w[i + 1]].sort().join(""), last = out[out.length - 1];
      if (last && last[0] === p) { last[1] += j - i; last[2] = tt[j - 1]!; } else out.push([p, j - i, tt[j - 1]!]);
      i = j;
    } else i++;
  }
  return out;
}

let n = 0, bytesIn = 0, bytesOut = 0;
for await (const line of createInterface({ input: createReadStream(new URL(`${name}.jsonl`, root)), crlfDelay: Infinity })) {
  if (!line) continue;
  let r: Rec;
  try { r = JSON.parse(line); } catch { continue; }
  bytesIn += line.length + 1;
  const before = r.tLast === null ? r.syz.length : r.syz.filter((z) => z[0] <= r.tLast!).length;
  let ph: [string, number, number][] | null = null;
  if (r.code < 3 && r.tLast !== null && r.agree >= before)
    ph = phases(r.syz.slice(0, before).map((z) => z[1]), r.syz.slice(0, before).map((z) => z[0]));
  // pt: for every start without a trusted escape, the phases of its trusted prefix (letters both runs agree on,
  // and before divergence); the last phase is dropped, since it may still have been running at the cut.
  let pt: [string, number, number][] | null = null;
  if (!ph) {
    let m = Math.min(r.agree, r.syz.length);
    if (r.tDiv !== null) while (m > 0 && r.syz[m - 1]![0] > r.tDiv) m--;
    pt = phases(r.syz.slice(0, m).map((z) => z[1]), r.syz.slice(0, m).map((z) => z[0])).slice(0, -1);
  }
  const s = JSON.stringify({ k: r.k, l: r.l, code: r.code, t: r.t, tDiv: r.tDiv, tLast: r.tLast, ms: r.ms, agree: r.agree, nsyz: r.syz.length, nAfter: r.syz.length - before, ph, pt });
  bytesOut += s.length + 1;
  out.write(s + "\n");
  n++;
}
out.end();
console.log(`${name}: ${n} starts, ${(bytesIn / n).toFixed(0)} → ${(bytesOut / n).toFixed(0)} bytes per start`);
