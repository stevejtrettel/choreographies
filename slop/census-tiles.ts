// Map tiles of refined censuses, for the deep-zoom viewer (docs/plans/census-viewer.md).
//
//   node slop/census-tiles.ts survey:6 swirl:6 [--out=data/census]
//
// Later names are painted on top. name:z draws that dataset only down to zoom z (the
// committed bundle, data/census/, has the survey to zoom 6 to stay small; without a
// cap the survey goes to zoom 7). The pages that show the tiles, served by vite (which
// serves data/census/ at /census/): slop/census-viewer (npm run slop) and
// examples/syzygy-orbits (npm run dev). The raw starts (output/refine/) stay local;
// data/census/README.md says what the bundle holds and how it was made.
//
// Writes, in --out (default data/census/):
//   tiles/<z>/<x>_<y>.png   256 × 256, each pixel a code (red·2^16 + green·2^8 + blue):
//                           0 nothing; else bits 0–17 word index + 1, 18–20 level, 21–23 dataset
//   tiles.json              the tiles that exist, per zoom
//   words.json              per word index: [word, reason index, starts]
//   datasets.json           per dataset: name, window, finest spacing, levels, deepest zoom, starts
//
// Zoom z has pixels of side S / 256 / 2^z, S = √3/2 (the height of the triangle), with
// the world's top-left corner at (0, S). A dataset is drawn down to the first zoom
// whose pixel is no larger than its finest spacing; deeper zooms exist only where
// such a dataset's window is. Each start fills the square of its level, centered on
// it; a pixel takes the start whose square holds the pixel's center, the finest one,
// later datasets over earlier. So a coarse zoom samples the data, and never blends it.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { readJobFile, roundDir, rounds, dirOf, type Config } from "./refine-store.ts";
import { REASONS, inRegion } from "./census-core.ts";

const args = process.argv.slice(2);
const sources = args.filter((a) => !a.startsWith("--")).map((a) => { const [name, cap] = a.split(":"); return { name: name!, cap: cap === undefined ? Infinity : Number(cap) }; });
if (sources.length === 0 || sources.length > 8) throw new Error("usage: node slop/census-tiles.ts <name>[:zoom] [name[:zoom] …] [--out=dir] (at most 8 names)");
const out = args.find((a) => a.startsWith("--out="))?.slice(6) ?? "data/census";
const S = Math.sqrt(3) / 2, TILE = 256;
const OUT = new URL(`../${out.replace(/\/$/, "")}/`, import.meta.url);
const pixel = (z: number) => S / TILE / 2 ** z;

