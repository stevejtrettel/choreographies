// Escape strips, pilot analysis: are the early-escape strips the sets of starts with the same syzygy label?
//
//   node --experimental-strip-types slop/escape-strips-map.ts [grid=512]
//
// Reads output/escape-strips/pilot-<grid>.jsonl (slop/escape-strips.ts). For every trusted escape it forms
// candidate labels from the syzygy sequence and the escaping body:
//   raw   every letter up to tLast (the last time the escaper was within 2 L0 of the pair), + escaper
//   alt   raw with each run of ≥ 3 letters alternating between the same two bodies (a tight pair's turns,
//         whose count varies smoothly across the map) replaced by one token "(ab)"
// and reports, per label: distinct labels, 4-neighbour escape pairs with different labels, and the share of
// escapes in connected same-label strips of ≥ 10 nodes. Writes maps/strips-<label>-<grid>.png (one colour per
// strip, hashed from the label; black = no trusted escape in double precision, white = outside the wedge).

import { createReadStream, mkdirSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { deflateSync } from "node:zlib";

const grid = Number(process.argv[2] ?? 512), step = 1024 / grid, off = step === 1 ? 0 : 1;
const root = new URL("../output/escape-strips/", import.meta.url);
type Rec = { k: number; l: number; code: number; tLast: number | null; syz: [number, number, number][]; agree: number };
const recs: Rec[] = [];   // streamed: the 1024 file can pass Node's 512 MB string limit
for await (const line of createInterface({ input: createReadStream(new URL(`pilot-${grid}.jsonl`, root)), crlfDelay: Infinity })) {
  if (!line) continue;
  try { recs.push(JSON.parse(line)); } catch { /* cut line */ }
}

function collapse(w: string): string {
  let out = "", i = 0;
  while (i < w.length) {
    let j = i + 1;                                                   // w[i, j) alternates between two letters
    if (j < w.length && w[j] !== w[i]) { j = i + 2; while (j < w.length && w[j] === w[j - 2]) j++; }
    if (j - i >= 3) { out += `(${[w[i], w[i + 1]].sort().join("")})`; i = j; } else { out += w[i]; i++; }
  }
  return out;
}

/** The bound-pair sequence: runs of ≥ R letters alternating between the same two bodies (a pair turning while the
 *  third is away), as pair tokens, repeats merged; everything between runs is dropped. */
function pairs(w: string, R: number): string {
  const out: string[] = [];
  let i = 0;
  while (i < w.length) {
    let j = i + 1;
    if (j < w.length && w[j] !== w[i]) { j = i + 2; while (j < w.length && w[j] === w[j - 2]) j++; }
    if (j - i >= R) { const t = [w[i], w[i + 1]].sort().join(""); if (out[out.length - 1] !== t) out.push(t); i = j; } else i++;
  }
  return out.join(" ");
}
const upTo = (r: Rec) => r.syz.filter((z) => z[0] <= r.tLast!).map((z) => z[1]).join("");

const LABELS: Record<string, (r: Rec) => string> = {
  raw: (r) => r.syz.filter((z) => z[0] <= r.tLast!).map((z) => z[1]).join("") + ">" + (r.code + 1),
  alt: (r) => collapse(upTo(r)) + ">" + (r.code + 1),
  pairs3: (r) => pairs(upTo(r), 3) + " >" + (r.code + 1),
  pairs4: (r) => pairs(upTo(r), 4) + " >" + (r.code + 1),
  pairs6: (r) => pairs(upTo(r), 6) + " >" + (r.code + 1),
};

const k0 = 513, l1 = 511, W = Math.floor((1023 - k0) / step) + 1, H = Math.floor((l1 - 68) / step) + 1;
const idx = (k: number, l: number) => ((l1 - l) / step) * W + (k - k0) / step;
const at = new Map<number, Rec>();
for (const r of recs) if ((r.k - off) % step === 0 && (r.l - off) % step === 0) at.set(idx(r.k, r.l), r);
const esc = [...at.values()].filter((r) => r.code < 3 && r.tLast !== null && r.agree >= r.syz.filter((z) => z[0] <= r.tLast!).length);
console.log(`${grid} grid: ${at.size} starts, ${esc.length} trusted escapes with trusted letters up to tLast`);

const hash = (s: string) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const hsl = (h: number, s: number, l: number) => {
  const f = (n: number) => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return [f(0), f(8), f(4)];
};
mkdirSync(new URL("maps/", root), { recursive: true });
for (const [name, fn] of Object.entries(LABELS)) {
  const lab = new Map<number, string>();
  for (const r of esc) lab.set(idx(r.k, r.l), fn(r));
  let pairs = 0, diff = 0;
  for (const [i, a] of lab) for (const j of [i + 1, i + W]) { const b = lab.get(j); if (b === undefined || (j === i + 1 && j % W === 0)) continue; pairs++; if (a !== b) diff++; }
  // Connected same-label components.
  const comp = new Map<number, number>(), sizes: number[] = [];
  for (const i of lab.keys()) {
    if (comp.has(i)) continue;
    const id = sizes.length, stack = [i]; comp.set(i, id); let n = 0;
    while (stack.length) {
      const c = stack.pop()!; n++;
      for (const j of [c - 1, c + 1, c - W, c + W]) {
        if ((j === c - 1 && c % W === 0) || (j === c + 1 && j % W === 0)) continue;
        if (!comp.has(j) && lab.get(j) === lab.get(c)) { comp.set(j, id); stack.push(j); }
      }
    }
    sizes.push(n);
  }
  const big = sizes.filter((n) => n >= 10), inBig = big.reduce((a, b) => a + b, 0);
  const distinct = new Set(lab.values()).size;
  const lens = [...lab.values()].map((s) => s.length).sort((a, b) => a - b);
  console.log(`${name}: ${distinct} labels, ${sizes.length} strips (${big.length} with ≥ 10 nodes holding ${(100 * inBig / lab.size).toFixed(1)}% of escapes); neighbour pairs differing ${(100 * diff / pairs).toFixed(1)}%; label length median ${lens[lens.length >> 1]}`);
  const top = new Map<string, number>(); for (const s of lab.values()) top.set(s, (top.get(s) ?? 0) + 1);
  console.log("  largest labels: " + [...top].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([s, n]) => `${s} ${n}`).join(", "));
  const px: number[][] = Array.from({ length: W * H }, () => [255, 255, 255]);
  for (const [i, r] of at) px[i] = [20, 20, 20];
  for (const [i, s] of lab) { const h = hash(s); px[i] = hsl(h % 360, 0.55 + 0.35 * ((h >>> 9) % 100) / 100, 0.42 + 0.2 * ((h >>> 17) % 100) / 100); }
  writeFileSync(new URL(`maps/strips-${name}-${grid}.png`, root), png(px, W, H));
}

function png(pixels: number[][], W: number, H: number): Buffer {
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) raw.set(pixels[y * W + x]!, y * (W * 3 + 1) + 1 + x * 3);
  const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf: Buffer) => { let c = 0xffffffff; for (const b of buf) c = table[(c ^ b) & 0xff]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]), c = Buffer.alloc(4); c.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, c]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
