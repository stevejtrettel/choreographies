// Viewer for a Poincaré-section survey (scenes.ts): the 3:4:2 island's İ = 0 section
// (slop/prototypes/section/) or Simó's section around the figure eight (slop/prototypes/eight-section/).
// Left: the starts, colored by a per-orbit quantity (zoom, pan, select). Right: the section's points
// in a chosen 2D view (WebGL). Selecting starts highlights their whole orbits (tori).
// URL: ?scene=island|eight, ?run=<name>, ?q=<quantity>, ?proj=a,b, ?sel=id,id,…

import "../../viz/viz.css";
import "../../examples/page.css";
import { SCENES, type Index, type Result } from "./scenes.ts";

const P = new URLSearchParams(location.search);
const scene = SCENES[P.get("scene") ?? "island"] ?? SCENES.island!;
const run = P.get("run") ?? scene.defaultRun;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// Page text and controls from the scene.
document.title = `Section viewer: ${scene.key}`;
$("title").textContent = scene.title;
$("mapTitle").textContent = scene.mapTitle;
$("mapHint").textContent = scene.mapHint;
$("secTitle").textContent = scene.sectionTitle;
$("secHint").textContent = scene.sectionHint;
const sceneSelect = $<HTMLSelectElement>("scene");
sceneSelect.value = scene.key;
sceneSelect.addEventListener("change", () => { location.search = `?scene=${sceneSelect.value}`; });
$("quantity").innerHTML = scene.quantities.map((q) => `<option value="${q.key}">${q.label}</option>`).join("");
$("proj").innerHTML = scene.views.map((v) => `<option value="${v.proj.join(",")}">${v.label}</option>`).join("");
$("sliceControl").hidden = scene.slice === null;
if (scene.slice) $("sliceLabel").textContent = scene.slice.label;
const sub = $("sub");
sub.textContent = `Loading run “${run}”…`;

const index: Index = await (await fetch(`${scene.route}/${run}/index.json`)).json();
const overview = new Float32Array(await (await fetch(`${scene.route}/${run}/overview.bin`)).arrayBuffer());
const byId = new Map(index.results.map((r) => [r.id, r]));
const survives = (r: Result) => r.stopped === "returns";
const maxCount = scene.maxCount(index);
sub.textContent = `run “${index.name}”: ${index.results.length} starts, ${index.results.filter(survives).length} survived all ${maxCount} ${scene.countName}; ${index.overview.length} orbits drawn (first ${index.keep} ${scene.countName} each).`;

// --- colors -------------------------------------------------------------------------------------

const VIRIDIS = ["#440154", "#472d7b", "#3b528b", "#2c728e", "#21918c", "#28ae80", "#5ec962", "#addc30", "#fde725"].map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
const ramp = (t: number): number[] => {
  const u = Math.min(1, Math.max(0, t)) * (VIRIDIS.length - 1), i = Math.min(VIRIDIS.length - 2, Math.floor(u)), f = u - i;
  return VIRIDIS[i]!.map((c, k) => Math.round(c + f * (VIRIDIS[i + 1]![k]! - c)));
};
const css = (c: number[]) => `rgb(${c[0]},${c[1]},${c[2]})`;
const cssVar = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
function percentile(v: number[], p: number): number { const s = [...v].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 0; }

const state = {
  q: scene.quantities[0]!, lo: 0, hi: 1,
  selected: new Set<number>(),
  proj: scene.views[0]!.proj, slab: false, eps: 0.0003, background: true, alpha: 0.25,
};
function autoRange(): void {
  const v = index.results.filter(survives).map((r) => state.q.get(r)).filter((x): x is number => x !== null);
  state.lo = percentile(v, 0.02); state.hi = percentile(v, 0.98);
  if (state.q.isCount) { state.lo = 0; state.hi = maxCount; }
  $<HTMLInputElement>("lo").value = String(Number(state.lo.toPrecision(5)));
  $<HTMLInputElement>("hi").value = String(Number(state.hi.toPrecision(5)));
}
autoRange(); // before anything is colored

