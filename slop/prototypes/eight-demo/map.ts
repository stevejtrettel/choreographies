// Simó's picture (NOTES.md §3): the starts on 𝒞₂, by v₃ = (ẋ₃, ẏ₃), from map.bin (pack-map.ts).
// Two colorings: Simó's (survived all 5000 map iterates or not, as his fig. 2) and chaos
// (log₁₀ frequency drift of the survivors). Non-survivors are grey, lighter the longer they lasted.
// Drag to scrub through starts, release to launch. Pinch or mouse wheel zooms, two-finger scroll
// (or shift-drag) pans, double-click goes back to Simó's frame; zoom and pan glide (§23).

import { SIMO } from "../eight-section/core.ts";
import { look } from "./look.ts";

const GRID = { x0: 0.35, y0: 0.95, step: 0.0025, nx: 441, ny: 201 }; // as pack-map.ts
const MAX_ITERATES = 5000;
const CHAOS = { lo: -10.5, hi: -3.7 }; // log10 |Δν|: tori … chaotic
/** Simó's fig. 2 frame (measured from his scan). */
const FRAME = { x0: 0.35, x1: 1.45, y0: 1.0, y1: 1.4 };
const LANDMARKS = [{ name: "E", x: SIMO.E.x, y: SIMO.E.y, dot: true }]; // only the eight; H3 and data 1–5 stay as buttons

const VIRIDIS = ["#440154", "#472d7b", "#3b528b", "#2c728e", "#21918c", "#28ae80", "#5ec962", "#addc30", "#fde725"].map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
function viridis(t: number): number[] {
  const u = Math.min(1, Math.max(0, t)) * (VIRIDIS.length - 1), i = Math.min(VIRIDIS.length - 2, Math.floor(u)), f = u - i;
  return VIRIDIS[i]!.map((c, k) => c + f * (VIRIDIS[i + 1]![k]! - c));
}
const cssVar = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
function rgbOf(css: string): number[] {
  const c = document.createElement("canvas").getContext("2d")!;
  c.fillStyle = css; c.fillRect(0, 0, 1, 1);
  return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3);
}

export type Coloring = "simo" | "chaos";
/** A start on the grid: its v₃, survey id, and map iterates survived. */
export interface Cell { x: number; y: number; id: number; iterates: number }

export class SimoMap {
  private readonly ctx: CanvasRenderingContext2D;
  private cells = new Float32Array(0);
  private ids = new Int32Array(0);
  private fate = new Int32Array(0); // [collinear passages, fate] per cell (pack-map.ts)
  private image = document.createElement("canvas"); // one pixel per start
  private view = { cx: (FRAME.x0 + FRAME.x1) / 2, cy: (FRAME.y0 + FRAME.y1) / 2, s: 1 }; // shown; s: px per unit
  private goal = { ...this.view }; // where the view is gliding to (zoom and pan set this)
  private gliding = false;
  private fitted = false;
  private selected: { x: number; y: number } | null = null;
  coloring: Coloring = "simo";

