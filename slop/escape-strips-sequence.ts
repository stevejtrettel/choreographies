// Escape strips: a zoom sequence from the whole wedge down to the deepest ring window.
//
//   node --max-old-space-size=8000 --experimental-strip-types slop/escape-strips-sequence.ts
//
// Panels (square, N × N pixels), each a window of the 1024 map in its continuous pixel coordinates
// (column c = k − 513, row r = 511 − l; slop/escape-strips.ts --zoom uses the same ones):
//   0  the whole wedge                       the trusted wedge map (output/escape-relief-site/data.bin, all precisions)
//   1  shoe       228, 40, side 64           zoom-shoe.jsonl      (6 samples per 1024 pixel)
//   2  rings      274, 41, side 16           zoom-rings.jsonl     (a crop of the 272, 38, 24 window that fits in shoe)
//   3  ringcore   283, 47, side 4            zoom-ringcore.jsonl
//   4  ringcore2  284.51, 49.2, side 0.5     zoom-ringcore2.jsonl
// Colour: escaping body, faded toward grey-brown by escape time (t = 10 … 3000, log), as in the zoom maps.
// Black: panel 0, undecided after the 48/64-digit passes; panels 1–4, no trusted escape in double precision.
// White: outside the wedge or the data. Each screen pixel averages SS × SS samples. Each panel has a
// yellow box around the next panel's window, joined to it by yellow lines.
// Writes output/escape-strips/maps/sequence.png and sequence-<i>.png.