/** RGB of an orbit: stopped ones grey (darker = lasted longer), survivors on the ramp. */
function color(r: Result): number[] {
  if (!survives(r)) { const g = Math.round(225 - 150 * Math.log(1 + scene.count(r)) / Math.log(1 + maxCount)); return [g, g, g]; }
  const v = state.q.get(r);
  return v === null ? [150, 150, 150] : ramp((v - state.lo) / (state.hi - state.lo || 1));
}

// --- the map of starts (zoom, pan, select) ------------------------------------------------------

const mapCanvas = $<HTMLCanvasElement>("map");
const mapCtx = mapCanvas.getContext("2d")!;
let world = { ...scene.world };
let mapView = { s: 1, ox: 0, oy: 0 };
function layoutMap(): void {
  const dpr = devicePixelRatio, w = mapCanvas.clientWidth, h = mapCanvas.clientHeight;
  mapCanvas.width = w * dpr; mapCanvas.height = h * dpr;
  const s = Math.min(w / (world.x1 - world.x0), h / (world.y1 - world.y0));
  mapView = { s, ox: (w - s * (world.x1 - world.x0)) / 2, oy: (h - s * (world.y1 - world.y0)) / 2 };
}
const toMap = (x: number, y: number) => [mapView.ox + (x - world.x0) * mapView.s, mapView.oy + (world.y1 - y) * mapView.s] as const;
const fromMap = (px: number, py: number) => [world.x0 + (px - mapView.ox) / mapView.s, world.y1 - (py - mapView.oy) / mapView.s] as const;
const places = new Map(index.results.map((r) => [r.id, scene.place(r, index)]));
let box: [number, number, number, number] | null = null;

function drawMap(): void {
  const dpr = devicePixelRatio, W = mapCanvas.clientWidth, H = mapCanvas.clientHeight;
  mapCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  mapCtx.clearRect(0, 0, W, H);
  const order = [...scene.drawOrder, ...new Set(index.results.map((r) => r.phase).filter((p) => !scene.drawOrder.includes(p)))];
  for (const phase of order) for (const r of index.results) {
    if (r.phase !== phase) continue;
    const c = places.get(r.id)!;
    const [px, py] = toMap(c.x - c.w / 2, c.y + c.h / 2);
    const w = c.w * mapView.s, h = c.h * mapView.s;
    if (px > W || py > H || px + w < 0 || py + h < 0) continue;
    mapCtx.fillStyle = css(color(r));
    mapCtx.fillRect(px, py, Math.max(1, w + 0.5), Math.max(1, h + 0.5));
  }
  // Known orbits.
  mapCtx.lineWidth = 1.5;
  mapCtx.strokeStyle = mapCtx.fillStyle = cssVar("--text");
  mapCtx.font = "11px system-ui";
  for (const L of scene.landmarks(index)) {
    const [px, py] = toMap(L.x, L.y);
    mapCtx.beginPath(); mapCtx.arc(px, py, L.dot ? 4 : 6, 0, 2 * Math.PI);
    if (L.dot) mapCtx.fill(); else mapCtx.stroke();
    mapCtx.fillText(L.name, px + 8, py - 6);
  }
  // Selected starts.
  mapCtx.strokeStyle = cssVar("--accent"); mapCtx.lineWidth = 2;
  for (const id of state.selected) { const c = places.get(id)!, [px, py] = toMap(c.x, c.y); mapCtx.strokeRect(px - 4, py - 4, 8, 8); }
  // Ticks along the bottom and left edges of the canvas, at whatever is in view.
  mapCtx.fillStyle = cssVar("--muted"); mapCtx.font = "10.5px system-ui";
  const [xa, yb] = fromMap(0, H), [xb, ya] = fromMap(W, 0);
  const tick = (lo: number, hi: number) => { const step = 10 ** Math.floor(Math.log10((hi - lo) / 4)); const k = (hi - lo) / step > 10 ? 2 * step : step; return { k, from: Math.ceil(lo / k) * k, d: Math.max(0, -Math.floor(Math.log10(k))) }; };
  const zoomed = world.x0 !== scene.world.x0 || world.x1 !== scene.world.x1;
  const tx = zoomed ? tick(xa, xb) : null, ty = zoomed ? tick(yb, ya) : null;
  const xs = tx ? range(tx.from, xb, tx.k) : scene.ticks.x, ys = ty ? range(ty.from, ya, ty.k) : scene.ticks.y;
  // Labels just outside the data's edges (clamped to the canvas), on a backdrop.
  const [, bottom] = toMap(0, world.y0), [left] = toMap(world.x0, 0);
  const label = (text: string, x: number, y: number) => {
    const w = mapCtx.measureText(text).width;
    mapCtx.fillStyle = cssVar("--surface"); mapCtx.globalAlpha = 0.8; mapCtx.fillRect(x - 2, y - 10, w + 4, 13); mapCtx.globalAlpha = 1;
    mapCtx.fillStyle = cssVar("--muted"); mapCtx.fillText(text, x, y);
  };
  for (const x of xs) { const [px] = toMap(x, 0); label(x.toFixed(tx?.d ?? scene.ticks.digits), px - 11, Math.min(H - 4, bottom + 14)); }
  for (const y of ys) { const [, py] = toMap(0, y); label(y.toFixed(ty?.d ?? scene.ticks.digits), Math.max(3, left - 34), py + 4); }
  if (box) {
    mapCtx.strokeStyle = cssVar("--accent"); mapCtx.lineWidth = 1; mapCtx.setLineDash([4, 3]);
    mapCtx.strokeRect(box[0], box[1], box[2] - box[0], box[3] - box[1]); mapCtx.setLineDash([]);
  }
  // Ramp legend.
  $("rampTitle").textContent = state.q.legend;
  $("rampBar").style.background = `linear-gradient(to right, ${VIRIDIS.map(css).join(",")})`;
  $("rampLo").textContent = String(Number(state.lo.toPrecision(4)));
  $("rampHi").textContent = String(Number(state.hi.toPrecision(4)));
}
function range(a: number, b: number, h: number): number[] { const out: number[] = []; for (let v = a; v <= b + 1e-9 * Math.abs(h); v += h) out.push(Number(v.toPrecision(12))); return out; }

