// The island of the stable story (docs/stable-story/figures/island-fates.png, the other machine's
// run at masses 2:3:4): read the picture, and say which starts (x, y) it shows black (stable).
// Its plot area is pixels 42..1265 × 42..1439, the box x 0.0357..0.1098, y 0..0.0846.

import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";

export const ISLAND_BOX = { x0: 0.0357, x1: 0.1098, y0: 0, y1: 0.0846 } as const;
export const ISLAND_CROP = { x: 42, y: 42, w: 1224, h: 1398 } as const;

/** An 8-bit RGB, non-interlaced PNG. */
export function readPng(f: string): { W: number; H: number; px: Buffer } {
  const b = readFileSync(f); let o = 8, W = 0, H = 0; const idat: Buffer[] = [];
  while (o < b.length) { const n = b.readUInt32BE(o), t = b.toString("ascii", o + 4, o + 8), d = b.subarray(o + 8, o + 8 + n);
    if (t === "IHDR") { W = d.readUInt32BE(0); H = d.readUInt32BE(4); } if (t === "IDAT") idat.push(d); o += 12 + n; }
  const raw = inflateSync(Buffer.concat(idat)), st = W * 3, px = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++) { const f = raw[y * (st + 1)]!, r = raw.subarray(y * (st + 1) + 1, (y + 1) * (st + 1));
    for (let i = 0; i < st; i++) { const a = i >= 3 ? px[y * st + i - 3]! : 0, up = y ? px[(y - 1) * st + i]! : 0, c = y && i >= 3 ? px[(y - 1) * st + i - 3]! : 0;
      const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c);
      px[y * st + i] = (r[i]! + [0, a, up, (a + up) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? up : c][f]!) & 255; } }
  return { W, H, px };
}

/** Is the start (x, |y|) black (stable) in the island picture? Outside the box: false. */
export function islandMask(file = "docs/stable-story/figures/island-fates.png"): (x: number, y: number) => boolean {
  const { W, px } = readPng(file), B = ISLAND_BOX, C = ISLAND_CROP;
  return (x, y) => {
    const i = Math.floor(C.x + ((x - B.x0) / (B.x1 - B.x0)) * C.w), j = Math.min(C.y + C.h - 1, Math.floor(C.y + C.h - (Math.abs(y) / B.y1) * C.h));
    if (i < C.x || i >= C.x + C.w || j < C.y) return false;
    const o = (j * W + i) * 3;
    return px[o]! < 40 && px[o + 1]! < 40 && px[o + 2]! < 40;
  };
}

/** Is the start (x, |y|) magenta in the island picture (chaotic, but still bound at t = 20 000)?
 *  The picture's magenta (200, 0, 160) appears darkened toward black, down to about (48, 0, 32), and
 *  lightened toward the pale background, up to about (211, 118, 205); this takes any pixel with
 *  r − g > 40 and b − g > 20, which excludes black, grey, the pale background and its blue lines.
 *  (Until 2026-12-08 it took r, b > 150, g < 160, which missed the darker shades.) */
export function islandPink(file = "docs/stable-story/figures/island-fates.png"): (x: number, y: number) => boolean {
  const { W, px } = readPng(file), B = ISLAND_BOX, C = ISLAND_CROP;
  return (x, y) => {
    const i = Math.floor(C.x + ((x - B.x0) / (B.x1 - B.x0)) * C.w), j = Math.min(C.y + C.h - 1, Math.floor(C.y + C.h - (Math.abs(y) / B.y1) * C.h));
    if (i < C.x || i >= C.x + C.w || j < C.y) return false;
    const o = (j * W + i) * 3;
    const r = px[o]!, g = px[o + 1]!, b = px[o + 2]!;
    return r - g > 40 && b - g > 20;
  };
}

/** The starts of the island spread scan (slop/prototypes/section/island-spread.ts), on the grid
 *  x = 0.036 + 0.001 i, y = 0.0005 + 0.001 j: "black" where the picture is black (379), "extra" where it
 *  is magenta plus (0.077, 0.0005), which the picture's white marker at P hides. */
export function spreadStarts(file = "docs/stable-story/figures/island-fates.png"): { black: [number, number][]; extra: [number, number][] } {
  const inI = islandMask(file), pink = islandPink(file), black: [number, number][] = [], extra: [number, number][] = [];
  for (let j = 0; j < 85; j++) for (let i = 0; i < 75; i++) {
    const x = +(0.036 + 0.001 * i).toFixed(4), y = +(0.0005 + 0.001 * j).toFixed(4);
    if (inI(x, y)) black.push([x, y]); else if (pink(x, y)) extra.push([x, y]);
  }
  extra.push([0.077, 0.0005]);
  return { black, extra };
}

/** The starts of the nested island grids: x = 0.036 + h i, y = 0.0005 + h j (so the grid of spacing h/2
 *  contains the grid of spacing h), each with its kind: "black" where the picture is black, "pink" where it
 *  is magenta (islandPink), "marker" where the picture's white triangle marking P (x 0.0762 … 0.0780,
 *  y < 0.0021, inside the island) hides it. At h = 0.001 this is spreadStarts' 379 + 35 + 1. */
export function gridStarts(h: number, file = "docs/stable-story/figures/island-fates.png"): { x: number; y: number; kind: "black" | "pink" | "marker" }[] {
  const inI = islandMask(file), pink = islandPink(file), out: { x: number; y: number; kind: "black" | "pink" | "marker" }[] = [];
  const nx = Math.round(0.075 / h), ny = Math.round(0.085 / h);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = +(0.036 + h * i).toFixed(6), y = +(0.0005 + h * j).toFixed(6);
    if (inI(x, y)) out.push({ x, y, kind: "black" });
    else if (pink(x, y)) out.push({ x, y, kind: "pink" });
    else if (Math.abs(x - 0.0771) < 0.001 && y < 0.0021) out.push({ x, y, kind: "marker" });
  }
  return out;
}
