// The page for a refined census (slop/refine-census.ts):
//   node slop/refine-census.ts map <name> [--window=x0,y0,x1,y1] [--pixels=6e6]
// writes output/refine/<name>/words.html, or words-<x0>_<y0>_<x1>_<y1>.html for a window.
//
// The raster is painted here, not in the browser: each start fills the square its
// level stands for (side h_k, centered on it), coarse levels first, finer ones on
// top. Its pixels are lattice squares of side 2^m finest units, m the smallest that
// keeps the raster under `pixels`. A window can be drawn at the finest level. The
// page gets the raster (which word, and which level, at each pixel) and the words
// that appear, so its size doesn't grow with the number of starts.
//   words:  color by the first L letters (L chosen on the page); each beginning its
//           own color, numbered by area (hues as in slop/syzygy-words-map.ts). A
//           start trusted to fewer than L letters is gray.
//   levels: color by the level of the start drawn there: where refinement went.
// Hover: the start's word, why its trust ended, its level; every patch of its
// beginning lights up. Drag with "select a window" for the command that draws a
// window at full resolution. Zoom with the buttons; the map scrolls.

import { readdirSync, readFileSync, writeFileSync } from "node:fs";

import { REASONS } from "./census-core.ts";
import { dirOf, readJobFile, roundDir, rounds, type Config, type Line } from "./refine-store.ts";