// --- Read every start: center, half side, code. Order: dataset, then level (coarse first).
const words: [string, number, number][] = [], wordIndex = new Map<string, number>();
const xs: number[] = [], ys: number[] = [], halves: number[] = [], codes: number[] = [];
let exclude = 0; // the disk around the binary collision (0.5, 0) that no census computes
const datasets: { name: string; window: [number, number, number, number]; finest: number; levels: number; zoom: number; starts: number }[] = [];
for (const [d, { name, cap }] of sources.entries()) {
  const c = JSON.parse(readFileSync(new URL("config.json", dirOf(name)), "utf8")) as Config;
  const hK = c.h0 / 2 ** c.levels;
  exclude = Math.max(exclude, c.exclude);
  const byLevel: number[][] = Array.from({ length: c.levels + 1 }, () => []); // flat: I, J, word
  for (const n of rounds(name)) {
    const dir = roundDir(name, n);
    // In job order, so the word indices (and so the tiles' bytes) are the same for the same data.
    const job = (f: string) => Number(/job-(\d+)/.exec(f)?.[1] ?? -1);
    for (const f of readdirSync(dir).sort((a, b) => job(a) - job(b) || a.localeCompare(b))) {
      if (!f.endsWith(".jsonl") && !f.endsWith(".jsonl.part")) continue;
      for (const l of readJobFile(dir, f).split("\n")) {
        if (l.trim() === "") continue;
        let o: { I: number; J: number; k: number; w: string; r: number };
        try { o = JSON.parse(l); } catch { continue; }
        const key = `${o.w} ${o.r}`;
        let wi = wordIndex.get(key);
        if (wi === undefined) { wi = words.length; wordIndex.set(key, wi); words.push([o.w, o.r, 0]); }
        words[wi]![2]++;
        byLevel[o.k]!.push(o.I, o.J, wi);
      }
    }
  }
  let count = 0;
  for (const [k, list] of byLevel.entries()) {
    const half = (hK * 2 ** (c.levels - k)) / 2;
    for (let i = 0; i < list.length; i += 3) {
      xs.push(c.window[0] + list[i]! * hK); ys.push(c.window[1] + list[i + 1]! * hK); halves.push(half);
      codes.push((list[i + 2]! + 1) | (k << 18) | (d << 21));
      count++;
    }
  }
  let zoom = 0;
  while (pixel(zoom) > hK * (1 + 1e-9) && zoom < cap) zoom++;
  datasets.push({ name, window: c.window, finest: hK, levels: c.levels, zoom, starts: count });
  console.log(`${name}: ${count} starts, finest ${hK.toPrecision(3)}, deepest zoom ${zoom}`);
}
if (words.length >= 2 ** 18) throw new Error(`${words.length} words: more than the 18 bits a code holds`);
const N = xs.length;
const X = Float64Array.from(xs), Y = Float64Array.from(ys), A = Float64Array.from(halves), C = Uint32Array.from(codes);
xs.length = ys.length = halves.length = codes.length = 0;
console.log(`${N} starts, ${words.length} words`);

