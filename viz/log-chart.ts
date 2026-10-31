// A small live line chart with a logarithmic y-axis (SVG): one series y(x),
// appended to as it is computed. The x-axis grows to fit; the y-axis spans whole
// decades around the data. Hovering shows the value at the nearest x.

const NS = "http://www.w3.org/2000/svg";
const MAX_POINTS = 4000; // beyond this, every other point is dropped (the curve keeps its shape)

export interface LogChartOptions {
  readonly xLabel: string;
  readonly yLabel: string;
  /** Smallest x-range shown, so the axis doesn't jump about at the start. */
  readonly minXSpan?: number;
}

export class LogChart {
  private readonly svg: SVGSVGElement;
  private readonly grid: SVGGElement;
  private readonly line: SVGPolylineElement;
  private readonly hover: SVGGElement;
  private readonly hoverLine: SVGLineElement;
  private readonly hoverDot: SVGCircleElement;
  private readonly hoverText: SVGTextElement;
  private readonly options: LogChartOptions;
  private xs: number[] = [];
  private ys: number[] = [];
  private dirty = true;
  private width = 1;
  private height = 1;
  private readonly margin = { left: 56, right: 16, top: 12, bottom: 34 };

  constructor(container: HTMLElement, options: LogChartOptions) {
    this.options = options;
    this.svg = document.createElementNS(NS, "svg");
    this.svg.classList.add("log-chart");
    this.svg.style.width = "100%";
    this.svg.style.height = "100%";
    container.append(this.svg);
    this.grid = this.el("g", { class: "lc-grid" });
    this.line = this.el("polyline", { class: "lc-line", fill: "none" });
    this.hover = this.el("g", { class: "lc-hover", visibility: "hidden" });
    this.hoverLine = this.el("line", { class: "lc-crosshair" }, this.hover);
    this.hoverDot = this.el("circle", { class: "lc-dot", r: "4" }, this.hover);
    this.hoverText = this.el("text", { class: "lc-readout" }, this.hover);
    this.svg.append(this.grid, this.line, this.hover);
    this.svg.addEventListener("pointermove", (e) => this.onHover(e));
    this.svg.addEventListener("pointerleave", () => this.hover.setAttribute("visibility", "hidden"));
    new ResizeObserver(() => { this.dirty = true; this.render(); }).observe(container);
  }

  clear(): void {
    this.xs = [];
    this.ys = [];
    this.dirty = true;
  }

  /** Append a point; y ≤ 0 or non-finite values are skipped (no place on a log axis). */
  push(x: number, y: number): void {
    if (!(y > 0 && Number.isFinite(y))) return;
    this.xs.push(x);
    this.ys.push(y);
    if (this.xs.length > MAX_POINTS) {
      this.xs = this.xs.filter((_, i) => i % 2 === 0);
      this.ys = this.ys.filter((_, i) => i % 2 === 0);
    }
    this.dirty = true;
  }

  /** Redraw if anything changed (call once per animation frame). */
  render(): void {
    if (!this.dirty) return;
    this.dirty = false;
    const r = this.svg.getBoundingClientRect();
    this.width = Math.max(1, r.width);
    this.height = Math.max(1, r.height);
    const { xMax, lo, hi } = this.ranges();
    this.drawGrid(xMax, lo, hi);
    const pts: string[] = [];
    for (let i = 0; i < this.xs.length; i++) pts.push(`${this.px(this.xs[i]!, xMax).toFixed(1)},${this.py(this.ys[i]!, lo, hi).toFixed(1)}`);
    this.line.setAttribute("points", pts.join(" "));
  }

  // --- internals ------------------------------------------------------------------

  private ranges(): { xMax: number; lo: number; hi: number } {
    const xMax = Math.max(this.options.minXSpan ?? 1, this.xs.at(-1) ?? 0);
    let lo = -16, hi = 0;
    if (this.ys.length > 0) {
      lo = Math.floor(Math.log10(Math.min(...this.ys)));
      hi = Math.ceil(Math.log10(Math.max(...this.ys)));
      if (hi - lo < 2) { lo -= 1; hi += 1; }
    }
    return { xMax, lo, hi };
  }

