// Comparison page (NOTES.md §9): Simó's figs. 2, 5, 6 (cropped from the paper by simo-figs.py) next
// to ours, drawn in his frames (axis ranges read off his figures) and, for the tori, with his
// iterate counts, computed here in workers (torus-worker.ts: sectionRun, 6 passages per iterate).

import "../../../viz/viz.css";
import "../../../examples/page.css";
import { SIMO_DATA } from "../eight-section/core.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
type Frame = { x0: number; x1: number; y0: number; y1: number };

// Ours in the demo's style (dark panel, light survivors, blue tori) so it can't be mistaken for his.
const cssVar = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const BG = cssVar("--surface") || "#1a1a19", INK = cssVar("--text-2") || "#c3c2b7", FG = cssVar("--text") || "#f0efec", TORUS = "#4a9be8";

/** Draw a panel with a frame and ticks; `plot` draws in world coordinates via X, Y. */
function panel(canvas: HTMLCanvasElement, f: Frame, plot: (ctx: CanvasRenderingContext2D, X: (x: number) => number, Y: (y: number) => number) => void, aspect = 0.72): void {
  const dpr = devicePixelRatio, w = canvas.clientWidth, h = Math.round(w * aspect);
  canvas.style.height = `${h}px`; canvas.width = w * dpr; canvas.height = h * dpr;
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = BG; ctx.fillRect(0, 0, w, h);
  const L = 52, R = 12, T = 10, B = 26, pw = w - L - R, ph = h - T - B;
  const X = (x: number) => L + ((x - f.x0) / (f.x1 - f.x0)) * pw, Y = (y: number) => T + ((f.y1 - y) / (f.y1 - f.y0)) * ph;
  ctx.save(); ctx.beginPath(); ctx.rect(L, T, pw, ph); ctx.clip(); plot(ctx, X, Y); ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.strokeRect(L + 0.5, T + 0.5, pw, ph);
  ctx.fillStyle = INK; ctx.font = "10px system-ui";
  const ticks = (lo: number, hi: number) => {
    const raw = (hi - lo) / 6, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= raw)!;
    const out: number[] = []; for (let v = Math.ceil(lo / s - 1e-9) * s; v <= hi + 1e-9 * s; v += s) out.push(v);
    return { out, d: Math.max(0, -Math.floor(Math.log10(s) + 1e-9) + (s / p === 2.5 ? 1 : 0)) };
  };
  const tx = ticks(f.x0, f.x1), ty = ticks(f.y0, f.y1);
  ctx.textAlign = "center"; for (const v of tx.out) { ctx.fillText(v.toFixed(tx.d), X(v), h - 10); ctx.fillRect(X(v), T + ph - 4, 1, 4); }
  ctx.textAlign = "right"; for (const v of ty.out) { ctx.fillText(v.toFixed(ty.d), L - 5, Y(v) + 3); ctx.fillRect(L, Y(v), 4, 1); }
}

/** Points [ẋ₂, ẏ₂, ẋ₃, ẏ₃]… projected to (i, j), as blue dots. */
const dots = (pts: Float32Array, i: number, j: number) => (ctx: CanvasRenderingContext2D, X: (x: number) => number, Y: (y: number) => number) => {
  ctx.fillStyle = TORUS;
  for (let k = 0; k < pts.length; k += 4) ctx.fillRect(X(pts[k + i]!) - 0.5, Y(pts[k + j]!) - 0.5, 1, 1);
};

// --- fig. 2 ---------------------------------------------------------------------------------------

