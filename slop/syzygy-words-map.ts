// Maps of the free-fall triangle colored by initial syzygy word, from a saved
// census (slop/syzygy-census.ts --first=N). Only the "complete" starts (all N
// letters trusted) are colored; the rest are faint gray, outside is white.
//
//   node slop/syzygy-words-map.ts [census-name]     (default syzygy-census-first20-excl0.2)
//
// Writes output/<census-name>-words.html: one map per prefix length L = 4, 6, 8,
// …, N. In each, every beginning of L letters (a "word" of that map) gets its own
// color, wherever it occurs, and a thin gap of the background separates
// neighboring starts with different words (when a start is more than one pixel). Hover a start: every patch of its
// word lights up and the rest fades; the readout gives the word, its number of
// starts and of separate patches (4-connected).
// Colors: with hundreds or thousands of words no palette keeps them all visibly
// apart, so the colors only help the eye; hover is what identifies a word. Words
// are numbered by size, and word k gets hue 250° + k × 137.5° (the golden angle,
// so consecutive words are far apart) at OKLCH lightness 0.62, 0.74 or 0.50 (k mod 3).
// The page is drawn in the browser from the census's words (one canvas per map).
// Window tool: "select a window", drag a rectangle on any map, and the page
// gives the command to compute that window at a finer spacing
// (slop/syzygy-census.ts --window=…) and the command to map it.

import { readFileSync, writeFileSync } from "node:fs";

const NAME = process.argv[2] ?? "syzygy-census-first20-excl0.2";
const OUT = new URL("../output/", import.meta.url);

interface Result { word: string; reason: string }
interface CensusData {
  spacing: number; cols: number; rows: number; x0?: number; y0?: number;
  settings: { FIRST?: number | null; EXCLUDE?: number; REGULARIZE?: boolean }; results: (Result | null)[];
}
const data = JSON.parse(readFileSync(new URL(`${NAME}.json`, OUT), "utf8")) as CensusData;
const { cols, rows, spacing, results } = data;
const N = data.settings.FIRST ?? 20;
const complete = (r: Result | null): r is Result => r !== null && r.reason === "complete";
const nComplete = results.filter(complete).length;
const LENGTHS = [4, 6, 8, 10, 12, 14, 16, 18, 20].filter((l) => l <= N);
if (!LENGTHS.includes(N)) LENGTHS.push(N);

// Pixels per start: blocks of up to 4 × 4 for small grids, 1 × 1 once the grid is about 520 wide.
const BLOCK = Math.max(1, Math.min(4, Math.floor(520 / cols)));
const SURFACE = "#fcfcfb", TEXT = "#0b0b0b", TEXT2 = "#52514e";
const words = results.map((r) => (complete(r) ? r.word : r === null ? 0 : 1)); // 0 outside, 1 not trusted to N

