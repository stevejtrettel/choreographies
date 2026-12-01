// Status map of the equal-mass wedge at 1024 (docs/plans/escape-wedge.md).
// Colour = trusted escape (any stage); black = undecided after every stage run on it so far;
// grey = undecided in double, double-double not run yet. Also a 512 map (odd nodes only).
//
//   node --experimental-strip-types slop/escape-wedge-map.ts
//
// Writes output/escape-wedge/maps/status-1024.png, status-512.png and prints counts.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { inWedge } from "./escape-wedge.ts";

const BODY = [[0x2a, 0x78, 0xd6], [0xeb, 0x68, 0x34], [0x1b, 0xaf, 0x7a]]; // viz/theme.ts
const BLACK = [0x14, 0x14, 0x14], GREY = [0xc9, 0xc7, 0xc1], WHITE = [0xff, 0xff, 0xff];
const root = new URL("../output/escape-wedge/", import.meta.url);
const rd = (u: URL) => existsSync(u) ? readFileSync(u, "utf8").split("\n").filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }) : [];

const s1 = new Map(rd(new URL("stage1.jsonl", root)).map((r) => [`${r.k},${r.l}`, r]));
const best = new Map<string, number>();   // node → trusted body
const tried = new Set<string>();          // node → an expensive stage ran on it
const deep = new Set<string>();           // node → 64 or 48 digits ran on it
const oldDir = new URL("../output/escape-maps/1-1-1/stage3/", import.meta.url);
for (const f of readdirSync(oldDir)) for (const r of rd(new URL(f, oldDir))) {
  if (r.val === 1) continue;
  const key = `${2 * r.i + 1},${2 * r.j + 1}`;
  tried.add(key); if (r.code < 3) best.set(key, r.code);
}
for (const f of ["pilot.jsonl", "run.jsonl"]) for (const r of rd(new URL(f, root))) {
  if (r.kind !== "main") continue;
  const key = `${r.k},${r.l}`;
  tried.add(key); if (r.method !== "I3dd") deep.add(key);
  if (r.code < 3) best.set(key, r.code);
}

function render(step: 1 | 2) {
  // Wedge bounding box on the 1024 grid: k = 513 … 1023, l = 68 … 511 (v < 0).
  const k0 = 513, l1 = 511, W = Math.ceil((1023 - k0 + 1) / step), H = Math.ceil((l1 - 68 + 1) / step);
  const px: number[][] = Array.from({ length: W * H }, () => WHITE);
  const c = { n: 0, cheap: 0, expensive: 0, black: 0, grey: 0, deep: 0 };
  for (const [key, r] of s1) {
    const k = r.k as number, l = r.l as number;
    if (step === 2 && (k % 2 === 0 || l % 2 === 0)) continue;
    const x = Math.floor((k - k0) / step), y = Math.floor((l1 - l) / step);
    let col: number[];
    c.n++;
    if (r.code < 3) { col = BODY[r.code]!; c.cheap++; }
    else if (best.has(key)) { col = BODY[best.get(key)!]!; c.expensive++; }
    else if (tried.has(key)) { col = BLACK; c.black++; }
    else { col = GREY; c.grey++; }
    if (deep.has(key)) c.deep++;
    px[y * W + x] = col;
  }
  void inWedge;
  return { px, W, H, c };
}

mkdirSync(new URL("maps/", root), { recursive: true });
for (const step of [1, 2] as const) {
  const { px, W, H, c } = render(step);
  writeFileSync(new URL(`maps/status-${step === 1 ? 1024 : 512}.png`, root), png(px, W, H));
  const pct = (x: number) => `${(100 * x / c.n).toFixed(1)}%`;
  console.log(`${step === 1 ? 1024 : 512}: ${c.n} nodes; trusted ${pct(c.cheap + c.expensive)} (cheap ${pct(c.cheap)}, expensive ${pct(c.expensive)}); black ${pct(c.black)}; grey (not run yet) ${pct(c.grey)}; 48/64-digit tried on ${c.deep}`);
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