  private px(x: number, xMax: number): number {
    const { left, right } = this.margin;
    return left + (x / xMax) * (this.width - left - right);
  }

  private py(y: number, lo: number, hi: number): number {
    const { top, bottom } = this.margin;
    return top + ((hi - Math.log10(y)) / (hi - lo)) * (this.height - top - bottom);
  }

  private drawGrid(xMax: number, lo: number, hi: number): void {
    this.grid.replaceChildren();
    const { left, right, top, bottom } = this.margin, x0 = left, x1 = this.width - right, y0 = top, y1 = this.height - bottom;
    // Horizontal lines at decades (thinned so labels don't crowd).
    const every = Math.max(1, Math.ceil((hi - lo) / Math.max(2, Math.floor((y1 - y0) / 22))));
    for (let d = lo; d <= hi; d += every) {
      const y = this.py(10 ** d, lo, hi);
      this.el("line", { x1: String(x0), x2: String(x1), y1: String(y), y2: String(y), class: "lc-gridline" }, this.grid);
      const t = this.el("text", { x: String(x0 - 6), y: String(y + 4), class: "lc-tick", "text-anchor": "end" }, this.grid);
      t.textContent = `1e${d}`;
    }
    // x ticks at a round step.
    const raw = xMax / Math.max(2, Math.floor((x1 - x0) / 80)), mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
    for (let x = 0; x <= xMax + 1e-9; x += step) {
      const t = this.el("text", { x: String(this.px(x, xMax)), y: String(y1 + 16), class: "lc-tick", "text-anchor": "middle" }, this.grid);
      t.textContent = String(Number(x.toPrecision(6)));
    }
    this.el("line", { x1: String(x0), x2: String(x1), y1: String(y1), y2: String(y1), class: "lc-axis" }, this.grid);
    const xl = this.el("text", { x: String(x1), y: String(this.height - 4), class: "lc-label", "text-anchor": "end" }, this.grid);
    xl.textContent = this.options.xLabel;
    const yl = this.el("text", { x: String(x0 + 6), y: String(y0 + 12), class: "lc-label" }, this.grid);
    yl.textContent = this.options.yLabel;
  }

  private onHover(e: PointerEvent): void {
    if (this.xs.length === 0) return;
    const r = this.svg.getBoundingClientRect(), { xMax, lo, hi } = this.ranges();
    const { left, right } = this.margin;
    const x = ((e.clientX - r.left - left) / (this.width - left - right)) * xMax;
    // Nearest sample in x (xs is increasing).
    let a = 0, b = this.xs.length - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (this.xs[m]! < x) a = m; else b = m; }
    const i = Math.abs(this.xs[a]! - x) < Math.abs(this.xs[b]! - x) ? a : b;
    const cx = this.px(this.xs[i]!, xMax), cy = this.py(this.ys[i]!, lo, hi);
    this.hoverLine.setAttribute("x1", String(cx)); this.hoverLine.setAttribute("x2", String(cx));
    this.hoverLine.setAttribute("y1", String(this.margin.top)); this.hoverLine.setAttribute("y2", String(this.height - this.margin.bottom));
    this.hoverDot.setAttribute("cx", String(cx)); this.hoverDot.setAttribute("cy", String(cy));
    const flip = cx > this.width - 170;
    this.hoverText.setAttribute("x", String(flip ? cx - 8 : cx + 8));
    this.hoverText.setAttribute("y", String(Math.max(this.margin.top + 12, cy - 8)));
    this.hoverText.setAttribute("text-anchor", flip ? "end" : "start");
    this.hoverText.textContent = `t = ${this.xs[i]!.toFixed(3)}   ${this.ys[i]!.toExponential(2)}`;
    this.hover.setAttribute("visibility", "visible");
  }

  private el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string>, parent?: Element): SVGElementTagNameMap[K] {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    parent?.append(e);
    return e;
  }
}