// --- PNG, RGB, 8 bits.
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
function crc32(b: Uint8Array): number { let c = -1; for (const v of b) c = CRC[(c ^ v) & 255]! ^ (c >>> 8); return (c ^ -1) >>> 0; }
function chunk(type: string, data: Uint8Array): Buffer {
  const b = Buffer.alloc(12 + data.length);
  b.writeUInt32BE(data.length, 0); b.write(type, 4, "ascii"); Buffer.from(data).copy(b, 8);
  b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length);
  return b;
}
function png(code: Uint32Array): Buffer {
  const raw = Buffer.alloc(TILE * (1 + 3 * TILE));
  for (let r = 0; r < TILE; r++) {
    const o = r * (1 + 3 * TILE);
    raw[o] = 0;
    for (let c = 0; c < TILE; c++) { const v = code[r * TILE + c]!, p = o + 1 + 3 * c; raw[p] = v >>> 16; raw[p + 1] = (v >>> 8) & 255; raw[p + 2] = v & 255; }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(TILE, 0); ihdr.writeUInt32BE(TILE, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", new Uint8Array())]);
}

// --- The region every census samples (refine-census.ts: computed()). A square of a
// start near its edge reaches past it; clearing the pixels whose centers are outside
// draws the edge itself, at every zoom.
const inside = (x: number, y: number) => inRegion(x, y) && y > 0 && Math.hypot(x - 0.5, y) >= exclude;
function clip(t: Uint32Array, left: number, top: number, p: number): void {
  // The region is a convex piece of a disk less a small disk: a tile whose corners are
  // all inside, and which stays clear of the small disk, is inside.
  const right = left + TILE * p, bottom = top - TILE * p;
  const near = Math.hypot(Math.max(0, Math.abs(0.5 - Math.min(Math.max(0.5, left), right))), Math.max(0, bottom));
  if (inside(left, top) && inside(right, top) && inside(left, bottom) && inside(right, bottom) && near >= exclude) return;
  for (let r = 0; r < TILE; r++) for (let c = 0; c < TILE; c++)
    if (!inside(left + (c + 0.5) * p, top - (r + 0.5) * p)) t[r * TILE + c] = 0;
}

// --- Tiles, zoom by zoom, one column of tiles at a time.
rmSync(new URL("tiles/", OUT), { recursive: true, force: true });
const maxZoom = Math.max(...datasets.map((d) => d.zoom));
const manifest: Record<number, string[]> = {};
let bytes = 0;
for (let z = 0; z <= maxZoom; z++) {
  const p = pixel(z), side = TILE * p, n = 2 ** z;
  // Where this zoom exists: the windows of datasets drawn this deep.
  const deep = datasets.filter((d) => d.zoom >= z).map((d) => d.window);
  const tileHit = (tx: number, ty: number) => deep.some(([x0, y0, x1, y1]) => tx * side < x1 && (tx + 1) * side > x0 && S - (ty + 1) * side < y1 && S - ty * side > y0);
  // Bucket starts by tile column (a start can touch two).
  const cols = Math.min(n, Math.ceil(0.5 / side) + 1);
  const count = new Uint32Array(cols + 1);
  const colRange = (i: number): [number, number] => [Math.max(0, Math.floor((X[i]! - A[i]!) / side)), Math.min(cols - 1, Math.floor((X[i]! + A[i]!) / side))];
  for (let i = 0; i < N; i++) { const [a, b] = colRange(i); for (let c = a; c <= b; c++) count[c + 1]!++; }
  for (let c = 0; c < cols; c++) count[c + 1]! += count[c]!;
  const fill = count.slice(0, cols), bucket = new Uint32Array(count[cols]!);
  for (let i = 0; i < N; i++) { const [a, b] = colRange(i); for (let c = a; c <= b; c++) bucket[fill[c]!++] = i; }
  const list: string[] = (manifest[z] = []);
  mkdirSync(new URL(`tiles/${z}/`, OUT), { recursive: true });
  for (let tx = 0; tx < cols; tx++) {
    const x0 = tx * side, tiles = new Map<number, Uint32Array>();
    for (let b = count[tx]!; b < count[tx + 1]!; b++) {
      const i = bucket[b]!, x = X[i]!, y = Y[i]!, a = A[i]!;
      // Pixel centers (x0 + (c + ½) p, S − (row + ½) p) inside [x − a, x + a) × (y − a, y + a].
      const c0 = Math.max(0, Math.ceil((x - a - x0) / p - 0.5)), c1 = Math.min(TILE - 1, Math.ceil((x + a - x0) / p - 0.5) - 1);
      if (c1 < c0) continue;
      const r0 = Math.max(0, Math.ceil((S - y - a) / p - 0.5)), r1 = Math.min(n * TILE - 1, Math.ceil((S - y + a) / p - 0.5) - 1);
      for (let r = r0; r <= r1; r++) {
        const ty = Math.floor(r / TILE);
        let t = tiles.get(ty);
        if (t === undefined) {
          if (!tileHit(tx, ty)) { r = (ty + 1) * TILE - 1; continue; }
          t = new Uint32Array(TILE * TILE); tiles.set(ty, t);
        }
        t.fill(C[i]!, (r - ty * TILE) * TILE + c0, (r - ty * TILE) * TILE + c1 + 1);
      }
    }
    for (const [ty, t] of tiles) {
      clip(t, x0, S - ty * side, p);
      if (!t.some((v) => v !== 0)) continue;
      const b = png(t);
      writeFileSync(new URL(`tiles/${z}/${tx}_${ty}.png`, OUT), b);
      list.push(`${tx}_${ty}`); bytes += b.length;
    }
  }
  console.log(`zoom ${z}: ${list.length} tiles, ${(bytes / 2 ** 20).toFixed(0)} MB so far`);
}

writeFileSync(new URL("tiles.json", OUT), JSON.stringify(manifest));
writeFileSync(new URL("words.json", OUT), JSON.stringify({ reasons: REASONS, words }));
writeFileSync(new URL("datasets.json", OUT), JSON.stringify({ S, tile: TILE, maxZoom, datasets }));
console.log(`wrote ${OUT.pathname}`);