/** The start under the pointer (map pixels), or null; the smallest cell wins where cells overlap. */
function startAt(px: number, py: number): Result | null {
  const [x, y] = fromMap(px, py);
  let best: Result | null = null, bestD = Infinity;
  for (const r of index.results) {
    const c = places.get(r.id)!;
    if (Math.abs(c.x - x) > 0.75 * c.w || Math.abs(c.y - y) > 0.75 * c.h) continue;
    const d = Math.max(Math.abs(c.x - x) / c.w, Math.abs(c.y - y) / c.h) * c.w;
    if (d < bestD) { best = r; bestD = d; }
  }
  return best;
}

let drag: { x: number; y: number; shift: boolean; world: typeof world; moved: boolean } | null = null;
mapCanvas.addEventListener("pointerdown", (e) => { drag = { x: e.offsetX, y: e.offsetY, shift: e.shiftKey, world: { ...world }, moved: false }; mapCanvas.setPointerCapture(e.pointerId); });
mapCanvas.addEventListener("pointermove", (e) => {
  if (drag && Math.hypot(e.offsetX - drag.x, e.offsetY - drag.y) > 4) drag.moved = true;
  if (drag?.moved && drag.shift) {
    box = [Math.min(drag.x, e.offsetX), Math.min(drag.y, e.offsetY), Math.max(drag.x, e.offsetX), Math.max(drag.y, e.offsetY)];
    drawMap();
    return;
  }
  if (drag?.moved) {
    const dx = (e.offsetX - drag.x) / mapView.s, dy = (e.offsetY - drag.y) / mapView.s;
    world = { x0: drag.world.x0 - dx, x1: drag.world.x1 - dx, y0: drag.world.y0 + dy, y1: drag.world.y1 + dy };
    layoutMap(); drawMap();
    return;
  }
  const r = startAt(e.offsetX, e.offsetY);
  $("hover").innerHTML = r ? scene.describe(r) : "Hover over a start.";
});
mapCanvas.addEventListener("pointerup", (e) => {
  if (box) {
    const [xa, yb] = fromMap(box[0], box[1]), [xb, ya] = fromMap(box[2], box[3]);
    const ids = index.results.filter((r) => { const c = places.get(r.id)!; return survives(r) && c.x >= xa && c.x <= xb && c.y >= ya && c.y <= yb; }).map((r) => r.id);
    box = null;
    setSelection(ids, false);
  } else if (drag && !drag.moved) {
    const r = startAt(e.offsetX, e.offsetY);
    if (r) setSelection([r.id], e.shiftKey);
  }
  drag = null;
});
mapCanvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  const f = Math.exp(e.deltaY * 0.0015), [x, y] = fromMap(e.offsetX, e.offsetY);
  world = { x0: x + (world.x0 - x) * f, x1: x + (world.x1 - x) * f, y0: y + (world.y0 - y) * f, y1: y + (world.y1 - y) * f };
  layoutMap(); drawMap();
}, { passive: false });
mapCanvas.addEventListener("dblclick", () => { world = { ...scene.world }; layoutMap(); drawMap(); });

