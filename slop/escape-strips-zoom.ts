// Escape strips: render a zoom window (slop/escape-strips.ts --zoom) and list its strips.
//
//   node --experimental-strip-types slop/escape-strips-zoom.ts name:c0:r0:size:n
//
// Writes output/escape-strips/maps/zoom-<name>.png, three panels side by side:
//   escaping body, faded by escape time (t = 10 … 3000, log; black = no trusted escape in double precision);
//   one colour per bound-pair label (pairs of bodies that turn ≥ 4 syzygies while the third is away, in order,
//   then the escaper; see escape-strips-map.ts); black = no trusted escape;
//   label boundaries: white where a 4-neighbour has a different label or no escape.
// Prints the largest connected strips: label, nodes, share of the window, escape-time range.

import { createReadStream, mkdirSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { deflateSync } from "node:zlib";

const spec = process.argv[2]!.split(":"), name = spec[0]!;
const [c0, r0, side, n] = spec.slice(1).map(Number) as [number, number, number, number];
const root = new URL("../output/escape-strips/", import.meta.url);
type Rec = { k: number; l: number; code: number; tLast: number | null; syz: [number, number, number][]; agree: number };
const recs: Rec[] = [];   // streamed: a zoom file can pass Node's 512 MB string limit
for await (const line of createInterface({ input: createReadStream(new URL(`zoom-${name}.jsonl`, root)), crlfDelay: Infinity })) {
  if (!line) continue;
  try { recs.push(JSON.parse(line)); } catch { /* cut line */ }
}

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
const cell = (r: Rec) => {
  const i = Math.round(((r.k - 513 - c0) * n) / side - 0.5), j = Math.round(((511 - r.l - r0) * n) / side - 0.5);
  return j * n + i;
};
const at = new Map<number, Rec>(), lab = new Map<number, string>();
for (const r of recs) {
  const c = cell(r); at.set(c, r);
  if (r.code < 3 && r.tLast !== null) {
    const w = r.syz.filter((z) => z[0] <= r.tLast!).map((z) => z[1]).join("");
    if (r.agree >= w.length) lab.set(c, pairs(w, 4) + " >" + (r.code + 1));
  }
}

// Connected strips.
const comp = new Map<number, number>(), strips: { label: string; n: number; tMin: number; tMax: number }[] = [];
for (const c of lab.keys()) {
  if (comp.has(c)) continue;
  const id = strips.length, stack = [c], s = { label: lab.get(c)!, n: 0, tMin: Infinity, tMax: 0 };
  comp.set(c, id);
  while (stack.length) {
    const x = stack.pop()!, t = at.get(x)!.tLast!; s.n++; s.tMin = Math.min(s.tMin, t); s.tMax = Math.max(s.tMax, t);
    for (const y of [x - 1, x + 1, x - n, x + n]) {
      if ((y === x - 1 && x % n === 0) || (y === x + 1 && y % n === 0)) continue;
      if (!comp.has(y) && lab.get(y) === s.label) { comp.set(y, id); stack.push(y); }
    }
  }
  strips.push(s);
}
const esc = [...at.values()].filter((r) => r.code < 3).length;
console.log(`zoom ${name}: ${at.size} starts, ${esc} escapes (${(100 * esc / at.size).toFixed(1)}%), ${lab.size} labelled, ${new Set(lab.values()).size} labels, ${strips.length} strips`);
for (const s of strips.sort((a, b) => b.n - a.n).slice(0, 12))
  console.log(`  ${s.label.padEnd(22)} ${String(s.n).padStart(6)} nodes ${(100 * s.n / at.size).toFixed(1).padStart(5)}%   t ${s.tMin.toFixed(1)} – ${s.tMax.toFixed(1)}`);
const big = strips.filter((s) => s.n >= 50).reduce((a, s) => a + s.n, 0);
console.log(`  strips of ≥ 50 nodes hold ${(100 * big / Math.max(1, lab.size)).toFixed(1)}% of labelled escapes`);

const BODY = [[0x2a, 0x78, 0xd6], [0xeb, 0x68, 0x34], [0x1b, 0xaf, 0x7a]];
const hash = (s: string) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const hsl = (h: number, s: number, l: number) => {
  const f = (m: number) => { const k = (m + h / 30) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return [f(0), f(8), f(4)];
};
const gap = 6, OW = 3 * n + 2 * gap, px: number[][] = Array.from({ length: OW * n }, () => [255, 255, 255]);
for (let c = 0; c < n * n; c++) {
  const r = at.get(c), x = c % n, y = Math.floor(c / n);
  if (!r) continue;
  let a = [20, 20, 20], b = [20, 20, 20], e = [20, 20, 20];
  if (r.code < 3 && r.tLast !== null) {
    const f = Math.min(1, Math.max(0, Math.log(Math.max(1, r.tLast) / 10) / Math.log(300)));
    a = BODY[r.code]!.map((v) => Math.round(v + (0x3a - v) * 0.85 * f));
  }
  const L = lab.get(c);
  if (L !== undefined) {
    const h = hash(L); b = hsl(h % 360, 0.55 + 0.35 * ((h >>> 9) % 100) / 100, 0.42 + 0.2 * ((h >>> 17) % 100) / 100);
    const edge = [c - 1, c + 1, c - n, c + n].some((d) => d >= 0 && d < n * n && lab.get(d) !== L);
    e = edge ? [235, 235, 235] : b.map((v) => Math.round(v * 0.45));
  }
  px[y * OW + x] = a; px[y * OW + n + gap + x] = b; px[y * OW + 2 * (n + gap) + x] = e;
}
mkdirSync(new URL("maps/", root), { recursive: true });
writeFileSync(new URL(`maps/zoom-${name}.png`, root), png(px, OW, n));

function png(pixels: number[][], W: number, H: number): Buffer {
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) raw.set(pixels[y * W + x]!, y * (W * 3 + 1) + 1 + x * 3);
  const table = Array.from({ length: 256 }, (_, m) => { let c = m; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf: Buffer) => { let c = 0xffffffff; for (const b of buf) c = table[(c ^ b) & 0xff]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]), c = Buffer.alloc(4); c.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, c]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