import { createReadStream, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { deflateSync } from "node:zlib";

const N = 512, GAP = 64, SS = 3;   // N = 512: the wedge panel shows one 1024-grid node per pixel
type Win = { c0: number; r0: number; side: number };
type Src = { kind: "relief" } | { kind: "grid"; file: string } | { kind: "zoom"; file: string; win: Win; n: number };
const panels: { name: string; win: Win; src: Src }[] = [
  { name: "wedge", win: { c0: -0.5, r0: -0.5, side: 512 }, src: { kind: "relief" } },
  { name: "shoe", win: { c0: 228, r0: 40, side: 64 }, src: { kind: "zoom", file: "zoom-shoe.jsonl", win: { c0: 228, r0: 40, side: 64 }, n: 384 } },
  { name: "rings", win: { c0: 274, r0: 41, side: 16 }, src: { kind: "zoom", file: "zoom-rings.jsonl", win: { c0: 272, r0: 38, side: 24 }, n: 384 } },
  { name: "ringcore", win: { c0: 283, r0: 47, side: 4 }, src: { kind: "zoom", file: "zoom-ringcore.jsonl", win: { c0: 283, r0: 47, side: 4 }, n: 384 } },
  { name: "ringcore2", win: { c0: 284.51, r0: 49.2, side: 0.5 }, src: { kind: "zoom", file: "zoom-ringcore2.jsonl", win: { c0: 284.51, r0: 49.2, side: 0.5 }, n: 384 } },
];
const root = new URL("../output/escape-strips/", import.meta.url);
const BODY = [[0x2a, 0x78, 0xd6], [0xeb, 0x68, 0x34], [0x1b, 0xaf, 0x7a]], BLACK = [20, 20, 20], WHITE = [255, 255, 255], YELLOW = [255, 200, 0];
const colour = (code: number, t: number | null) => {
  if (code > 2 || t === null) return BLACK;
  const f = Math.min(1, Math.max(0, Math.log(Math.max(1, t) / 10) / Math.log(300)));
  return BODY[code]!.map((v) => Math.round(v + (0x3a - v) * 0.85 * f));
};

// Load each source once: grid → Map "c,r" → colour; zoom → array n×n of colours.
const grid = new Map<string, number[]>(), zooms = new Map<string, (number[] | null)[]>();
async function lines(file: string, f: (r: any) => void) {
  for await (const line of createInterface({ input: createReadStream(new URL(file, root)), crlfDelay: Infinity })) {
    if (!line) continue;
    let r; try { r = JSON.parse(line); } catch { continue; }
    f(r);
  }
}
// The trusted wedge map: W·H code bytes (0–2 body, 3 undecided, 255 outside), then W·H uint16 q, t = exp(q/65535 · ln 1e5).
const relief = (() => {
  const buf = readFileSync(new URL("../output/escape-relief-site/data.bin", import.meta.url)), meta = JSON.parse(readFileSync(new URL("../output/escape-relief-site/meta.json", import.meta.url), "utf8"));
  const n = meta.W * meta.H;
  return (c: number, r: number) => {
    const x = c + 513 - meta.k0, y = r - (511 - meta.l1);
    if (x < 0 || x >= meta.W || y < 0 || y >= meta.H) return null;
    const i = y * meta.W + x, code = buf[i]!;
    return code === 255 ? null : colour(code, code < 3 ? Math.exp((buf.readUInt16LE(n + 2 * i) / 65535) * Math.log(1e5)) : null);
  };
})();
for (const p of panels) {
  const s = p.src;
  if (s.kind === "grid" && grid.size === 0) await lines(s.file, (r) => grid.set(`${r.k - 513},${511 - r.l}`, colour(r.code, r.tLast)));
  if (s.kind === "zoom" && !zooms.has(s.file)) {
    const a: (number[] | null)[] = new Array(s.n * s.n).fill(null);
    await lines(s.file, (r) => {
      const i = Math.round(((r.k - 513 - s.win.c0) * s.n) / s.win.side - 0.5), j = Math.round(((511 - r.l - s.win.r0) * s.n) / s.win.side - 0.5);
      if (i >= 0 && i < s.n && j >= 0 && j < s.n) a[j * s.n + i] = colour(r.code, r.tLast);
    });
    zooms.set(s.file, a);
  }
  console.log(`loaded ${p.name}`);
}

// Render panels.
const pix = panels.map((p) => {
  const out: number[][] = new Array(N * N);
  const sample = (wc: number, wr: number): number[] => {
    let c: number[] | null | undefined;
    if (p.src.kind === "relief") c = relief(Math.round(wc), Math.round(wr));
    else if (p.src.kind === "grid") c = grid.get(`${Math.round(wc)},${Math.round(wr)}`);
    else { const s = p.src, i = Math.floor(((wc - s.win.c0) * s.n) / s.win.side), j = Math.floor(((wr - s.win.r0) * s.n) / s.win.side); c = i >= 0 && i < s.n && j >= 0 && j < s.n ? zooms.get(s.file)![j * s.n + i] : null; }
    return c ?? WHITE;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const acc = [0, 0, 0];
    for (let a = 0; a < SS; a++) for (let b = 0; b < SS; b++) {
      const c = sample(p.win.c0 + ((x + (a + 0.5) / SS) * p.win.side) / N, p.win.r0 + ((y + (b + 0.5) / SS) * p.win.side) / N);
      acc[0] += c[0]!; acc[1] += c[1]!; acc[2] += c[2]!;
    }
    out[y * N + x] = acc.map((v) => Math.round(v / (SS * SS)));
  }
  return out;
});

// Composite: panels in a row, a box in panel i around window i+1, lines from the box's right corners to panel i+1.
const W = panels.length * N + (panels.length - 1) * GAP, H = N, img: number[][] = Array.from({ length: W * H }, () => WHITE);
const put = (x: number, y: number, c: number[]) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && x < W && y >= 0 && y < H) img[y * W + x] = c; };
const line = (x0: number, y0: number, x1: number, y1: number, c: number[], w = 2) => {
  const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) * 2;
  for (let s = 0; s <= n; s++) { const x = x0 + ((x1 - x0) * s) / n, y = y0 + ((y1 - y0) * s) / n; for (let a = 0; a < w; a++) for (let b = 0; b < w; b++) put(x + a - (w >> 1), y + b - (w >> 1), c); }
};
panels.forEach((p, k) => { const ox = k * (N + GAP); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) img[y * W + ox + x] = pix[k]![y * N + x]!; });
for (let k = 0; k + 1 < panels.length; k++) {
  const a = panels[k]!.win, b = panels[k + 1]!.win, ox = k * (N + GAP), s = N / a.side;
  const x0 = ox + (b.c0 - a.c0) * s, y0 = (b.r0 - a.r0) * s, x1 = x0 + b.side * s, y1 = y0 + b.side * s;
  line(x0, y0, x1, y0, YELLOW); line(x1, y0, x1, y1, YELLOW); line(x1, y1, x0, y1, YELLOW); line(x0, y1, x0, y0, YELLOW);
  const nx = (k + 1) * (N + GAP);
  line(x1, y0, nx, 0, YELLOW, 1); line(x1, y1, nx, N - 1, YELLOW, 1);
  // outline the next panel too, so the connector lands on a frame
  line(nx, 0, nx + N - 1, 0, YELLOW); line(nx + N - 1, 0, nx + N - 1, N - 1, YELLOW); line(nx + N - 1, N - 1, nx, N - 1, YELLOW); line(nx, N - 1, nx, 0, YELLOW);
}
mkdirSync(new URL("maps/", root), { recursive: true });
writeFileSync(new URL("maps/sequence.png", root), png(img, W, H));
pix.forEach((p, k) => writeFileSync(new URL(`maps/sequence-${k}.png`, root), png(p, N, N)));
console.log(`maps/sequence.png ${W}×${H}; magnification vs the whole wedge: ${panels.map((p) => (512 / p.win.side).toFixed(0) + "×").join(", ")}`);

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
