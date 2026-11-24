// The syzygy plane as an art piece (docs/plans/syzygy-art.md): the boundary curves of
// the syzygy coloring (slop/art-curves.ts, data/art/, served at /art/), drawn as vector
// strokes over the whole plane, over the plane's colors (viz/census-plane.ts) or plain
// paper. A curve's split letter s is the number of letters at which it starts to divide
// regions: with n letters the curves with s ≤ n are drawn, the early ones thick and the
// later ones thinner. The curves live in the census triangle; each of the 12 copies of
// the triangle (src/ics/free-fall-symmetry.ts) is drawn by mapping their points through
// that copy's Möbius map. Curves smaller than half a pixel on screen, or off it, are skipped.

import { COPIES, unfoldFreeFall } from "../src/ics/free-fall-symmetry.ts";
import type { Census, RGB } from "./census-map.ts";
import { CensusPlane, type PlaneColoring, type PlanePoint } from "./census-plane.ts";
import { attachPanZoom } from "./pan-zoom.ts";
import { currentTheme, onThemeChange } from "./theme.ts";

/** The curves: per polyline its points (into `points`, triangle coordinates), split letter, kind, and words on its sides. */
export interface ArtCurves {
  readonly count: number;
  readonly letters: number;
  readonly points: Float32Array;
  readonly start: Int32Array;
  readonly length: Int32Array;
  readonly split: Int32Array;
  /** 0 a word boundary, 1 a trust boundary (one side stops being trusted), 2 the frame. */
  readonly kind: Int32Array;
  /** The polylines are sorted by split letter: upTo[n] of them have split ≤ n. */
  readonly upTo: Int32Array;
  /** Bounding circle per polyline: center and radius, in the triangle. */
  readonly cx: Float32Array;
  readonly cy: Float32Array;
  readonly r: Float32Array;
}

export async function loadArt(url = "/art/"): Promise<ArtCurves> {
  const get = async (f: string) => { const r = await fetch(url + f); if (!r.ok) throw new Error(`${url}${f}: ${r.status} (run node slop/art-curves.ts)`); return r; };
  const [head, lines, pts] = await Promise.all([get("curves.json").then((r) => r.json() as Promise<{ lines: number; letters: number }>), get("lines.bin").then((r) => r.arrayBuffer()), get("points.bin").then((r) => r.arrayBuffer())]);
  const L = new Int32Array(lines), points = new Float32Array(pts), n = head.lines;
  const start = new Int32Array(n), length = new Int32Array(n), split = new Int32Array(n), kind = new Int32Array(n);
  const cx = new Float32Array(n), cy = new Float32Array(n), r = new Float32Array(n);
  let o = 0;
  for (let i = 0; i < n; i++) {
    start[i] = o; length[i] = L[5 * i]!; split[i] = L[5 * i + 1]!; kind[i] = L[5 * i + 2]!;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let k = o; k < o + length[i]!; k++) { const x = points[2 * k]!, y = points[2 * k + 1]!; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    cx[i] = (x0 + x1) / 2; cy[i] = (y0 + y1) / 2; r[i] = Math.hypot(x1 - x0, y1 - y0) / 2;
    o += length[i]!;
  }
  const upTo = new Int32Array(head.letters + 1);
  for (let m = 0; m <= head.letters; m++) { let k = m > 0 ? upTo[m - 1]! : 0; while (k < n && split[k]! <= m) k++; upTo[m] = k; }
  return { count: n, letters: head.letters, points, start, length, split, kind, upTo, cx, cy, r };
}

export interface ArtPlaneOptions {
  readonly letters?: number;
  readonly coloring?: PlaneColoring;
  /** Colors under the curves (true) or plain paper (false). */
  readonly fills?: boolean;
  /** Draw the trust curves (where one side stops being trusted). Default false. */
  readonly trust?: boolean;
  /** Stroke widths × this. */
  readonly weight?: number;
  readonly onHover?: (p: PlanePoint | null, x: number, y: number) => void;
  readonly onChange?: () => void;
}

/** Stroke width (CSS px) of a curve with split letter s; the frame (s = 0) like s = 1. */
const width = (s: number) => Math.max(0.35, 2.6 * 0.8 ** (Math.max(1, s) - 1));

export class ArtPlane {
  readonly plane: CensusPlane;
  private readonly planeCanvas: HTMLCanvasElement;
  private readonly curves: ArtCurves;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly options: ArtPlaneOptions;
  private readonly view = { cx: 0, cy: 0, s: 100 };
  private L: number;
  private showFills: boolean;
  private showTrust: boolean;
  private weightScale: number;
  private moving = false;
  private movingTimer = 0;
  private drawPending = false;
  private changeTimer = 0;
  private W = 0;
  private H = 0;
  private ink = "#111";
  private paper = "#fbfaf6";

