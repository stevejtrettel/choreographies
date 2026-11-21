// Status and maps of an escape-map run (docs/plans/escape-maps.md), from whatever
// is saved so far. Safe to run while the run goes on.
//
//   node --experimental-strip-types slop/escape-status.ts [out=escape-maps]
//
// Prints a short status (fits a phone screen) and writes, in output/<out>/maps/:
//   <masses>.png         the disk map, colored by escaping mass (double-double
//                         verdicts over double ones), grey where not trusted
//   <masses>-time.png    the same, lighter where the escape began later
//   index.html           all maps with legend and counts

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

import { ThreeBodyShape } from "../src/coords/shape.ts";
import { CODES, NF, nodeUV, levelNodes, normalized } from "./escape-sphere.ts";

const out = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "escape-maps";
const root = new URL(`../output/${out}/`, import.meta.url);
const readJsonl = (f: URL): any[] => existsSync(f) ? readFileSync(f, "utf8").split("\n").flatMap((l) => { try { return l ? [JSON.parse(l)] : []; } catch { return []; } }) : [];

const BODY = [[0x2a, 0x78, 0xd6], [0xeb, 0x68, 0x34], [0x1b, 0xaf, 0x7a]]; // viz/theme.ts
const GRAY_PENDING = [0xc9, 0xc7, 0xc1];  // grey in double, not yet run in double-double
const GRAY_DD = [0x14, 0x14, 0x14];       // double-double ran and still undecided: black, to stand out from "not yet run"
const GRAY_FAILED = GRAY_DD;              // failed / capped: also undecided after double-double (code kept in the data)
const OUTSIDE = [0xfc, 0xfc, 0xfb];
const PENDING_HI = [0xff, 0xff, 0xff];    // high-res map: not yet run in double-double, left blank
const OUTLINE = [0xb0, 0xae, 0xa8];
let lowInfo = "";
const windowInfo: string[] = [];
// Paint the cell of size `cell` centred on node (i, j), clipped to the disk.
const paint = (im: number[][], i: number, j: number, cell: number, rgb: number[]) => {
  const lo = -Math.floor(cell / 2), hi = lo + cell;
  for (let a = lo; a < hi; a++) for (let b = lo; b < hi; b++) {
    const x = i + a, y = j + b;
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) continue;
    const [u, v] = nodeUV(x, y);
    if (u * u + v * v >= 2) continue;
    im[(SIZE - 1 - y) * SIZE + x] = rgb;
  }
};
const SIZE = 512;                          // image pixels: one per finest node

const lines: string[] = [];
const say = (s: string) => { lines.push(s); console.log(s); };
const keys = existsSync(root) ? readdirSync(root).filter((k) => /^[\d.]+-[\d.]+-[\d.]+$/.test(k)) : [];
if (!keys.length) { console.log(`nothing in output/${out}/ yet`); process.exit(0); }

for (const f of ["stage1.log", "stage3.log"]) {
  const p = new URL(f, root);
  if (existsSync(p)) { const l = readFileSync(p, "utf8").trim().split("\n"); say(`${f}: ${l[l.length - 1]!.slice(0, 160)}`); }
}
mkdirSync(new URL("maps/", root), { recursive: true });
const cards: string[] = [];

