// The syzygy coloring of the whole plane (docs/plans/plane-coloring.md). Every point z,
// as body 3's start (bodies 1, 2 at (∓1/2, 0)), is folded into the census triangle
// (src/ics/free-fall-symmetry.ts); its census word there, relabeled back, is its own
// word. Colored by viz/census-coloring.ts (true words, census words, or a blend of the
// bodies' colors). Optionally outlines the 12 copies.
//
// Drawn pixel by pixel on the CPU: each sample is folded, and read from the census
// tile whose pixels are about as fine as the fold makes the screen's pixels there
// (the folded distance to the previous sample). Redrawn when the view changes or a
// tile arrives; at a third of the resolution while dragging.

import { foldFreeFall, unfoldWord, type Fold } from "../src/ics/free-fall-symmetry.ts";
import { censusPoint, type Box, type Census, type CensusPoint, type RGB } from "./census-map.ts";
import { CensusColoring, hex, pack, permIndex, type PlaneColoring } from "./census-coloring.ts";
import { attachPanZoom } from "./pan-zoom.ts";
import { currentTheme, onThemeChange, type Theme } from "./theme.ts";

export type { PlaneColoring } from "./census-coloring.ts";

/** What is at a point of the plane. */
export interface PlanePoint {
  readonly x: number;
  readonly y: number;
  /** The folded point and the relabeling. */
  readonly fold: Readonly<Fold>;
  /** The census at the folded point (its word in the folded start's labels). */
  readonly census: CensusPoint;
  /** The word at (x, y): the census word relabeled back. */
  readonly word: string;
  /** Its color. */
  readonly color: RGB;
}

export interface CensusPlaneOptions {
  readonly letters?: number;
  readonly coloring?: PlaneColoring;
  readonly outlines?: boolean;
  readonly onHover?: (p: PlanePoint | null, x: number, y: number) => void;
  readonly onClick?: (p: PlanePoint | null, x: number, y: number) => void;
  /** After the view or the coloring changes (debounced). */
  readonly onChange?: () => void;
}

/** The size, in the triangle, of a pixel of side d at plane point (x, y) folded to f: by folding a neighbor. */
function foldedSize(x: number, y: number, d: number, f: Readonly<Fold>, g: Fold): number {
  foldFreeFall(x + d, y, g);
  return g.perm[0] === f.perm[0] && g.perm[1] === f.perm[1] && g.mirrored === f.mirrored ? Math.hypot(g.x - f.x, g.y - f.y) : d;
}

export class CensusPlane {
  readonly census: Census;
  readonly colors: CensusColoring;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly options: CensusPlaneOptions;
  private showOutlines: boolean;
  private line = 0;
  private readonly view = { cx: 0, cy: 0, s: 100 };
  private W = 0;
  private H = 0;
  private moving = false;
  private movingTimer = 0;
  private drawPending = false;
  private changeTimer = 0;
  private image: { data: ImageData; canvas: OffscreenCanvas } | null = null;
  private readonly f: Fold = { x: 0, y: 0, perm: [0, 1, 2], mirrored: false };
  private readonly g: Fold = { x: 0, y: 0, perm: [0, 1, 2], mirrored: false };