const html = `<!doctype html><meta charset="utf-8"><title>Initial syzygy words</title>
<style>
  body { font: 14px/1.45 system-ui, sans-serif; margin: 24px; color: ${TEXT}; background: ${SURFACE}; max-width: 1100px; }
  h1 { font-size: 18px; margin: 0 0 6px; } h2 { font-size: 15px; margin: 0 0 2px; }
  p { color: ${TEXT2}; margin: 0 0 12px; max-width: 62em; }
  code { font: 13px ui-monospace, monospace; }
  .maps { display: grid; grid-template-columns: repeat(auto-fill, minmax(${cols * BLOCK}px, 1fr)); gap: 28px 32px; margin-top: 20px; }
  figure { margin: 0; } canvas { display: block; cursor: crosshair; border: 1px solid #e1e0d9; image-rendering: pixelated; }
  .stats { font-size: 13px; color: ${TEXT2}; margin: 0 0 6px; font-variant-numeric: tabular-nums; }
  .readout { font: 12px/1.4 ui-monospace, monospace; min-height: 2.8em; margin-top: 6px; word-break: break-all; }
  .wrap { position: relative; display: inline-block; }
  .sel { position: absolute; border: 1.5px solid ${TEXT}; background: rgba(255, 255, 255, 0.25); pointer-events: none; display: none; }
  body.selecting canvas { cursor: cell; }
  #tool { position: sticky; top: 0; z-index: 2; background: ${SURFACE}; padding: 10px 0; border-bottom: 1px solid #e1e0d9; font-size: 13px; }
  #tool button { font: inherit; padding: 4px 10px; border-radius: 6px; border: 1px solid #c3c2b7; background: #f3f2ee; cursor: pointer; }
  body.selecting #pick { background: ${TEXT}; color: ${SURFACE}; }
  #tool input { width: 6em; font: inherit; }
  #win { margin-top: 8px; } #win pre { font: 12px/1.5 ui-monospace, monospace; background: #f3f2ee; padding: 6px 8px; border-radius: 6px; margin: 4px 0; white-space: pre-wrap; word-break: break-all; }
</style>
<h1>Initial syzygy words over the free-fall triangle</h1>
<p>Equal masses at rest at (−½, 0), (½, 0), (x, y), scaled to energy −1; each start is ${BLOCK === 1 ? "one pixel" : `a ${BLOCK} × ${BLOCK} block`} (spacing ${spacing}, ${(cols * rows).toLocaleString("en-US")} grid points). Colored: the ${nComplete.toLocaleString("en-US")} starts whose first ${N} syzygies are all trusted (census <code>${NAME}</code>). Faint gray: in the triangle but not trusted to ${N} syzygies${data.settings.EXCLUDE ? `; white near (½, 0): left out (within ${data.settings.EXCLUDE})` : ""}. The word lists the middle body at each syzygy.</p>
<p>One map per length L: each beginning of L letters has its own color, wherever it occurs, and a thin white gap separates neighboring starts whose beginnings differ. With many beginnings, colors repeat closely enough to confuse: <b>hover</b> a start to light up every patch of its beginning (the rest fades) and read it below the map.</p>
<div id="tool">
  <button id="pick">Select a window</button>
  <span id="hint" style="color:${TEXT2}">then drag a rectangle on any map</span>
  <div id="win" hidden>
    <div id="winText"></div>
    <label>about <input id="nStarts" type="number" value="40000" step="5000" min="1000"> starts,</label>
    <label><input id="nLetters" type="number" value="25" min="4" max="60"> letters</label>
    <span id="estimate" style="color:${TEXT2}"></span>
    <pre id="cmd"></pre><button id="copy">Copy commands</button>
  </div>
</div>
<div class="maps" id="maps"></div>
<script>
const D = ${JSON.stringify({ cols, rows, spacing, x0: data.x0 ?? 0, y0: data.y0 ?? 0, lengths: LENGTHS, total: nComplete, regularize: data.settings.REGULARIZE ?? false })}, W = ${JSON.stringify(words)};
const S = ${BLOCK}, SURF = [252, 252, 251], UNTRUSTED = [233, 231, 225];

// OKLCH → sRGB (0–255), clipped to the gamut.
function oklch(l, c, hDeg) {
  const h = hDeg * Math.PI / 180, a = c * Math.cos(h), b = c * Math.sin(h);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3, m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3, s_ = (l - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  const lin = [4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_, -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_, -0.0041960863 * l_ - 0.7034186147 * m_ + 1.7076147010 * s_];
  return lin.map((x) => { x = Math.min(1, Math.max(0, x)); return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)); });
}
const wordColor = (k) => oklch([0.62, 0.74, 0.5][k % 3], 0.15, (250 + k * 137.508) % 360);
const fade = (c) => c.map((v, i) => Math.round(v + 0.8 * (SURF[i] - v)));

/** One map: the beginnings of length L, numbered by size; id per start (−1 outside, −2 untrusted). */
function build(L) {
  const n = D.cols * D.rows, id = new Int32Array(n), index = new Map(), names = [], sizes = [];
  const count = new Map();
  for (const w of W) if (typeof w === "string") { const p = w.slice(0, L); count.set(p, (count.get(p) || 0) + 1); }
  for (const [p, k] of [...count].sort((a, b) => b[1] - a[1])) { index.set(p, names.length); names.push(p); sizes.push(k); }
  W.forEach((w, i) => { id[i] = typeof w === "string" ? index.get(w.slice(0, L)) : w === 0 ? -1 : -2; });
  // Patches: 4-connected pieces of each beginning (union-find).
  const parent = new Int32Array(n).map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  for (let r = 0; r < D.rows; r++) for (let c = 0; c < D.cols; c++) {
    const i = r * D.cols + c;
    if (id[i] < 0) continue;
    if (c + 1 < D.cols && id[i + 1] === id[i]) parent[find(i + 1)] = find(i);
    if (r + 1 < D.rows && id[i + D.cols] === id[i]) parent[find(i + D.cols)] = find(i);
  }
  const patches = new Array(names.length).fill(0);
  for (let i = 0; i < n; i++) if (id[i] >= 0 && find(i) === i) patches[id[i]]++;
  return { L, id, names, sizes, patches, colors: names.map((_, k) => wordColor(k)) };
}

function draw(ctx, m, highlight) {
  const w = D.cols * S, h = D.rows * S, img = ctx.createImageData(w, h), px = img.data;
  for (let r = 0; r < D.rows; r++) for (let c = 0; c < D.cols; c++) {
    const i = r * D.cols + c, k = m.id[i];
    let col = k === -1 ? SURF : k === -2 ? UNTRUSTED : m.colors[k];
    if (highlight >= 0 && k >= 0 && k !== highlight) col = fade(col);
    // Gaps: right column if the right neighbor has another beginning, top row likewise for the start above.
    const gapRight = k >= 0 && c + 1 < D.cols && m.id[i + 1] >= 0 && m.id[i + 1] !== k;
    const gapTop = k >= 0 && r + 1 < D.rows && m.id[i + D.cols] >= 0 && m.id[i + D.cols] !== k;
    for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
      const gap = S > 1 && ((gapRight && sx === S - 1) || (gapTop && sy === 0)); // no gaps at one pixel per start
      const o = 4 * ((D.rows - 1 - r) * S + sy) * w + 4 * (c * S + sx), v = gap ? SURF : col;
      px[o] = v[0]; px[o + 1] = v[1]; px[o + 2] = v[2]; px[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

// --- window tool ---
let selecting = false, dragging = false, chosen = null; // chosen: [x0, y0, x1, y1]
const sels = [];
document.getElementById("pick").addEventListener("click", () => { selecting = !selecting; document.body.classList.toggle("selecting", selecting); });
/** Plane coordinates of a pointer position over a map. */
function toXY(canvas, e) {
  const b = canvas.getBoundingClientRect(), px = (e.clientX - b.left) / S, py = (e.clientY - b.top) / S;
  return [D.x0 + (px - 0.5) * D.spacing, D.y0 + (D.rows - 0.5 - py) * D.spacing];
}
function selectable(canvas, sel) {
  sels.push({ canvas, sel });
  let a = null;
  canvas.addEventListener("mousedown", (e) => {
    if (!selecting) return;
    e.preventDefault(); dragging = true; a = toXY(canvas, e);
  });
  window.addEventListener("mousemove", (e) => { if (dragging && a !== null) showWindow(box(a, toXY(canvas, e))); });
  window.addEventListener("mouseup", (e) => {
    if (a === null) return;
    const w = box(a, toXY(canvas, e)); a = null; dragging = false;
    if (w[2] - w[0] > 0 && w[3] - w[1] > 0) { chosen = w; showWindow(w); describe(); }
  });
}
const box = (p, q) => [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])].map((v) => Number(v.toFixed(4)));
/** Draw window w on every map. */
function showWindow(w) {
  for (const { sel } of sels) {
    const left = ((w[0] - D.x0) / D.spacing + 0.5) * S, right = ((w[2] - D.x0) / D.spacing + 0.5) * S;
    const top = (D.rows - 0.5 - (w[3] - D.y0) / D.spacing) * S, bottom = (D.rows - 0.5 - (w[1] - D.y0) / D.spacing) * S;
    Object.assign(sel.style, { display: "block", left: left + "px", top: top + "px", width: (right - left) + "px", height: (bottom - top) + "px" });
  }
}
/** The commands for the chosen window. Cost: about 0.09 worker-seconds per start at 40 letters (regularized), roughly ∝ letters. */
function describe() {
  if (chosen === null) return;
  const [x0, y0, x1, y1] = chosen, n = Number(document.getElementById("nStarts").value), L = Number(document.getElementById("nLetters").value);
  const sp = Number(Math.sqrt((x1 - x0) * (y1 - y0) / n).toPrecision(2));
  const starts = (Math.floor((x1 - x0) / sp) + 1) * (Math.floor((y1 - y0) / sp) + 1);
  const seconds = starts * 0.09 * (L / 40) / 8;
  document.getElementById("win").hidden = false;
  document.getElementById("winText").textContent = "Window x " + x0 + " to " + x1 + ", y " + y0 + " to " + y1 + " (" + (x1 - x0).toPrecision(2) + " × " + (y1 - y0).toPrecision(2) + "): spacing " + sp + ", " + (D.spacing / sp).toFixed(0) + "× this map's resolution.";
  document.getElementById("estimate").textContent = " → " + starts.toLocaleString("en-US") + " grid points (fewer if the window leaves the triangle), about " + Math.max(1, Math.round(seconds / 60)) + " min on 8 cores";
  const name = "syzygy-census-first" + L + "-reg-win" + [x0, y0, x1, y1].join("_") + "-h" + sp;
  document.getElementById("cmd").textContent = "node slop/syzygy-census.ts " + sp + " --first=" + L + " --regularize --validate --tmax=200 --window=" + chosen.join(",") + "\\nnode slop/syzygy-words-map.ts " + name + "\\nopen output/" + name + "-words.html";
}
for (const id of ["nStarts", "nLetters"]) document.getElementById(id).addEventListener("input", describe);
document.getElementById("copy").addEventListener("click", () => navigator.clipboard.writeText(document.getElementById("cmd").textContent));

const pct = (k) => { const p = 100 * k / D.total; return (p >= 1 ? p.toFixed(1) : p.toPrecision(1)) + "%"; };
for (const L of D.lengths) {
  const m = build(L), fig = document.createElement("figure");
  let half = 0, acc = 0; while (acc < D.total / 2) acc += m.sizes[half++];
  const multi = m.patches.filter((p) => p > 1).length, single = m.sizes.filter((s) => s === 1).length;
  fig.innerHTML = "<h2>First " + L + " letters</h2><div class='stats'>" + m.names.length.toLocaleString("en-US") + " beginnings · the largest " + half + " cover half · " + multi + " in more than one patch · " + single + " at a single start</div>";
  const canvas = document.createElement("canvas"), out = document.createElement("div");
  canvas.width = D.cols * S; canvas.height = D.rows * S; out.className = "readout";
  const wrap = document.createElement("div"), sel = document.createElement("div");
  wrap.className = "wrap"; sel.className = "sel";
  wrap.append(canvas, sel);
  fig.append(wrap, out);
  document.getElementById("maps").append(fig);
  const ctx = canvas.getContext("2d");
  draw(ctx, m, -1);
  let shown = -1;
  selectable(canvas, sel);
  canvas.addEventListener("mousemove", (e) => {
    if (dragging) return;
    const b = canvas.getBoundingClientRect(), c = Math.floor((e.clientX - b.left) / S), r = D.rows - 1 - Math.floor((e.clientY - b.top) / S);
    const k = c >= 0 && c < D.cols && r >= 0 && r < D.rows ? m.id[r * D.cols + c] : -1;
    if (k !== shown) { shown = k; draw(ctx, m, k); }
    const xy = "(x, y) = (" + (D.x0 + c * D.spacing).toFixed(5) + ", " + (D.y0 + r * D.spacing).toFixed(5) + ")  ";
    out.textContent = k >= 0 ? xy + m.names[k] + "…  " + m.sizes[k].toLocaleString("en-US") + " starts (" + pct(m.sizes[k]) + "), " + m.patches[k] + (m.patches[k] === 1 ? " patch" : " patches") : k === -2 ? xy + "not trusted to the full word" : "";
  });
  canvas.addEventListener("mouseleave", () => { shown = -1; draw(ctx, m, -1); out.textContent = ""; });
}
</script>`;
writeFileSync(new URL(`${NAME}-words.html`, OUT), html);
console.log(`${nComplete} colored starts; maps for L = ${LENGTHS.join(", ")}`);
console.log(`wrote output/${NAME}-words.html`);