// --- the section (WebGL) ------------------------------------------------------------------------

const sec = $<HTMLCanvasElement>("sec");
const gl = sec.getContext("webgl2", { antialias: false, premultipliedAlpha: false })!;
const VS = `#version 300 es
in vec4 p; in vec4 c;
uniform vec4 selA, selB, sliceI, sliceJ; uniform vec2 center, halfw; uniform float size; uniform int slab; uniform float eps;
out vec4 vc;
void main() {
  float a = dot(p, selA), b = dot(p, selB);
  bool hide = slab == 1 && (abs(dot(p, sliceI)) > eps || dot(p, sliceJ) <= 0.0);
  gl_Position = hide ? vec4(2.0, 2.0, 0.0, 1.0) : vec4((a - center.x) / halfw.x, (b - center.y) / halfw.y, 0.0, 1.0);
  gl_PointSize = size; vc = c;
}`;
const FS = `#version 300 es
precision mediump float; in vec4 vc; uniform float alpha; out vec4 o;
void main() { o = vec4(vc.rgb, vc.a * alpha); }`;
function compile(type: number, src: string): WebGLShader {
  const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
  return s;
}
const prog = gl.createProgram()!;
gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
gl.linkProgram(prog);
const U = (n: string) => gl.getUniformLocation(prog, n);
const unit = (i: number) => [0, 1, 2, 3].map((j) => (j === i ? 1 : 0));
const inSlice = (p: Float32Array, k: number) => !state.slab || !scene.slice || (Math.abs(p[4 * k + scene.slice.i]!) <= state.eps && p[4 * k + scene.slice.j]! > 0);

interface Cloud { vao: WebGLVertexArrayObject; pos: WebGLBuffer; col: WebGLBuffer; count: number; points: Float32Array; owner: Int32Array }
function makeCloud(): Cloud {
  const vao = gl.createVertexArray()!, pos = gl.createBuffer()!, col = gl.createBuffer()!;
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, pos); gl.enableVertexAttribArray(gl.getAttribLocation(prog, "p")); gl.vertexAttribPointer(gl.getAttribLocation(prog, "p"), 4, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, col); gl.enableVertexAttribArray(gl.getAttribLocation(prog, "c")); gl.vertexAttribPointer(gl.getAttribLocation(prog, "c"), 4, gl.UNSIGNED_BYTE, true, 0, 0);
  gl.bindVertexArray(null);
  return { vao, pos, col, count: 0, points: new Float32Array(0), owner: new Int32Array(0) };
}
function fill(cloud: Cloud, points: Float32Array, owner: Int32Array): void {
  cloud.points = points; cloud.owner = owner; cloud.count = points.length / 4;
  gl.bindBuffer(gl.ARRAY_BUFFER, cloud.pos); gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
  recolor(cloud);
}
function recolor(cloud: Cloud): void {
  const c = new Uint8Array(4 * cloud.count);
  let last = -1, rgb = [0, 0, 0];
  for (let k = 0; k < cloud.count; k++) {
    const id = cloud.owner[k]!;
    if (id !== last) { rgb = color(byId.get(id)!); last = id; }
    c[4 * k] = rgb[0]!; c[4 * k + 1] = rgb[1]!; c[4 * k + 2] = rgb[2]!; c[4 * k + 3] = 255;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, cloud.col); gl.bufferData(gl.ARRAY_BUFFER, c, gl.STATIC_DRAW);
}

