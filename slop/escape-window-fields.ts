// Focus-window maps of the escape run coloured by other saved quantities, to look for structure
// that the escaper colouring hides (docs/plans/escape-maps.md).
//
//   node --experimental-strip-types slop/escape-window-fields.ts [out=escape-maps]
//
// For each mass ratio and each window in output/<out>/focus.txt, writes
// output/<out>/maps/<masses>-window-<i0>-<j0>-fields.png: 2 × 2 panels, every pixel at full resolution,
// final verdicts (double-double over double):
//   top left: escaping mass          top right: time the escape began (log)
//   bottom left: binary eccentricity bottom right: closest approach during the run (log)
// Quantities are rank-scaled within the panel (histogram-equalised) so the full ramp is used.
// Undecided pixels are black; pixels not yet run in double-double are white.

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const out = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "escape-maps";
const root = new URL(`../output/${out}/`, import.meta.url);
const readJsonl = (f: URL): any[] => existsSync(f) ? readFileSync(f, "utf8").split("\n").flatMap((l) => { try { return l ? [JSON.parse(l)] : []; } catch { return []; } }) : [];

const BODY = [[0x2a, 0x78, 0xd6], [0xeb, 0x68, 0x34], [0x1b, 0xaf, 0x7a]]; // viz/theme.ts
const UNDECIDED = [0x14, 0x14, 0x14], WAITING = [0xff, 0xff, 0xff], BG = [0xfc, 0xfc, 0xfb];
// Sequential, one hue (purple), light → dark.
// Starts at mid lavender, not near-white, so white unambiguously means "not yet run in double-double".
const RAMP = [[0xbc, 0xbd, 0xdc], [0x9e, 0x9a, 0xc8], [0x80, 0x7d, 0xba], [0x6a, 0x51, 0xa3], [0x54, 0x27, 0x8f], [0x3f, 0x00, 0x7d]];
const ramp = (q: number) => {
  const x = Math.min(1, Math.max(0, q)) * (RAMP.length - 1), k = Math.min(RAMP.length - 2, Math.floor(x)), f = x - k;
  return RAMP[k]!.map((c, n) => Math.round(c + (RAMP[k + 1]![n]! - c) * f));
};

// --full: the whole disk (512 × 512), two panels: escaping mass | escape time.
const full = process.argv.includes("--full");
const focus = full ? [[0, 512, 0, 512]] : existsSync(new URL("focus.txt", root)) ? readFileSync(new URL("focus.txt", root), "utf8").split("\n").map((l) => l.trim().split(/\s+/).map(Number)).filter((w) => w.length === 4) : [];
if (!focus.length) { console.log("no focus.txt windows"); process.exit(0); }
const paused = new Set(existsSync(new URL("paused.txt", root)) ? readFileSync(new URL("paused.txt", root), "utf8").split("\n").map((s) => s.trim()).filter(Boolean) : []);
const keys = readdirSync(root).filter((k) => /^[\d.]+-[\d.]+-[\d.]+$/.test(k) && !paused.has(k));

for (const key of keys) for (const [i0, i1, j0, j1] of focus) {
  const w = i1! - i0!, h = j1! - j0!;
  const dd = new Map<string, any>();
  const d3 = new URL(`${key}/stage3/`, root);
  if (existsSync(d3)) for (const f of readdirSync(d3)) for (const r of readJsonl(new URL(`${key}/stage3/${f}`, root))) if (r.i >= i0! && r.i < i1! && r.j >= j0! && r.j < j1!) dd.set(`${r.i},${r.j}`, r);
  // Masses 1 and 2 equal: double-double runs only j < 256; the mirror j ↔ 511 − j swaps masses 1 and 2 (exact on the grid).
  const ratios = key.split("-").map(Number);
  if (ratios[0] === ratios[1]) for (const r of [...dd.values()]) {
    const k2 = `${r.i},${511 - r.j}`;
    if (r.j < 256 && !dd.has(k2)) dd.set(k2, { ...r, j: 511 - r.j, code: r.code === 0 ? 1 : r.code === 1 ? 0 : r.code });
  }
  type P = { x: number; y: number; state: "ok" | "undecided" | "waiting"; body?: number; t?: number; e?: number; rmin?: number };
  const px: P[] = [];
  for (const f of readdirSync(new URL(`${key}/stage1/`, root))) for (const r of readJsonl(new URL(`${key}/stage1/${f}`, root))) {
    if (r.i < i0! || r.i >= i1! || r.j < j0! || r.j >= j1!) continue;
    const p: P = { x: r.i - i0!, y: j1! - 1 - r.j, state: "ok" };
    const d = dd.get(`${r.i},${r.j}`);
    if (r.code < 3) Object.assign(p, { body: r.code, t: r.tLast, e: r.e, rmin: r.rmin });
    else if (!d) p.state = "waiting";
    else if (d.code < 3) Object.assign(p, { body: d.code, t: d.tLastB, e: d.e, rmin: d.rmin });
    else p.state = "undecided";
    px.push(p);
  }
  // Rank scaling per quantity (log for times and distances).
  const rank = (get: (p: P) => number | undefined) => {
    const vals = px.filter((p) => p.state === "ok" && get(p) != null && Number.isFinite(get(p)!)).map((p) => get(p)!).sort((a, b) => a - b);
    return (v: number) => { let lo = 0, hi = vals.length; while (lo < hi) { const m = (lo + hi) >> 1; if (vals[m]! < v) lo = m + 1; else hi = m; } return vals.length > 1 ? lo / (vals.length - 1) : 0.5; };
  };
  const panels: ((p: P) => number[])[] = [
    (p) => BODY[p.body!]!,
    ((r) => (p: P) => ramp(r(Math.log(p.t! + 1))))(rank((p) => p.t != null ? Math.log(p.t + 1) : undefined)),
    ((r) => (p: P) => ramp(r(p.e!)))(rank((p) => p.e)),
    ((r) => (p: P) => ramp(r(Math.log(p.rmin!))))(rank((p) => p.rmin != null && p.rmin > 0 ? Math.log(p.rmin) : undefined)),
  ];
  if (full) panels.splice(2);
  const s = Math.max(1, Math.floor(384 / Math.max(w, h))), PW = w * s, PH = h * s, GAP = 12, W = 2 * PW + GAP, H = full ? PH : 2 * PH + GAP;
  const img = Array.from({ length: W * H }, () => BG);
  panels.forEach((col, k) => {
    const ox = (k % 2) * (PW + GAP), oy = Math.floor(k / 2) * (PH + GAP);
    for (const p of px) {
      const rgb = p.state === "waiting" ? WAITING : p.state === "undecided" ? UNDECIDED : col(p);
      for (let a = 0; a < s; a++) for (let b = 0; b < s; b++) img[(oy + p.y * s + b) * W + ox + p.x * s + a] = rgb;
    }
  });
  const file = full ? `maps/${key}-escape-time.png` : `maps/${key}-window-${i0}-${j0}-fields.png`;
  writeFileSync(new URL(file, root), png(img, W, H));
  console.log(`${key}: ${px.length} pixels, ${px.filter((p) => p.state === "ok").length} trusted → output/${out}/${file}`);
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