const GRID = { x0: 0.35, y0: 0.95, step: 0.0025, nx: 441, ny: 201 }; // as pack-map.ts
const cells = new Float32Array(await (await fetch("/eight-section/demo/map.bin")).arrayBuffer());
panel($<HTMLCanvasElement>("fig2"), { x0: 0.35, x1: 1.45, y0: 1.0, y1: 1.4 }, (ctx, X, Y) => {
  // As the demo's map (map.ts): survivors in the text color, lost starts grey, lighter the longer
  // they lasted (log of the map iterates survived).
  const rgb = (c: string) => { const k = document.createElement("canvas").getContext("2d")!; k.fillStyle = c; k.fillRect(0, 0, 1, 1); return [...k.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  const fg = rgb(FG), bg = rgb(BG);
  const s = GRID.step / 2, w = X(GRID.step) - X(0) + 0.6, h = Y(0) - Y(GRID.step) + 0.6;
  for (let j = 0; j < GRID.ny; j++) for (let i = 0; i < GRID.nx; i++) {
    const it = cells[2 * (j * GRID.nx + i)]!, t = it >= 5000 ? 1 : 0.08 + 0.3 * (Math.log1p(Math.max(0, it)) / Math.log1p(5000));
    ctx.fillStyle = `rgb(${bg.map((b, m) => Math.round(b + t * (fg[m]! - b))).join(",")})`;
    ctx.fillRect(X(GRID.x0 + i * GRID.step - s), Y(GRID.y0 + j * GRID.step + s), w, h);
  }
}, 666 / 934);

// --- figs. 5 and 6 --------------------------------------------------------------------------------

/** His frames (read off the figures): left (ẋ₂, ẏ₂), right (ẋ₃, ẏ₃). */
const ROWS: { data: number; left: Frame; right: Frame; img: string; into: string }[] = [
  { data: 1, left: { x0: -0.39, x1: -0.36, y0: -0.584, y1: -0.566 }, right: { x0: 0.74, x1: 0.758, y0: 1.147, y1: 1.154 }, img: "simo-fig5-row1.png", into: "fig5" },
  { data: 2, left: { x0: -0.4, x1: -0.355, y0: -0.59, y1: -0.56 }, right: { x0: 0.73, x1: 0.76, y0: 1.147, y1: 1.156 }, img: "simo-fig5-row2.png", into: "fig5" },
  { data: 3, left: { x0: -0.5, x1: -0.28, y0: -0.62, y1: -0.53 }, right: { x0: 0.66, x1: 0.84, y0: 1.12, y1: 1.18 }, img: "simo-fig5-row3.png", into: "fig5" },
  { data: 4, left: { x0: -0.46, x1: -0.3, y0: -0.6, y1: -0.555 }, right: { x0: 0.68, x1: 0.82, y0: 1.13, y1: 1.17 }, img: "simo-fig5-row4.png", into: "fig5" },
  { data: 5, left: { x0: -0.8, x1: 0, y0: -0.75, y1: -0.45 }, right: { x0: 0.4, x1: 1.1, y0: 1.0, y1: 1.3 }, img: "simo-fig6.png", into: "fig6" },
];

for (const row of ROWS) {
  const d = SIMO_DATA[row.data - 1]!;
  const el = document.createElement("div");
  el.innerHTML = `<div class="label">Data ${row.data}: v₃ = (${d.x}, ${d.y}), ${d.iterates.toLocaleString()} iterates</div>
    <div class="row"><img class="paper" src="/eight-section/demo/${row.img}" alt="Simó, data ${row.data}" />
    <div><div class="ours"><canvas></canvas><canvas></canvas></div><div class="label status">computing ${d.iterates.toLocaleString()} iterates…</div></div></div>`;
  $(row.into).append(el);
  const [cl, cr] = el.querySelectorAll("canvas");
  const empty = new Float32Array(0);
  panel(cl!, row.left, dots(empty, 0, 1)); panel(cr!, row.right, dots(empty, 2, 3));
  const worker = new Worker(new URL("./torus-worker.ts", import.meta.url), { type: "module" });
  const t0 = performance.now();
  worker.onmessage = (e: MessageEvent<{ points: Float32Array; stopped: string; iterates: number }>) => {
    const { points, stopped, iterates } = e.data;
    panel(cl!, row.left, dots(points, 0, 1)); panel(cr!, row.right, dots(points, 2, 3));
    el.querySelector(".status")!.textContent = `${iterates.toLocaleString()} iterates (${stopped === "returns" ? "all survived" : stopped}), ${((performance.now() - t0) / 1000).toFixed(1)} s`;
    worker.terminate();
  };
  worker.postMessage({ token: 0, x: d.x, y: d.y, passages: 6 * d.iterates });
}