for (const key of keys.sort((a, b) => Number(a.split("-")[2]) - Number(b.split("-")[2]))) {
  const ratios = key.split("-").map(Number);
  // Stage 1 records by level, and double-double records by node.
  const levels = readdirSync(new URL(`${key}/stage1/`, root)).map((f) => /^N(\d+)\.jsonl$/.exec(f)).filter((m) => m).map((m) => Number(m![1])).sort((a, b) => a - b);
  const dd = new Map<string, any>();
  if (existsSync(new URL(`${key}/stage3/`, root))) for (const f of readdirSync(new URL(`${key}/stage3/`, root))) for (const r of readJsonl(new URL(`${key}/stage3/${f}`, root))) dd.set(`${r.i},${r.j}`, r);
  // Masses 1 and 2 equal: the mirror j ↔ 511 − j swaps them; double-double only runs the half j < 256.
  if (ratios[0] === ratios[1]) for (const r of [...dd.values()]) {
    const key2 = `${r.i},${NF - 1 - r.j}`;
    if (r.j < NF / 2 && !dd.has(key2)) dd.set(key2, { ...r, j: NF - 1 - r.j, code: r.code === 0 ? 1 : r.code === 1 ? 0 : r.code, tLastB: r.tLastB, val: 0, mirrored: true });
  }

  const img = Array.from({ length: SIZE * SIZE }, () => OUTSIDE);  // high res: every node, one pixel; waiting = blank
  const lowimg = Array.from({ length: SIZE * SIZE }, () => OUTSIDE); // low res: finest level double-double has finished
  const timg = Array.from({ length: SIZE * SIZE }, () => OUTSIDE);
  const dimg = Array.from({ length: SIZE * SIZE }, () => OUTSIDE); // 512, double precision only
  const nimg = Array.from({ length: SIZE * SIZE }, () => OUTSIDE); // 512, current best verdicts
  const simg = Array.from({ length: SIZE * SIZE }, () => OUTSIDE); // 512, double-double status: grey = not run yet
  const lowdouble = Array.from({ length: SIZE * SIZE }, () => OUTSIDE); // low res, double verdicts only (for the gain figure)
  const nodes: { i: number; j: number; N: number; rgb: number[]; rgb1: number[]; pending: boolean }[] = [];
  const count = { n: 0, trusted1: 0, trustedDD: 0, ddDone: 0, greyLeft: 0, val: 0, valBad: 0, byBody: [0, 0, 0] };
  const tl: number[] = [];
  const levelInfo: string[] = [];
  for (const N of levels) {
    const recs = readJsonl(new URL(`${key}/stage1/N${N}.jsonl`, root));
    levelInfo.push(`N${N} ${recs.length}/${levelNodes(N).length}`);
    const cell = NF / N;
    for (const r of recs) {
      count.n++;
      const d = dd.get(`${r.i},${r.j}`);
      let code = r.code, tLast = r.tLast, rgb: number[];
      if (r.code < 3) count.trusted1++;
      if (d) {
        count.ddDone++;
        if (r.val && !d.mirrored) { count.val++; if (d.code < 3 && d.code !== r.code) count.valBad++; }
        if (r.code >= 3) { code = d.code; tLast = d.tLastB; if (d.code < 3) count.trustedDD++; }
      } else if (r.code >= 3) count.greyLeft++;
      if (code < 3) { rgb = BODY[code]!; count.byBody[code]!++; if (tLast != null) tl.push(tLast); }
      else rgb = d ? (code === 5 ? GRAY_FAILED : GRAY_DD) : GRAY_PENDING; // not yet run in double-double stays light
      // Lighter for a later escape: blend toward white, up to 70% at t = 300.
      const f = code < 3 && tLast != null ? Math.min(0.7, (0.7 * Math.log1p(tLast)) / Math.log1p(300)) : 0;
      const trgb = rgb.map((c) => Math.round(c + (255 - c) * f));
      const pending = code >= 3 && !d;
      nodes.push({ i: r.i, j: r.j, N, rgb, rgb1: r.code < 3 ? BODY[r.code]! : GRAY_DD, pending });
      paint(timg, r.i, r.j, cell, trgb);           // time map: as before (coarse cells, overwritten by finer)
      paint(img, r.i, r.j, 1, pending ? PENDING_HI : rgb);
      paint(dimg, r.i, r.j, 1, r.code < 3 ? BODY[r.code]! : GRAY_DD); // double only, every node: black = undecided
      paint(nimg, r.i, r.j, 1, code < 3 ? BODY[code]! : GRAY_DD);       // now, every node: black = undecided by any run so far
      paint(simg, r.i, r.j, 1, code < 3 ? BODY[code]! : pending ? GRAY_PENDING : GRAY_DD); // black = double-double can't tell, grey = not run yet
    }
  }
  // Low res: the finest level at which no node is still waiting for double-double; all nodes up to it, in cells of that size.
  // Masses 1 and 2 equal: double-double runs only j < 256, and the mirror j ↔ 511 − j maps a coarse node to a
  // 512-level node; so draw the lower half (j < 256) and reflect it, swapping masses 1 and 2 (exact on the grid).
  const mirror = ratios[0] === ratios[1];
  let L = 0;
  for (const N of levels) { if (nodes.some((n) => n.N === N && n.pending && !(mirror && n.j >= NF / 2))) break; L = N; }
  const gain = { n: 0, t1: 0, t2: 0 };
  if (L) {
    const c = NF / L;
    for (const [im, pick] of [[lowimg, "rgb"], [lowdouble, "rgb1"]] as const) {
      for (const n of nodes) if (n.N <= L && !(mirror && n.j >= NF / 2)) {
        paint(im, n.i, n.j, c, n[pick]);
        if (mirror && n.j === NF / 2 - c) paint(im, n.i, n.j + c / 2, c, n[pick]); // close the half cell below the mirror line
      }
      if (mirror) for (let y = NF / 2; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
        const src = im[(SIZE - 1 - (NF - 1 - y)) * SIZE + x]!;
        im[(SIZE - 1 - y) * SIZE + x] = src === BODY[0] ? BODY[1]! : src === BODY[1] ? BODY[0]! : src;
      }
    }
    for (const n of nodes) if (n.N <= L && !(mirror && n.j >= NF / 2)) { gain.n++; if (n.rgb1 !== GRAY_DD) gain.t1++; if (BODY.includes(n.rgb)) gain.t2++; }
  }
  // Special points: collisions (black), Euler (dark), Lagrange (white ring), projected to the disk.
  const sp = new ThreeBodyShape(normalized(ratios)).specialPoints();
  const mark = (s: readonly number[], rgb: number[], r: number, target: number[][][]) => {
    const k = Math.sqrt(2 / (1 + s[2]!)), u = s[0]! * k, v = s[1]! * k;
    const x = Math.round(((u / Math.SQRT2 + 1) / 2) * NF - 0.5), y = Math.round(((v / Math.SQRT2 + 1) / 2) * NF - 0.5);
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
      if (a * a + b * b > r * r || x + a < 0 || x + a >= SIZE || y + b < 0 || y + b >= SIZE) continue;
      for (const im of target) im[(SIZE - 1 - (y + b)) * SIZE + x + a] = rgb;
    }
  };
  // White with a black rim, so they read on colours, light grey and black alike.
  const RIM = [0x14, 0x14, 0x14], WHITE = [0xff, 0xff, 0xff];
  const all = [img, lowimg, lowdouble, timg, dimg, nimg, simg];
  for (const c of sp.collisions) { mark(c.s, RIM, 5, all); mark(c.s, WHITE, 4, all); }
  for (const e of sp.euler) { mark(e.s, RIM, 3, all); mark(e.s, WHITE, 2, all); }
  for (const l of sp.lagrange) if (l.s[2] > 0) { mark(l.s, RIM, 3, all); mark(l.s, WHITE, 2, all); }
  // Disk outline on the high-res map, so blank (waiting) pixels read as inside the disk.
  for (let t = 0; t < 4096; t++) {
    const x = Math.round(SIZE / 2 - 0.5 + (SIZE / 2 - 0.5) * Math.cos((2 * Math.PI * t) / 4096));
    const y = Math.round(SIZE / 2 - 0.5 + (SIZE / 2 - 0.5) * Math.sin((2 * Math.PI * t) / 4096));
    img[y * SIZE + x] = OUTLINE;
  }
  // Side by side: low res (left) | high res (right).
  const GAP = 16, W = 2 * SIZE + GAP;
  const pair = Array.from({ length: W * SIZE }, (_, p) => { const x = p % W, y = (p - x) / W; return x < SIZE ? lowimg[y * SIZE + x]! : x >= SIZE + GAP ? img[y * SIZE + x - SIZE - GAP]! : OUTSIDE; });
  writeFileSync(new URL(`maps/${key}.png`, root), png(pair, W, SIZE));
  writeFileSync(new URL(`maps/${key}-time.png`, root), png(timg, SIZE, SIZE));
  writeFileSync(new URL(`maps/${key}-double.png`, root), png(dimg, SIZE, SIZE));
  writeFileSync(new URL(`maps/${key}-dd-status.png`, root), png(simg, SIZE, SIZE));
  // Progress figure: double only (left) | now (right), both at 512, black = undecided.
  const prog = Array.from({ length: W * SIZE }, (_, p) => { const x = p % W, y = (p - x) / W; return x < SIZE ? dimg[y * SIZE + x]! : x >= SIZE + GAP ? nimg[y * SIZE + x - SIZE - GAP]! : OUTSIDE; });
  writeFileSync(new URL(`maps/${key}-progress.png`, root), png(prog, W, SIZE));
  // Focus window (focus.txt, "i0 i1 j0 j1"): every pixel at full resolution, enlarged; double only | now.
  const focusFile = new URL("focus.txt", root);
  if (existsSync(focusFile)) for (const [i0, i1, j0, j1] of readFileSync(focusFile, "utf8").split("\n").map((l) => l.trim().split(/\s+/).map(Number)).filter((w) => w.length === 4)) {
    const w = i1! - i0!, h = j1! - j0!, s = Math.max(1, Math.floor(512 / Math.max(w, h))), FW = 2 * w * s + GAP, FH = h * s;
    const fig = Array.from({ length: FW * FH }, () => OUTSIDE);
    let n = 0, t1 = 0, t2 = 0, left = 0;
    for (const nd of nodes) {
      if (nd.i < i0! || nd.i >= i1! || nd.j < j0! || nd.j >= j1!) continue;
      n++; if (nd.rgb1 !== GRAY_DD) t1++; if (BODY.includes(nd.rgb)) t2++; if (nd.pending) left++;
      const x0 = (nd.i - i0!) * s, y0 = (j1! - 1 - nd.j) * s;
      for (let a = 0; a < s; a++) for (let b = 0; b < s; b++) {
        fig[(y0 + b) * FW + x0 + a] = nd.rgb1;
        fig[(y0 + b) * FW + w * s + GAP + x0 + a] = nd.pending ? PENDING_HI : nd.rgb;
      }
    }
    writeFileSync(new URL(`maps/${key}-window-${i0}-${j0}.png`, root), png(fig, FW, FH));
    windowInfo.push(`  window ${i0}-${i1} × ${j0}-${j1}: trusted ${(100 * t1 / n).toFixed(0)}% in double → ${(100 * t2 / n).toFixed(0)}% now; ${left} of ${n} pixels waiting for double-double`);
  }
  // Gain figure: the low-res grid, double verdicts only (left) | after double-double (right); black = undecided.
  if (L) {
    const g = Array.from({ length: W * SIZE }, (_, p) => { const x = p % W, y = (p - x) / W; return x < SIZE ? lowdouble[y * SIZE + x]! : x >= SIZE + GAP ? lowimg[y * SIZE + x - SIZE - GAP]! : OUTSIDE; });
    writeFileSync(new URL(`maps/${key}-gain.png`, root), png(g, W, SIZE));
    writeFileSync(new URL(`maps/${key}-low.png`, root), png(lowimg, SIZE, SIZE)); // the complete low-res map alone
  }
  const pc = (a: number) => `${((100 * a) / gain.n).toFixed(0)}%`;
  lowInfo = L ? `low res = N${L} (double-double finished there): trusted ${pc(gain.t1)} in double → ${pc(gain.t2)} after double-double` : "low res: no level finished in double-double yet";

  tl.sort((a, b) => a - b);
  const trusted = count.byBody.reduce((a, b) => a + b, 0);
  const pct = (a: number) => count.n ? `${((100 * a) / count.n).toFixed(0)}%` : "–";
  say(`\n${key}: ${count.n} starts (${levelInfo.join(", ")})`);
  say(`  trusted ${pct(trusted)} [double ${pct(count.trusted1)} + dd ${pct(count.trustedDD)}]; escapes: m1 ${pct(count.byBody[0]!)}, m2 ${pct(count.byBody[1]!)}, m3 ${pct(count.byBody[2]!)}`);
  say(`  ${lowInfo}`);
  for (const s of windowInfo.splice(0)) say(s);
  say(`  dd: ${count.ddDone} done, ${count.greyLeft} grey waiting; validation ${count.val - count.valBad}/${count.val} agree${count.valBad ? "  ← CONTRADICTION" : ""}`);
  if (tl.length) say(`  escape began at t: median ${tl[tl.length >> 1]!.toFixed(1)}, 90% ${tl[Math.floor(0.9 * tl.length)]!.toFixed(1)}`);
  cards.push(`<figure><figcaption><b>masses ${ratios.join(" : ")}</b> — ${count.n} starts, trusted ${pct(trusted)} (double ${pct(count.trusted1)}, double-double ${pct(count.trustedDD)})</figcaption>
<img src="${key}.png" alt="escape map ${key}"><img src="${key}-time.png" alt="escape map ${key}, shaded by escape time"></figure>`);
}