// Background: the overview points of every orbit that survived.
const background = makeCloud(), highlight = makeCloud();
{
  const parts = index.overview.filter((o) => survives(byId.get(o.id)!));
  const n = parts.reduce((s, o) => s + o.count, 0);
  const pts = new Float32Array(4 * n), owner = new Int32Array(n);
  let k = 0;
  for (const o of parts) { pts.set(overview.subarray(4 * o.offset, 4 * (o.offset + o.count)), 4 * k); owner.fill(o.id, k, k + o.count); k += o.count; }
  fill(background, pts, owner);
}

// Full orbits of the selection (fetched; at most FULL of them, the rest from the overview).
const FULL = 60;
const fullCache = new Map<number, Float32Array>();
const overviewOf = new Map(index.overview.map((o) => [o.id, o]));
async function orbitPoints(id: number, full: boolean): Promise<Float32Array> {
  if (full) {
    if (!fullCache.has(id)) fullCache.set(id, new Float32Array(await (await fetch(`${scene.route}/${run}/orbits/${id}.bin`)).arrayBuffer()));
    return fullCache.get(id)!;
  }
  const o = overviewOf.get(id);
  return o ? overview.subarray(4 * o.offset, 4 * (o.offset + o.count)) : new Float32Array(0);
}
let selectionToken = 0;
async function setSelection(ids: number[], add: boolean): Promise<void> {
  if (!add) state.selected.clear();
  for (const id of ids) { if (add && state.selected.has(id) && ids.length === 1) state.selected.delete(id); else state.selected.add(id); }
  drawMap();
  const token = ++selectionToken;
  // The first FULL saved orbits with all their points; beyond that, those in the overview.
  const saved = [...state.selected].filter((id) => scene.saved(byId.get(id)!));
  const list = [...saved.slice(0, FULL), ...saved.slice(FULL).filter((id) => overviewOf.has(id))];
  const arrays = await Promise.all(list.map((id, i) => orbitPoints(id, i < FULL)));
  if (token !== selectionToken) return;
  const n = arrays.reduce((s, a) => s + a.length / 4, 0);
  const pts = new Float32Array(4 * n), owner = new Int32Array(n);
  let k = 0;
  arrays.forEach((a, i) => { pts.set(a, 4 * k); owner.fill(list[i]!, k, k + a.length / 4); k += a.length / 4; });
  fill(highlight, pts, owner);
  showSelection();
  if (state.selected.size && !viewFromUser) fit();
  draw();
}
function showSelection(): void {
  const el = $("sel");
  const ids = [...state.selected];
  el.hidden = ids.length === 0;
  if (!ids.length) return;
  const rows = ids.slice(0, 12).map((id) => { const r = byId.get(id)!; return `<div class="item"><span class="swatch" style="background:${css(color(r))}"></span>${scene.brief(r)}</div>`; });
  el.innerHTML = `<b>${ids.length} selected</b>${ids.length > FULL ? ` (first ${FULL} with all ${scene.countName})` : ""}${rows.join("")}${ids.length > 12 ? `<div>…</div>` : ""}`;
}