  constructor(parent: HTMLElement, census: Census, curves: ArtCurves, options: ArtPlaneOptions = {}) {
    this.curves = curves;
    this.options = options;
    this.L = Math.max(1, Math.min(curves.letters, options.letters ?? 13));
    this.showFills = options.fills ?? true;
    this.showTrust = options.trust ?? false;
    this.weightScale = options.weight ?? 1;
    this.plane = new CensusPlane(parent, census, { letters: this.L, coloring: options.coloring ?? "true" });
    this.planeCanvas = parent.firstElementChild as HTMLCanvasElement; // the plane puts its canvas first
    this.canvas = document.createElement("canvas");
    Object.assign(this.canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%", cursor: "grab", touchAction: "none" });
    this.planeCanvas.after(this.canvas); // right above the colors, under any cards
    this.ctx = this.canvas.getContext("2d")!;
    this.applyTheme();
    onThemeChange(() => { this.applyTheme(); this.requestDraw(); });
    attachPanZoom(this.canvas, {
      pan: (dx, dy) => { this.view.cx -= dx / this.view.s; this.view.cy += dy / this.view.s; this.sync(); },
      zoomAt: (px, py, f) => { this.zoomAt(px, py, f); this.nudge(); },
      hover: (px, py) => { const [x, y] = this.toWorld(px, py); this.options.onHover?.(this.plane.pointAt(x, y), x, y); },
      moving: (on) => { this.moving = on; this.plane.setMoving(on); if (!on) this.requestDraw(); },
    });
    new ResizeObserver(() => { this.measure(); this.requestDraw(); }).observe(this.canvas);
    this.measure();
    this.applyFills();
  }

  // --- Settings.

  get letters(): number { return this.L; }
  setLetters(L: number): void { this.L = Math.max(1, Math.min(this.curves.letters, L)); this.plane.setLetters(this.L); this.requestDraw(); this.changed(); }
  get fills(): boolean { return this.showFills; }
  setFills(on: boolean): void { this.showFills = on; this.applyFills(); this.requestDraw(); this.changed(); }
  get trust(): boolean { return this.showTrust; }
  setTrust(on: boolean): void { this.showTrust = on; this.requestDraw(); }
  get weight(): number { return this.weightScale; }
  setWeight(w: number): void { this.weightScale = w; this.requestDraw(); }
  setColoring(c: PlaneColoring): void { this.plane.setColoring(c); this.changed(); }
  /** The "blend" coloring's body colors and decay (viz/census-plane.ts). */
  setBlend(bodies: readonly [RGB, RGB, RGB], decay: number): void { this.plane.setBlend(bodies, decay); this.changed(); }
  get coloring(): PlaneColoring { return this.plane.coloring; }
  /** Whether the colors are still loading (a capture now may be coarse in places). */
  get busy(): boolean { return this.plane.busy || this.drawPending; }

  private applyTheme(): void {
    const t = currentTheme();
    this.ink = t.dark ? "#f2f0ea" : "#151513";
    this.paper = t.dark ? "#121211" : "#fbfaf6";
  }
  /** Without fills the plane's canvas is hidden and the strokes are drawn on paper. */
  private applyFills(): void {
    this.planeCanvas.style.visibility = this.showFills ? "visible" : "hidden";
  }

  // --- The view (shared with the plane underneath).

  toWorld(px: number, py: number): [number, number] { return [this.view.cx + (px - this.W / 2) / this.view.s, this.view.cy - (py - this.H / 2) / this.view.s]; }
  getView(): { cx: number; cy: number; s: number } { return { ...this.view }; }
  setView(v: { cx: number; cy: number; s: number }): void { Object.assign(this.view, v); this.sync(); }
  get scale(): number { return this.view.s; }
  fit([x0, y0, x1, y1]: readonly [number, number, number, number]): void {
    this.measure();
    this.setView({ cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, s: 0.95 * Math.min(this.W / (x1 - x0), this.H / (y1 - y0)) || 100 });
  }
  private zoomAt(px: number, py: number, f: number): void {
    const [x, y] = this.toWorld(px, py);
    this.view.s = Math.min(1e7, Math.max(1, this.view.s * f));
    this.view.cx = x - (px - this.W / 2) / this.view.s; this.view.cy = y + (py - this.H / 2) / this.view.s;
    this.sync();
  }
  private nudge(): void {
    this.moving = true; this.plane.setMoving(true);
    clearTimeout(this.movingTimer);
    this.movingTimer = window.setTimeout(() => { this.moving = false; this.plane.setMoving(false); this.requestDraw(); }, 160);
  }
  private sync(): void { this.plane.setView(this.view); this.requestDraw(); this.changed(); }
  private measure(): void { this.W = this.canvas.clientWidth; this.H = this.canvas.clientHeight; }
  private changed(): void { clearTimeout(this.changeTimer); this.changeTimer = window.setTimeout(() => this.options.onChange?.(), 180); }

  // --- Drawing.

  private requestDraw(): void {
    if (this.drawPending) return;
    this.drawPending = true;
    requestAnimationFrame(() => { this.drawPending = false; this.draw(); });
  }

  /**
   * The visible curves, mapped to the screen: per split letter, a list of polylines
   * (flat x, y lists in CSS px). Shared by the canvas drawing and the SVG export.
   */
  private visible(minPx: number, maxLetters: number): Map<number, Float64Array[]> {
    const { W, H } = this, s = this.view.s, x0 = this.view.cx - W / 2 / s, y1 = this.view.cy + H / 2 / s;
    const out = new Map<number, Float64Array[]>(), c = this.curves, q: [number, number] = [0, 0], q2: [number, number] = [0, 0];
    const margin = 4;
    for (const { perm, mirrored } of COPIES) {
      for (let i = 0, end = c.upTo[Math.min(maxLetters, c.letters)]!; i < end; i++) {
        const sp = c.split[i]!, kind = c.kind[i]!;
        if (kind === 1 && !this.showTrust) continue;
        // Cull by the image of the curve's bounding circle (center, and a point on it).
        unfoldFreeFall(c.cx[i]!, c.cy[i]!, perm, mirrored, q);
        unfoldFreeFall(c.cx[i]! + c.r[i]!, c.cy[i]!, perm, mirrored, q2);
        const R = Math.hypot(q2[0] - q[0], q2[1] - q[1]) * s, X = (q[0] - x0) * s, Y = (y1 - q[1]) * s;
        if (R < minPx || X < -R - margin || Y < -R - margin || X > W + R + margin || Y > H + R + margin) continue;
        const n = c.length[i]!, o = c.start[i]!, P = new Float64Array(2 * n);
        for (let k = 0; k < n; k++) {
          unfoldFreeFall(c.points[2 * (o + k)]!, c.points[2 * (o + k) + 1]!, perm, mirrored, q);
          P[2 * k] = (q[0] - x0) * s; P[2 * k + 1] = (y1 - q[1]) * s;
        }
        let list = out.get(sp);
        if (!list) { list = []; out.set(sp, list); }
        list.push(P);
      }
    }
    return out;
  }

  private draw(): void {
    this.measure();
    const { W, H, ctx } = this, dpr = devicePixelRatio || 1;
    if (this.canvas.width !== Math.round(W * dpr) || this.canvas.height !== Math.round(H * dpr)) { this.canvas.width = Math.round(W * dpr); this.canvas.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!this.showFills) { ctx.fillStyle = this.paper; ctx.fillRect(0, 0, W, H); }
    // While moving: only the coarser curves, and none under a couple of pixels.
    const curves = this.visible(this.moving ? 3 : 0.5, this.moving ? Math.min(this.L, 9) : this.L);
    ctx.strokeStyle = this.ink; ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (const [sp, list] of [...curves].sort((a, b) => b[0] - a[0])) {
      ctx.lineWidth = width(sp) * this.weightScale;
      ctx.beginPath();
      for (const P of list) { ctx.moveTo(P[0]!, P[1]!); for (let k = 2; k < P.length; k += 2) ctx.lineTo(P[k]!, P[k + 1]!); }
      ctx.stroke();
    }
  }

  /** The current view as an SVG: the colors (as an image, if shown) and every visible curve as a path. */
  svg(): string {
    const { W, H } = this, parts: string[] = [];
    parts.push(`<rect width="${W}" height="${H}" fill="${this.paper}"/>`);
    if (this.showFills) {
      parts.push(`<image href="${this.planeCanvas.toDataURL("image/png")}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="none"/>`);
    }
    const curves = this.visible(0.25, this.L);
    for (const [sp, list] of [...curves].sort((a, b) => b[0] - a[0])) {
      let d = "";
      for (const P of list) { d += `M${P[0]!.toFixed(2)} ${P[1]!.toFixed(2)}`; for (let k = 2; k < P.length; k += 2) d += `L${P[k]!.toFixed(2)} ${P[k + 1]!.toFixed(2)}`; }
      parts.push(`<path d="${d}" fill="none" stroke="${this.ink}" stroke-width="${(width(sp) * this.weightScale).toFixed(3)}" stroke-linecap="round" stroke-linejoin="round"/>`);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${parts.join("")}</svg>`;
  }
}