const sw = (rgb: number[]) => `<span class="sw" style="background:rgb(${rgb.join(",")})"></span>`;
writeFileSync(new URL("maps/index.html", root), `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Escape maps</title>
<style>body{font:14px/1.4 system-ui,sans-serif;margin:16px;background:#fcfcfb;color:#0b0b0b} img{width:min(512px,46vw);image-rendering:pixelated;margin-right:8px;border-radius:50%}
figure{margin:0 0 24px} li{list-style:none;display:flex;gap:8px;align-items:center;margin:4px 0} ul{padding:0} .sw{width:14px;height:14px;border-radius:3px;display:inline-block;border:1px solid #0002}</style>
<h1>Escape maps (shape-sphere hemisphere, equal-area disk; left: solid, right: lighter = escape began later)</h1>
<ul><li>${sw(BODY[0]!)} mass 1 escapes</li><li>${sw(BODY[1]!)} mass 2 escapes</li><li>${sw(BODY[2]!)} mass 3 escapes</li>
<li>${sw(PENDING_HI)} (right, high-res map) undecided in double, double-double not yet run; left map: the finest grid double-double has finished</li><li>${sw(GRAY_DD)} double-double ran, still undecided (diverged, no escape, failed or capped)</li>
<li>white dots with black rim: binary collisions (large), Euler points and the Lagrange point (small)</li></ul>
<pre>${lines.join("\n")}</pre>
${cards.join("\n")}`);
console.log(`\nmaps: output/${out}/maps/`);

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
void CODES;