  constructor(parent: HTMLElement, census: Census, options: CensusPlaneOptions = {}) {
    this.census = census;
    this.options = options;
    this.showOutlines = options.outlines ?? false;
    this.colors = new CensusColoring(census, currentTheme(), () => this.requestDraw(), options);
    this.canvas = document.createElement("canvas");
    Object.assign(this.canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%", cursor: "grab", touchAction: "none" });
    parent.prepend(this.canvas);
    this.ctx = this.canvas.getContext("2d")!;
    this.applyTheme(currentTheme());
    onThemeChange((t) => { this.applyTheme(t); this.colors.applyTheme(t); this.restyle(); });
    attachPanZoom(this.canvas, {
      pan: (dx, dy) => { this.view.cx -= dx / this.view.s; this.view.cy += dy / this.view.s; this.requestDraw(); this.changed(); },
      zoomAt: (px, py, f) => { this.zoomAt(px, py, f); this.nudge(); },
      hover: (px, py) => { const [x, y] = this.toWorld(px, py); this.options.onHover?.(this.pointAt(x, y), x, y); },
      click: (px, py) => { const [x, y] = this.toWorld(px, py); this.options.onClick?.(this.pointAt(x, y), x, y); },
      moving: (on) => { this.moving = on; if (!on) this.requestDraw(); },
    });
    new ResizeObserver(() => { this.measure(); this.requestDraw(); this.changed(); }).observe(this.canvas);
    this.measure();
  }

  // --- Coloring (viz/census-coloring.ts).

  get letters(): number { return this.colors.letters; }
  setLetters(L: number): void { if (this.colors.setLetters(L)) this.restyle(); }
  get coloring(): PlaneColoring { return this.colors.coloring; }
  setColoring(c: PlaneColoring): void { if (this.colors.setColoring(c)) this.restyle(); }
  /** The "blend" coloring: a color per body (1, 2, 3), and how much each next letter weighs relative to the one before. */
  setBlend(bodies: readonly [RGB, RGB, RGB], decay: number): void { if (this.colors.setBlend(bodies, decay)) this.restyle(); }
  get outlines(): boolean { return this.showOutlines; }
  setOutlines(on: boolean): void { this.showOutlines = on; this.requestDraw(); }
  get untrustedColor(): RGB { return this.colors.untrustedColor; }
  /** Whether tiles are still loading (the picture may be coarse in places until they arrive). */
  get busy(): boolean { return this.colors.busy || this.drawPending; }

  private applyTheme(t: Theme): void { this.line = pack(hex(t.text), 150); }
  private restyle(): void { this.requestDraw(); this.changed(); }

  // --- The view.

  toWorld(px: number, py: number): [number, number] { return [this.view.cx + (px - this.W / 2) / this.view.s, this.view.cy - (py - this.H / 2) / this.view.s]; }
  getView(): { cx: number; cy: number; s: number } { return { ...this.view }; }
  setView(v: { cx: number; cy: number; s: number }): void { Object.assign(this.view, v); this.requestDraw(); this.changed(); }
  /** Screen pixels per unit. */
  get scale(): number { return this.view.s; }
  fit([x0, y0, x1, y1]: Box): void {
    this.measure();
    this.setView({ cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, s: 0.95 * Math.min(this.W / (x1 - x0), this.H / (y1 - y0)) || 100 });
  }
  zoomAt(px: number, py: number, f: number): void {
    const [x, y] = this.toWorld(px, py);
    this.view.s = Math.min(1e7, Math.max(1, this.view.s * f));
    this.view.cx = x - (px - this.W / 2) / this.view.s; this.view.cy = y + (py - this.H / 2) / this.view.s;
    this.requestDraw(); this.changed();
  }
  /** Zooming by wheel has no end event: draw coarse until it pauses. */
  private nudge(): void {
    this.moving = true;
    clearTimeout(this.movingTimer);
    this.movingTimer = window.setTimeout(() => { this.moving = false; this.requestDraw(); }, 160);
  }
  /** Draw coarse (true) while the view is being moved by something else, e.g. a layer above. */
  setMoving(on: boolean): void { this.moving = on; if (!on) this.requestDraw(); }
  private measure(): void { this.W = this.canvas.clientWidth; this.H = this.canvas.clientHeight; }

  // --- Drawing.

  private requestDraw(): void {
    if (this.drawPending) return;
    this.drawPending = true;
    requestAnimationFrame(() => { this.drawPending = false; this.draw(); });
  }
  private changed(): void {
    clearTimeout(this.changeTimer);
    this.changeTimer = window.setTimeout(() => this.options.onChange?.(), 180);
  }

  private draw(): void {
    this.measure();
    const { W, H } = this;
    if (W === 0 || H === 0) return;
    const step = this.moving ? 3 : 1, cols = Math.ceil(W / step), rows = Math.ceil(H / step);
    if (!this.image || this.image.data.width !== cols || this.image.data.height !== rows) this.image = { data: new ImageData(cols, rows), canvas: new OffscreenCanvas(cols, rows) };
    const out = new Uint32Array(this.image.data.data.buffer), f = this.f, g = this.g, colors = this.colors;
    const s = this.view.s, x0 = this.view.cx - W / 2 / s, y0 = this.view.cy + H / 2 / s, d = step / s;
    colors.beginFrame();
    for (let r = 0; r < rows; r++) {
      const y = y0 - (r + 0.5) * d;
      let px = 0, py = 0, pk = -1, size = 0;
      for (let c = 0; c < cols; c++) {
        const x = x0 + (c + 0.5) * d;
        foldFreeFall(x, y, f);
        // The size of this sample's pixel, folded: from the previous sample if it is in
        // the same copy, else by folding a neighbor.
        const k = permIndex(f.perm) * 2 + (f.mirrored ? 1 : 0);
        size = k === pk ? Math.hypot(f.x - px, f.y - py) : foldedSize(x, y, d, f, g);
        px = f.x; py = f.y; pk = k;
        let col = colors.colorAt(f, size);
        if (this.showOutlines) {
          const edge = Math.min(f.x, f.y, Math.abs(1 - Math.hypot(f.x + 0.5, f.y)));
          if (edge < 0.7 * size) col = this.line;
        }
        out[r * cols + c] = col;
      }
    }
    colors.endFrame();
    const { data, canvas } = this.image;
    canvas.getContext("2d")!.putImageData(data, 0, 0);
    const dpr = devicePixelRatio || 1;
    if (this.canvas.width !== Math.round(W * dpr) || this.canvas.height !== Math.round(H * dpr)) { this.canvas.width = Math.round(W * dpr); this.canvas.height = Math.round(H * dpr); }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.clearRect(0, 0, W, H);
    this.ctx.imageSmoothingEnabled = false;
    this.ctx.drawImage(canvas, 0, 0, cols, rows, 0, 0, cols * step, rows * step);
  }

  // --- Reading the plane.

  /** What is at (x, y): its folded point, census word and own word, or null if no start covers it. */
  pointAt(x: number, y: number): PlanePoint | null {
    const f = foldFreeFall(x, y), size = foldedSize(x, y, 1 / this.view.s, f, { x: 0, y: 0, perm: [0, 1, 2], mirrored: false });
    const { v, cx, cy } = this.colors.codeAt(f.x, f.y, this.colors.zoomFor(size));
    const census = censusPoint(this.census, this.colors.beginnings, v, cx, cy, f.x, f.y);
    if (census === null) return null;
    return { x, y, fold: { x: f.x, y: f.y, perm: [...f.perm], mirrored: f.mirrored }, census, word: unfoldWord(census.word, f.perm), color: this.colors.colorOf((v & 0x3ffff) - 1, permIndex(f.perm)) };
  }
}