// View: center and half-widths in the two chosen coordinates.
const [c0, c1] = scene.center(index);
let view = { ca: c0, cb: c1, ha: 0.02, hb: 0.05 };
let viewFromUser = false;
// Fit to the selection, or else to the regular orbits (frequency drift < 1e-4): orbits that survive
// but wander would stretch the frame.
const regular = (id: number) => { const d = byId.get(id)!.diffusion; return typeof d === "number" && d < -4; };
function fit(): void {
  const src = highlight.count ? highlight : background;
  const [ia, ib] = state.proj;
  const A: number[] = [], B: number[] = [];
  const step = Math.max(1, Math.floor(src.count / 200000));
  const p = src.points;
  for (const strict of [true, false]) {
    for (let k = 0; k < src.count; k += step) {
      if (strict && src === background && !regular(src.owner[k]!)) continue;
      if (!inSlice(p, k)) continue;
      A.push(p[4 * k + ia]!); B.push(p[4 * k + ib]!);
    }
    if (A.length) break;
  }
  if (!A.length) return;
  const a0 = percentile(A, 0.01), a1 = percentile(A, 0.99), b0 = percentile(B, 0.01), b1 = percentile(B, 0.99);
  view = { ca: (a0 + a1) / 2, cb: (b0 + b1) / 2, ha: 0.55 * (a1 - a0 || 1e-6), hb: 0.55 * (b1 - b0 || 1e-6) };
  viewFromUser = false;
  draw();
}