export function writeMap(name: string, args: string[] = []): void {
  const c = JSON.parse(readFileSync(new URL("config.json", dirOf(name)), "utf8")) as Config;
  const opt = (k: string) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  const win = (opt("window")?.split(",").map(Number) ?? c.window) as [number, number, number, number];
  const maxPixels = Number(opt("pixels") ?? 6e6);
  const hK = c.h0 / 2 ** c.levels;
  // The window in finest-lattice units, and the raster pixel size 2^m.
  const L0 = (win[0] - c.window[0]) / hK, B0 = (win[1] - c.window[1]) / hK;
  const Lw = (win[2] - win[0]) / hK, Bw = (win[3] - win[1]) / hK;
  let m = 0;
  while (Math.ceil(Lw / 2 ** m) * Math.ceil(Bw / 2 ** m) > maxPixels) m++;
  const px = 2 ** m, W = Math.ceil(Lw / px), H = Math.ceil(Bw / px);

  // One pass over the saved lines: per level, the starts that touch the window.
  const dict = new Map<string, number>(), words: [number, string][] = [];
  const perLevel: { I: number[]; J: number[]; id: number[] }[] = Array.from({ length: c.levels + 1 }, () => ({ I: [], J: [], id: [] }));
  let total = 0;
  for (const n of rounds(name)) {
    const dir = roundDir(name, n);
    for (const f of readdirSync(dir)) {
      if (!f.endsWith(".jsonl") && !f.endsWith(".jsonl.part")) continue;
      for (const l of readJobFile(dir, f).split("\n")) {
        if (l.trim() === "") continue;
        let o: Line;
        try { o = JSON.parse(l) as Line; } catch { continue; }
        total++;
        const half = 2 ** (c.levels - o.k) / 2;
        if (o.I + half < L0 || o.I - half > L0 + Lw || o.J + half < B0 || o.J - half > B0 + Bw) continue;
        const key = `${o.r}|${o.w}`;
        let id = dict.get(key);
        if (id === undefined) { id = words.length; dict.set(key, id); words.push([o.r, o.w]); }
        const p = perLevel[o.k]!;
        p.I.push(o.I); p.J.push(o.J); p.id.push(id);
      }
    }
  }
  // Paint, coarse to fine. Row 0 of the raster is the top (largest y).
  const owner = new Int32Array(W * H).fill(-1), level = new Uint8Array(W * H);
  perLevel.forEach((p, k) => {
    const s = 2 ** (c.levels - k);
    for (let i = 0; i < p.I.length; i++) {
      const x0 = Math.max(0, Math.floor((p.I[i]! - s / 2 - L0) / px)), x1 = Math.min(W, Math.ceil((p.I[i]! + s / 2 - L0) / px));
      const y0 = Math.max(0, Math.floor((p.J[i]! - s / 2 - B0) / px)), y1 = Math.min(H, Math.ceil((p.J[i]! + s / 2 - B0) / px));
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const q = (H - 1 - y) * W + x; owner[q] = p.id[i]!; level[q] = k; }
    }
  });
  // Only the words that show, renumbered.
  const used = new Map<number, number>(), shown: [number, string][] = [];
  for (let q = 0; q < owner.length; q++) {
    const id = owner[q]!;
    if (id < 0) continue;
    let u = used.get(id);
    if (u === undefined) { u = shown.length; used.set(id, u); shown.push(words[id]!); }
    owner[q] = u;
  }
  const D = { W, H, x0: win[0], y0: win[1], step: px * hK, letters: c.letters, levels: c.levels, reasons: REASONS, name };
  const perLevelCount = perLevel.map((p) => p.I.length);
  const isWindow = opt("window") !== undefined;
  const file = isWindow ? `words-${win.join("_")}.html` : "words.html";
  const html = `<!doctype html><meta charset="utf-8"><title>Refined census: ${name}${isWindow ? " (window)" : ""}</title>
<style>
  body { font: 14px/1.45 system-ui, sans-serif; margin: 20px; color: #0b0b0b; background: #fcfcfb; }
  h1 { font-size: 18px; margin: 0 0 4px; } p { color: #52514e; margin: 0 0 10px; max-width: 75em; }
  #bar { display: flex; gap: 14px; align-items: center; flex-wrap: wrap; font-size: 13px; margin: 8px 0; position: sticky; top: 0; background: #fcfcfb; z-index: 2; padding: 6px 0; }
  #bar button, #bar select { font: inherit; padding: 3px 8px; border-radius: 6px; border: 1px solid #c3c2b7; background: #f3f2ee; cursor: pointer; }
  #bar button.on { background: #0b0b0b; color: #fcfcfb; }
  #box { overflow: auto; max-height: 80vh; border: 1px solid #e1e0d9; position: relative; }
  #wrap { position: relative; display: inline-block; }
  canvas { display: block; image-rendering: pixelated; cursor: crosshair; }
  #sel { position: absolute; border: 1.5px solid #0b0b0b; background: rgba(255,255,255,0.25); pointer-events: none; display: none; }
  #readout { font: 12px/1.5 ui-monospace, monospace; min-height: 3em; margin-top: 6px; white-space: pre-wrap; word-break: break-all; }
  #cmd { font: 12px ui-monospace, monospace; background: #f3f2ee; padding: 6px 8px; border-radius: 6px; white-space: pre-wrap; display: none; margin: 6px 0; }
</style>
<h1>Refined syzygy census: <code>${name}</code>${isWindow ? " — window" : ""}</h1>
<p>${isWindow ? `Window x ${win[0]}–${win[2]}, y ${win[1]}–${win[3]}. ` : ""}Level 0 spacing ${c.h0}, levels 0–${c.levels} (finest ${hK.toPrecision(3)}); ${c.letters} letters; trust rule ${c.trust ?? "position"}. ${total.toLocaleString("en-US")} starts computed; in this view, per level: ${perLevelCount.map((n, k) => `${k}: ${n.toLocaleString("en-US")}`).join(", ")}. One pixel = ${(px * hK).toPrecision(3)} (${m === 0 ? "the finest level" : `finest level × ${px}`}). Each start fills the square of its level; finer levels on top. Gray: trusted to fewer letters than chosen.</p>
<div id="bar">
  <span><button id="mWords" class="on">words</button> <button id="mLevels">levels</button></span>
  <label>first <select id="L"></select> letters</label>
  <span>zoom <button data-z="0" class="on">fit</button> <button data-z="1">1×</button> <button data-z="2">2×</button> <button data-z="4">4×</button> <button data-z="8">8×</button></span>
  <button id="pick">select a window</button>
</div>
<div id="cmd"></div>
<div id="box"><div id="wrap"><canvas id="map"></canvas><div id="sel"></div></div></div>
<div id="readout"></div>
<script>
const D = ${JSON.stringify(D)}, WORDS = ${JSON.stringify(shown)};
const b64 = (s) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));
const OWNER = new Int32Array(b64("${Buffer.from(owner.buffer).toString("base64")}").buffer), LEVEL = b64("${Buffer.from(level.buffer).toString("base64")}");
const SURF = [252, 252, 251], UNTRUSTED = [233, 231, 225];
function oklch(l, c, hDeg) {
  const h = hDeg * Math.PI / 180, a = c * Math.cos(h), b = c * Math.sin(h);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3, m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3, s_ = (l - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  const lin = [4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_, -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_, -0.0041960863 * l_ - 0.7034186147 * m_ + 1.7076147010 * s_];
  return lin.map((x) => { x = Math.min(1, Math.max(0, x)); return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)); });
}
const wordColor = (k) => oklch([0.62, 0.74, 0.5][k % 3], 0.15, (250 + k * 137.508) % 360);
const levelColor = (k) => oklch(0.92 - 0.62 * k / Math.max(1, D.levels), 0.12, 255);
const fade = (c) => c.map((v, i) => Math.round(v + 0.8 * (SURF[i] - v)));
const COMPLETE = 0;
const trusted = (wi) => (WORDS[wi][0] === COMPLETE ? D.letters : WORDS[wi][1].length);

const canvas = document.getElementById("map"), ctx = canvas.getContext("2d");
canvas.width = D.W; canvas.height = D.H;
let mode = "words", L = Math.min(D.letters, 12), prefixOf = null, colors = [], names = [], area = [], highlight = -1;
/** Beginnings of length L: per word, its beginning's id (−2: trusted to fewer letters), numbered by area. */
function build() {
  const index = new Map(), pid = new Int32Array(WORDS.length);
  WORDS.forEach(([, w], i) => {
    if (trusted(i) < L) { pid[i] = -2; return; }
    const key = w.slice(0, L);
    if (!index.has(key)) index.set(key, index.size);
    pid[i] = index.get(key);
  });
  const px = new Float64Array(index.size);
  for (const o of OWNER) if (o >= 0 && pid[o] >= 0) px[pid[o]]++;
  const order = [...index.keys()].map((key, i) => [key, i, px[i]]).sort((a, b) => b[2] - a[2]);
  const rank = new Int32Array(index.size);
  order.forEach(([, i], r) => { rank[i] = r; });
  prefixOf = pid.map((v) => (v >= 0 ? rank[v] : v));
  names = order.map(([key]) => key); area = order.map(([, , a]) => a);
  colors = names.map((_, r) => wordColor(r));
}
function draw() {
  const img = ctx.createImageData(D.W, D.H), d = img.data;
  for (let i = 0; i < OWNER.length; i++) {
    const o = OWNER[i];
    let col = SURF;
    if (o >= 0) {
      if (mode === "levels") col = levelColor(LEVEL[i]);
      else {
        const k = prefixOf[o];
        col = k >= 0 ? colors[k] : UNTRUSTED;
        if (highlight >= 0 && k !== highlight) col = fade(col);
      }
    }
    d[4 * i] = col[0]; d[4 * i + 1] = col[1]; d[4 * i + 2] = col[2]; d[4 * i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}
const sel = document.getElementById("L");
for (let l = 1; l <= D.letters; l++) sel.append(new Option(String(l), String(l), l === L, l === L));
sel.addEventListener("change", () => { L = Number(sel.value); highlight = -1; build(); draw(); });
for (const [id, md] of [["mWords", "words"], ["mLevels", "levels"]]) document.getElementById(id).addEventListener("click", () => {
  mode = md; highlight = -1;
  document.getElementById("mWords").classList.toggle("on", md === "words"); document.getElementById("mLevels").classList.toggle("on", md === "levels");
  draw();
});
let zoom = 0;
function applyZoom() { canvas.style.width = zoom === 0 ? Math.min(D.W, document.getElementById("box").clientWidth) + "px" : (D.W * zoom / devicePixelRatio) + "px"; }
for (const b of document.querySelectorAll("[data-z]")) b.addEventListener("click", () => {
  zoom = Number(b.dataset.z); applyZoom();
  for (const o of document.querySelectorAll("[data-z]")) o.classList.toggle("on", o === b);
});
/** Plane coordinates under a pointer event. */
function toXY(e) {
  const r = canvas.getBoundingClientRect();
  return [D.x0 + (e.clientX - r.left) / r.width * D.W * D.step, D.y0 + (1 - (e.clientY - r.top) / r.height) * D.H * D.step];
}
const out = document.getElementById("readout");
let picking = false, dragFrom = null;
canvas.addEventListener("mousemove", (e) => {
  const r = canvas.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * D.W), y = Math.floor((e.clientY - r.top) / r.height * D.H);
  if (dragFrom !== null) { showSel(dragFrom, toXY(e)); return; }
  const o = x >= 0 && x < D.W && y >= 0 && y < D.H ? OWNER[y * D.W + x] : -1;
  if (o < 0) { out.textContent = ""; if (highlight !== -1) { highlight = -1; draw(); } return; }
  const k = prefixOf[o];
  if (mode === "words" && k !== highlight) { highlight = k; draw(); }
  const [px, py] = toXY(e), [reason, w] = WORDS[o];
  const share = k >= 0 ? "  (first " + L + " letters: " + (100 * area[k] / area.reduce((a, b) => a + b, 0)).toPrecision(2) + "% of the colored area)" : "";
  out.textContent = "(x, y) ≈ (" + px.toFixed(6) + ", " + py.toFixed(6) + ")  level " + LEVEL[y * D.W + x] + "  " + D.reasons[reason] + ", " + trusted(o) + " letters trusted" + share + "\\n" + (w || "(none)");
});
canvas.addEventListener("mouseleave", () => { out.textContent = ""; if (highlight !== -1) { highlight = -1; draw(); } });
// Window tool: drag a rectangle; the page prints the command that draws it at full resolution.
document.getElementById("pick").addEventListener("click", (e) => { picking = !picking; e.target.classList.toggle("on", picking); });
canvas.addEventListener("mousedown", (e) => { if (!picking) return; e.preventDefault(); dragFrom = toXY(e); });
window.addEventListener("mouseup", (e) => {
  if (dragFrom === null) return;
  const a = dragFrom, b = toXY(e); dragFrom = null;
  const w = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])].map((v) => Number(v.toFixed(5)));
  if (!(w[2] > w[0] && w[3] > w[1])) return;
  const cmd = document.getElementById("cmd");
  cmd.style.display = "block";
  cmd.textContent = "node slop/refine-census.ts map " + D.name + " --window=" + w.join(",") + "\\nopen output/refine/" + D.name + "/words-" + w.join("_") + ".html";
});
function showSel(a, b) {
  const r = canvas.getBoundingClientRect(), wr = document.getElementById("wrap").getBoundingClientRect(), s = document.getElementById("sel");
  const X = (x) => (x - D.x0) / (D.W * D.step) * r.width + (r.left - wr.left), Y = (y) => (1 - (y - D.y0) / (D.H * D.step)) * r.height + (r.top - wr.top);
  Object.assign(s.style, { display: "block", left: Math.min(X(a[0]), X(b[0])) + "px", top: Math.min(Y(a[1]), Y(b[1])) + "px", width: Math.abs(X(b[0]) - X(a[0])) + "px", height: Math.abs(Y(b[1]) - Y(a[1])) + "px" });
}
applyZoom(); build(); draw();
</script>`;
  writeFileSync(new URL(file, dirOf(name)), html);
  console.log(`${total} starts; ${perLevelCount.reduce((a, b) => a + b, 0)} in the view (per level ${perLevelCount.join(", ")}); raster ${W} × ${H}, pixel ${(px * hK).toPrecision(3)}; ${shown.length} words shown; wrote output/refine/${name}/${file} (${(html.length / 2 ** 20).toFixed(1)} MB)`);
}
