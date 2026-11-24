// Escape-time maps of the equal-mass wedge at 1024 (docs/plans/escape-wedge.md).
// Hue = escaping body (as the status map); the escape time t (tLast: the last time the escaping body
// was within 2 L0 of the other two) sets how faded the colour is, on a log scale from T_LO (full
// colour) to T_HI (fully faded). Undecided nodes are black.
//   fade: early = full colour, late = mixed toward a neutral grey (desaturated, lightness kept)
//   dark: early = full colour, late = darkened toward a deep grey
//
//   node --experimental-strip-types slop/escape-wedge-timemap.ts [T_LO=10] [T_HI=3000]
//
// Writes output/escape-wedge/maps/time-fade-1024.png, time-dark-1024.png.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const T_LO = Number(process.argv[2] ?? 10), T_HI = Number(process.argv[3] ?? 3000);
const BODY = [[0x2a, 0x78, 0xd6], [0xeb, 0x68, 0x34], [0x1b, 0xaf, 0x7a]]; // viz/theme.ts
const BLACK = [0x14, 0x14, 0x14], WHITE = [0xff, 0xff, 0xff];
const root = new URL("../output/escape-wedge/", import.meta.url);
const rd = (u: URL) => existsSync(u) ? readFileSync(u, "utf8").split("\n").filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }) : [];

// node → [body, escape time]; the cheap verdict, else any trusted expensive one (they agree by construction).
const s1 = new Map(rd(new URL("stage1.jsonl", root)).map((r) => [`${r.k},${r.l}`, r]));
const esc = new Map<string, [number, number]>();
const oldDir = new URL("../output/escape-maps/1-1-1/stage3/", import.meta.url);
for (const f of readdirSync(oldDir)) for (const r of rd(new URL(f, oldDir)))
  if (r.val !== 1 && r.code < 3) esc.set(`${2 * r.i + 1},${2 * r.j + 1}`, [r.code, r.tLastB]);
for (const f of ["pilot.jsonl", "run.jsonl"]) for (const r of rd(new URL(f, root)))
  if (r.kind === "main" && r.code < 3) esc.set(`${r.k},${r.l}`, [r.code, r.tLast]);
for (const [key, r] of s1) if (r.code < 3) esc.set(key, [r.code, r.tLast]);

const fadeOf = (t: number) => Math.min(1, Math.max(0, Math.log(t / T_LO) / Math.log(T_HI / T_LO)));
const mix = (a: number[], b: number[], w: number) => a.map((x, i) => Math.round(x + (b[i]! - x) * w));
const lum = (c: number[]) => 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
const STYLES = {
  fade: (c: number[], s: number) => { const g = lum(c); return mix(c, [g, g, g], 0.9 * s); },
  dark: (c: number[], s: number) => mix(c, [0x3a, 0x38, 0x36], 0.85 * s),
};

const k0 = 513, l1 = 511, W = 1023 - k0 + 1, H = l1 - 68 + 1;
mkdirSync(new URL("maps/", root), { recursive: true });
for (const [name, style] of Object.entries(STYLES)) {
  const px: number[][] = Array.from({ length: W * H }, () => WHITE);
  for (const [key, r] of s1) {
    const e = esc.get(key);
    px[(l1 - r.l) * W + (r.k - k0)] = e ? style(BODY[e[0]]!, fadeOf(e[1])) : BLACK;
  }
  writeFileSync(new URL(`maps/time-${name}-1024.png`, root), png(px, W, H));
}
const ts = [...esc.values()].map((e) => e[1]).sort((a, b) => a - b);
console.log(`${esc.size} escapes; t median ${ts[ts.length >> 1]}, 90% ${ts[Math.floor(ts.length * 0.9)]}; fade from t = ${T_LO} to ${T_HI} (log)`);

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