function draw(): void {
  const dpr = devicePixelRatio, w = sec.clientWidth, h = sec.clientHeight;
  if (sec.width !== w * dpr || sec.height !== h * dpr) { sec.width = w * dpr; sec.height = h * dpr; }
  gl.viewport(0, 0, sec.width, sec.height);
  const bg = cssVar("--surface");
  const rgb = bg.startsWith("#") ? [1, 3, 5].map((i) => parseInt(bg.slice(i, i + 2), 16) / 255) : [1, 1, 1];
  gl.clearColor(rgb[0]!, rgb[1]!, rgb[2]!, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.useProgram(prog);
  const [ia, ib] = state.proj;
  gl.uniform4fv(U("selA"), unit(ia)); gl.uniform4fv(U("selB"), unit(ib));
  gl.uniform4fv(U("sliceI"), unit(scene.slice?.i ?? 0)); gl.uniform4fv(U("sliceJ"), unit(scene.slice?.j ?? 0));
  gl.uniform2f(U("center"), view.ca, view.cb);
  gl.uniform2f(U("halfw"), view.ha, view.hb);
  gl.uniform1i(U("slab"), state.slab && scene.slice ? 1 : 0); gl.uniform1f(U("eps"), state.eps);
  if (state.background && background.count) {
    gl.uniform1f(U("size"), 1.6 * dpr); gl.uniform1f(U("alpha"), highlight.count ? state.alpha * 0.35 : state.alpha);
    gl.bindVertexArray(background.vao); gl.drawArrays(gl.POINTS, 0, background.count);
  }
  if (highlight.count) {
    gl.uniform1f(U("size"), 2.2 * dpr); gl.uniform1f(U("alpha"), 1);
    gl.bindVertexArray(highlight.vao); gl.drawArrays(gl.POINTS, 0, highlight.count);
  }
  gl.bindVertexArray(null);
  const N = scene.coords, sl = scene.slice;
  $("axes").innerHTML = `${N[ia]} ∈ [${(view.ca - view.ha).toPrecision(4)}, ${(view.ca + view.ha).toPrecision(4)}]<br>${N[ib]} ∈ [${(view.cb - view.hb).toPrecision(4)}, ${(view.cb + view.hb).toPrecision(4)}]` +
    (state.slab && sl ? `<br>slice |${N[sl.i]}| < ${state.eps}, ${N[sl.j]} > 0` : "");
}

// Pan, zoom, click-to-select.
let pan: { x: number; y: number; ca: number; cb: number; moved: boolean } | null = null;
sec.addEventListener("pointerdown", (e) => { pan = { x: e.offsetX, y: e.offsetY, ca: view.ca, cb: view.cb, moved: false }; sec.setPointerCapture(e.pointerId); });
sec.addEventListener("pointermove", (e) => {
  if (!pan) return;
  const dx = e.offsetX - pan.x, dy = e.offsetY - pan.y;
  if (Math.hypot(dx, dy) > 3) pan.moved = true;
  view.ca = pan.ca - (dx / sec.clientWidth) * 2 * view.ha; view.cb = pan.cb + (dy / sec.clientHeight) * 2 * view.hb;
  viewFromUser = true;
  draw();
});
sec.addEventListener("pointerup", (e) => {
  if (pan && !pan.moved) pick(e.offsetX, e.offsetY, e.shiftKey);
  pan = null;
});
sec.addEventListener("wheel", (e) => {
  e.preventDefault();
  const f = Math.exp(e.deltaY * 0.0015);
  const a = view.ca + ((e.offsetX / sec.clientWidth) * 2 - 1) * view.ha, b = view.cb - ((e.offsetY / sec.clientHeight) * 2 - 1) * view.hb;
  view.ha *= f; view.hb *= f;
  view.ca = a - ((e.offsetX / sec.clientWidth) * 2 - 1) * view.ha; view.cb = b + ((e.offsetY / sec.clientHeight) * 2 - 1) * view.hb;
  viewFromUser = true;
  draw();
}, { passive: false });
function pick(px: number, py: number, add: boolean): void {
  const [ia, ib] = state.proj, W = sec.clientWidth, H = sec.clientHeight;
  let best = -1, bestD = 36; // within 6 px
  for (const cloud of [highlight, ...(state.background ? [background] : [])]) {
    const p = cloud.points;
    for (let k = 0; k < cloud.count; k++) {
      if (!inSlice(p, k)) continue;
      const sx = ((p[4 * k + ia]! - view.ca) / view.ha + 1) * 0.5 * W, sy = (1 - (p[4 * k + ib]! - view.cb) / view.hb) * 0.5 * H;
      const d = (sx - px) ** 2 + (sy - py) ** 2;
      if (d < bestD) { bestD = d; best = cloud.owner[k]!; }
    }
    if (best >= 0) break; // prefer the highlighted orbits
  }
  if (best >= 0) { $("hover").innerHTML = scene.describe(byId.get(best)!); setSelection([best], add); }
}

// --- controls -----------------------------------------------------------------------------------

function recolorAll(): void { recolor(background); recolor(highlight); drawMap(); showSelection(); draw(); }
const setQuantity = (key: string) => { state.q = scene.quantities.find((q) => q.key === key) ?? state.q; $<HTMLSelectElement>("quantity").value = state.q.key; autoRange(); recolorAll(); };
const setProj = (v: string) => { state.proj = v.split(",").map(Number) as [number, number]; $<HTMLSelectElement>("proj").value = v; fit(); };
$<HTMLSelectElement>("quantity").addEventListener("change", (e) => setQuantity((e.target as HTMLSelectElement).value));
for (const id of ["lo", "hi"]) $<HTMLInputElement>(id).addEventListener("change", () => {
  state.lo = Number($<HTMLInputElement>("lo").value); state.hi = Number($<HTMLInputElement>("hi").value); recolorAll();
});
$("selectRange").addEventListener("click", () => {
  const ids = index.results.filter((r) => { const v = state.q.get(r); return survives(r) && v !== null && v >= state.lo && v <= state.hi; }).map((r) => r.id);
  setSelection(ids, false);
});
$("clear").addEventListener("click", () => setSelection([], false));
$<HTMLSelectElement>("proj").addEventListener("change", (e) => setProj((e.target as HTMLSelectElement).value));
$<HTMLInputElement>("slab").addEventListener("change", (e) => { state.slab = (e.target as HTMLInputElement).checked; fit(); });
$<HTMLInputElement>("eps").addEventListener("change", (e) => { state.eps = Number((e.target as HTMLInputElement).value); draw(); });
$<HTMLInputElement>("background").addEventListener("change", (e) => { state.background = (e.target as HTMLInputElement).checked; draw(); });
$<HTMLInputElement>("alpha").addEventListener("input", (e) => { state.alpha = Number((e.target as HTMLInputElement).value); draw(); });
$("fit").addEventListener("click", () => fit());
addEventListener("resize", () => { layoutMap(); drawMap(); draw(); });

layoutMap();
drawMap();
fit();
{
  const q = P.get("q"); if (q) setQuantity(q);
  const pr = P.get("proj"); if (pr) setProj(pr);
  const sel = P.get("sel"); if (sel) void setSelection(sel.split(",").map(Number).filter((id) => byId.has(id)), false);
}