  /**
   * Pointer: press and drag scrubs through the starts (scrub(cell) as it moves), release launches
   * the start under the pointer (pick). Shift-drag pans, scroll zooms, double-click refits to
   * Simó's frame. Plain hover only reports (hover).
   */
  constructor(private readonly canvas: HTMLCanvasElement, private readonly on: { pick: (c: Cell) => void; scrub: (c: Cell | null) => void; hover: (text: string) => void; end: () => void }) {
    this.ctx = canvas.getContext("2d")!;
    let mode: "scrub" | "pan" | null = null, last: [number, number] = [0, 0];
    const at = (e: PointerEvent | WheelEvent | MouseEvent) => this.toWorld(e.offsetX, e.offsetY);
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1, dx = e.deltaX * unit, dy = e.deltaY * unit;
      if (e.ctrlKey) this.zoomAt(e.offsetX, e.offsetY, Math.exp(-dy * 0.012)); // trackpad pinch (and ctrl-wheel)
      else if (e.deltaMode === 0 && (dx !== 0 || Math.abs(dy) < 40)) this.panBy(-dx, -dy); // trackpad two-finger scroll
      else this.zoomAt(e.offsetX, e.offsetY, Math.exp(-dy * 0.0018)); // mouse wheel
    }, { passive: false });
    canvas.addEventListener("pointerdown", (e) => {
      canvas.setPointerCapture(e.pointerId);
      mode = e.shiftKey ? "pan" : "scrub"; last = [e.offsetX, e.offsetY];
      if (mode === "scrub") { const [x, y] = at(e); this.on.scrub(this.cell(x, y)); this.on.hover(this.describe(x, y)); }
    });
    canvas.addEventListener("pointermove", (e) => {
      const [x, y] = at(e);
      if (mode === "pan") { this.panBy(e.offsetX - last[0], e.offsetY - last[1]); last = [e.offsetX, e.offsetY]; return; }
      if (mode === "scrub") this.on.scrub(this.cell(x, y));
      this.on.hover(this.describe(x, y));
    });
    const up = (e: PointerEvent) => {
      const was = mode; mode = null;
      if (was !== "scrub") return;
      const c = e.type === "pointerup" ? this.cell(...at(e)) : null;
      this.on.end();
      if (c) this.on.pick(c);
    };
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("dblclick", () => { this.goal = this.fitView(); this.glide(); });
    new ResizeObserver(() => { if (!this.fitted) this.fit(); this.draw(); }).observe(canvas);
  }

  async load(dir: string): Promise<void> {
    const get = async (name: string) => (await fetch(`${dir}/${name}`)).arrayBuffer();
    this.cells = new Float32Array(await get("map.bin"));
    this.ids = new Int32Array(await get("map-ids.bin"));
    this.fate = new Int32Array(await get("map-fate.bin"));
    this.paint();
    this.draw();
  }

  setColoring(c: Coloring): void { this.coloring = c; this.paint(); this.draw(); }
  /** Repaint in the current look (after a light/dark switch). */
  restyle(): void { this.paint(); this.draw(); }
  select(x: number, y: number): void { this.selected = { x, y }; this.draw(); }

  /** Fit Simó's frame to the canvas. */
  /** The view that shows Simó's frame. */
  private fitView(): { cx: number; cy: number; s: number } {
    const p = this.plot();
    return { cx: (FRAME.x0 + FRAME.x1) / 2, cy: (FRAME.y0 + FRAME.y1) / 2, s: Math.min(p.w / (FRAME.x1 - FRAME.x0), p.h / (FRAME.y1 - FRAME.y0)) };
  }

  /** Fit Simó's frame to the canvas, at once. */
  fit(): void {
    if (!this.canvas.clientWidth || !this.canvas.clientHeight) return;
    this.view = this.fitView(); this.goal = { ...this.view };
    this.fitted = true;
  }

  /**
   * Keep the goal sensible: zoom between 0.9× and 60× the fitted scale (60×: a grid cell is ~ 25 px),
   * and the view's center over the survey's grid.
   */
  private clampGoal(): void {
    const f = this.fitView().s, g = this.goal;
    g.s = Math.min(60 * f, Math.max(0.9 * f, g.s));
    const gx1 = GRID.x0 + (GRID.nx - 1) * GRID.step, gy1 = GRID.y0 + (GRID.ny - 1) * GRID.step;
    g.cx = Math.min(gx1, Math.max(GRID.x0, g.cx)); g.cy = Math.min(gy1, Math.max(GRID.y0, g.cy));
  }

  /** Zoom the goal by `factor` about the screen point (px, py), keeping the point under it fixed. */
  private zoomAt(px: number, py: number, factor: number): void {
    const p = this.plot(), g = this.goal;
    const wx = g.cx + (px - p.l - p.w / 2) / g.s, wy = g.cy - (py - p.t - p.h / 2) / g.s;
    g.s *= factor; this.clampGoal();
    g.cx = wx - (px - p.l - p.w / 2) / g.s; g.cy = wy + (py - p.t - p.h / 2) / g.s;
    this.clampGoal(); this.glide();
  }

  /** Pan the goal by screen pixels. */
  private panBy(dx: number, dy: number): void { this.goal.cx -= dx / this.goal.s; this.goal.cy += dy / this.goal.s; this.clampGoal(); this.glide(); }

  /** Ease the shown view to the goal (log scale, then center), one step per frame. */
  private glide(): void {
    if (this.gliding) return;
    this.gliding = true;
    const step = () => {
      const v = this.view, g = this.goal, E = 0.28;
      v.s = Math.exp(Math.log(v.s) + E * (Math.log(g.s) - Math.log(v.s)));
      v.cx += E * (g.cx - v.cx); v.cy += E * (g.cy - v.cy);
      const done = Math.abs(Math.log(g.s / v.s)) < 1e-3 && Math.abs(g.cx - v.cx) * v.s < 0.3 && Math.abs(g.cy - v.cy) * v.s < 0.3;
      if (done) this.view = { ...g };
      this.draw();
      if (done) this.gliding = false; else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }


  /** The plot area: the canvas minus margins for the panel title (top) and the tick labels (left, bottom). */
  private plot(): { l: number; t: number; w: number; h: number } {
    const M = { l: 34, t: 48, r: 14, b: 32 }; // top: title and readout lines; left/bottom: tick marks and axis names
    return { l: M.l, t: M.t, w: Math.max(1, this.canvas.clientWidth - M.l - M.r), h: Math.max(1, this.canvas.clientHeight - M.t - M.b) };
  }
  private toScreen(x: number, y: number): [number, number] { const p = this.plot(); return [p.l + p.w / 2 + (x - this.view.cx) * this.view.s, p.t + p.h / 2 - (y - this.view.cy) * this.view.s]; }
  private toWorld(px: number, py: number): [number, number] { const p = this.plot(); return [this.view.cx + (px - p.l - p.w / 2) / this.view.s, this.view.cy - (py - p.t - p.h / 2) / this.view.s]; }

  private cellAt(x: number, y: number): { iterates: number; chaos: number } | null {
    const i = Math.round((x - GRID.x0) / GRID.step), j = Math.round((y - GRID.y0) / GRID.step);
    if (i < 0 || i >= GRID.nx || j < 0 || j >= GRID.ny) return null;
    const k = 2 * (j * GRID.nx + i);
    return { iterates: this.cells[k]!, chaos: this.cells[k + 1]! };
  }

  /** The grid start nearest (x, y), or null outside the grid. */
  cell(x: number, y: number): Cell | null {
    const i = Math.round((x - GRID.x0) / GRID.step), j = Math.round((y - GRID.y0) / GRID.step);
    if (i < 0 || i >= GRID.nx || j < 0 || j >= GRID.ny) return null;
    const k = j * GRID.nx + i;
    return { x: GRID.x0 + i * GRID.step, y: GRID.y0 + j * GRID.step, id: this.ids[k]!, iterates: this.cells[2 * k]! };
  }

  /** What happened to a grid start in the survey: collinear passages completed, and why it stopped. */
  fateOf(c: Cell): { passages: number; kind: "stable" | "collision" | "escape" | "other" } {
    const k = 2 * (Math.round((c.y - GRID.y0) / GRID.step) * GRID.nx + Math.round((c.x - GRID.x0) / GRID.step));
    return { passages: this.fate[k]!, kind: (["stable", "collision", "escape"] as const)[this.fate[k + 1]!] ?? "other" };
  }

  /** Surviving grid starts within `r` grid steps of (x, y), nearest first (not the start itself). */
  neighbors(x: number, y: number, r: number, max: number): Cell[] {
    const c = this.cell(x, y), out: (Cell & { d: number })[] = [];
    if (!c) return [];
    for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (!di && !dj) continue;
      const n = this.cell(c.x + di * GRID.step, c.y + dj * GRID.step);
      if (n && n.iterates >= MAX_ITERATES) out.push({ ...n, d: di * di + dj * dj });
    }
    return out.sort((a, b) => a.d - b.d).slice(0, max);
  }

  /** The readout: the start under the pointer and what happened to it (a return = 6 syzygies). */
  private describe(x: number, y: number): string {
    const c = this.cell(x, y);
    if (!c) return "";
    const k = 2 * Math.round((c.y - GRID.y0) / GRID.step) * GRID.nx + 2 * Math.round((c.x - GRID.x0) / GRID.step);
    const passages = this.fate[k]!, fate = this.fate[k + 1]!, at = `v₃ = (${c.x.toFixed(4)}, ${c.y.toFixed(4)})`;
    const when = `${passages.toLocaleString()} syzygies (${Math.floor(passages / 6).toLocaleString()} returns)`;
    if (fate === 0) return `${at} · stable for all ${when}`;
    // Simó's stops, not events: a pair within 1e-6 ("near-collision") or beyond 10 ("near-escape").
    return `${at} · ${fate === 1 ? "near-collision" : fate === 2 ? "near-escape" : "stopped"} after ${when}`;
  }

  /** Color every start into the one-pixel-per-start image. */
  private paint(): void {
    const { nx, ny } = GRID;
    this.image.width = nx; this.image.height = ny;
    const ic = this.image.getContext("2d")!, img = ic.createImageData(nx, ny);
    // Stable: the look's "stable" ink. Lost: a ramp from "lost early" (≈ the paper) to "lost late",
    // by log of the returns survived, so long-lived starts shade toward the stable region.
    const L = look(), fg = rgbOf(L.stable), early = rgbOf(L.lostEarly), late = rgbOf(L.lostLate);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = 2 * (j * nx + i), it = this.cells[k]!, chaos = this.cells[k + 1]!, p = 4 * ((ny - 1 - j) * nx + i);
      let c: number[];
      if (it >= MAX_ITERATES) c = this.coloring === "chaos" && !Number.isNaN(chaos) ? viridis((chaos - CHAOS.lo) / (CHAOS.hi - CHAOS.lo)) : fg;
      else { const t = Math.log1p(Math.max(0, it)) / Math.log1p(MAX_ITERATES); c = early.map((b, m) => b + t * (late[m]! - b)); }
      img.data[p] = c[0]!; img.data[p + 1] = c[1]!; img.data[p + 2] = c[2]!; img.data[p + 3] = 255;
    }
    ic.putImageData(img, 0, 0);
  }

  draw(): void {
    const dpr = devicePixelRatio, w = this.canvas.clientWidth, h = this.canvas.clientHeight, ctx = this.ctx, P = this.plot();
    if (this.canvas.width !== w * dpr || this.canvas.height !== h * dpr) { this.canvas.width = w * dpr; this.canvas.height = h * dpr; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const border = cssVar("--border") || "#333", muted = cssVar("--muted") || "#888";
    // Everything in the plot area is clipped to it; ticks live in the margins.
    ctx.save();
    ctx.beginPath(); ctx.rect(P.l, P.t, P.w, P.h); ctx.clip();
    ctx.imageSmoothingEnabled = false;
    const half = GRID.step / 2, [ax, ay] = this.toScreen(GRID.x0 - half, GRID.y0 + (GRID.ny - 1) * GRID.step + half);
    const gw = GRID.nx * GRID.step * this.view.s, gh = GRID.ny * GRID.step * this.view.s;
    ctx.drawImage(this.image, ax, ay, gw, gh);
    ctx.strokeStyle = border; ctx.lineWidth = 1; ctx.strokeRect(Math.round(ax) + 0.5, Math.round(ay) + 0.5, Math.round(gw), Math.round(gh)); // where the survey's grid ends
    ctx.fillStyle = look().now;
    for (const L of LANDMARKS) { const [px, py] = this.toScreen(L.x, L.y); ctx.beginPath(); ctx.arc(px, py, 3.5, 0, 2 * Math.PI); ctx.fill(); }
    if (this.selected) {
      const [px, py] = this.toScreen(this.selected.x, this.selected.y);
      ctx.strokeStyle = look().select; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(px, py, 8, 0, 2 * Math.PI); ctx.stroke();
    }
    ctx.restore();
    // Tick marks in the margins, at round values of whatever is in view (numbers off: Steve).
    const [x0, y0] = this.toWorld(P.l, P.t + P.h), [x1, y1] = this.toWorld(P.l + P.w, P.t);
    const step = (lo: number, hi: number, n: number) => { const r = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(r)); return [1, 2, 5, 10].map((m) => m * p).find((m) => m >= r)!; };
    const sx = step(x0, x1, Math.max(2, Math.floor(P.w / 80))), sy = step(y0, y1, Math.max(2, Math.floor(P.h / 50)));
    ctx.fillStyle = muted;
    for (let k = Math.ceil(x0 / sx - 1e-9); k * sx <= x1 + 1e-9; k++) ctx.fillRect(this.toScreen(k * sx, 0)[0], P.t + P.h, 1, 5);
    for (let k = Math.ceil(y0 / sy - 1e-9); k * sy <= y1 + 1e-9; k++) ctx.fillRect(P.l - 5, this.toScreen(0, k * sy)[1], 5, 1);
    ctx.fillStyle = cssVar("--text-2") || "#aaa"; ctx.font = 'italic 15px "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';
    ctx.textBaseline = "middle"; ctx.textAlign = "center";
    ctx.fillText("ẋ₃", P.l + P.w / 2, P.t + P.h + 18);
    ctx.fillText("ẏ₃", P.l - 18, P.t + P.h / 2);
    ctx.textAlign = "start"; ctx.textBaseline = "alphabetic";
  }
}
