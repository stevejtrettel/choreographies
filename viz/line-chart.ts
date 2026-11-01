// A small live line chart (SVG): one or more series y(x), appended to as they
// are computed. The x-axis grows to fit. The y-axis is logarithmic (spanning
// whole decades around the data) or linear (round ticks around the data, always
// including 0, so the sign of y is visible). Optional horizontal guides (e.g.
// thresholds) and vertical marks (e.g. an event time), both dashed and labeled.
// With labeled series there is a legend, each curve is labeled at its end, and
// hovering shows every series' value at the nearest x; one unlabeled series
// (the default) needs none of that.

const NS = "http://www.w3.org/2000/svg";
const MAX_POINTS = 4000; // per series; beyond this, every other point is dropped (the curve keeps its shape)

export interface LineChartSeries {
  /** Names the series in the legend, at the curve's end, and in the hover readout. */
  readonly label: string;
  /** A CSS color for its line, e.g. "var(--series-7)". Default var(--accent). */
  readonly color?: string;
}

export interface LineChartOptions {
  readonly scale: "log" | "linear";
  readonly xLabel: string;
  readonly yLabel: string;
  /** Smallest x-range shown, so the axis doesn't jump about at the start. */
  readonly minXSpan?: number;
  /** Horizontal reference lines (e.g. thresholds), always inside the y-range. */
  readonly guides?: readonly { readonly y: number; readonly label: string }[];
  /** Labeled series (push(x, y, k) adds to series k). Default: one unlabeled series. */
  readonly series?: readonly LineChartSeries[];
}

interface Series {
  readonly label: string | null;
  readonly color: string;
  xs: number[];
  ys: number[];
  readonly line: SVGPolylineElement;
  readonly dot: SVGCircleElement; // hover marker
  readonly end: SVGTextElement; //   the label at the curve's end
}

export class LineChart {
  private readonly svg: SVGSVGElement;
  private readonly grid: SVGGElement;
  private readonly hover: SVGGElement;
  private readonly hoverLine: SVGLineElement;
  private readonly hoverText: SVGTextElement;
  private readonly options: LineChartOptions;
  private readonly series: Series[];
  private marks: { x: number; label: string }[] = [];
  private dirty = true;
  private width = 1;
  private height = 1;
  private readonly margin = { left: 56, right: 16, top: 12, bottom: 34 };

  constructor(container: HTMLElement, options: LineChartOptions) {
    this.options = options;
    this.svg = document.createElementNS(NS, "svg");
    this.svg.classList.add("line-chart");
    this.svg.style.width = "100%";
    this.svg.style.height = "100%";
    container.append(this.svg);
    this.grid = this.el("g", { class: "lc-grid" });
    const lines = this.el("g", {});
    this.hover = this.el("g", { class: "lc-hover", visibility: "hidden" });
    this.hoverLine = this.el("line", { class: "lc-crosshair" }, this.hover);
    const defs = options.series ?? [{ label: "", color: "var(--accent)" }];
    this.series = defs.map((d) => {
      const color = d.color ?? "var(--accent)";
      const line = this.el("polyline", { class: "lc-line", fill: "none" }, lines);
      line.style.stroke = color;
      const dot = this.el("circle", { class: "lc-dot", r: "4" }, this.hover);
      dot.style.fill = color;
      const end = this.el("text", { class: "lc-end", "text-anchor": "end" }, lines);
      return { label: options.series === undefined ? null : d.label, color, xs: [], ys: [], line, dot, end };
    });
    this.hoverText = this.el("text", { class: "lc-readout" }, this.hover);
    this.svg.append(this.grid, lines, this.hover);
    this.svg.addEventListener("pointermove", (e) => this.onHover(e));
    this.svg.addEventListener("pointerleave", () => this.hover.setAttribute("visibility", "hidden"));
    new ResizeObserver(() => { this.dirty = true; this.render(); }).observe(container);
  }

  /** Remove all data and marks. */
  clear(): void {
    for (const s of this.series) { s.xs = []; s.ys = []; }
    this.marks = [];
    this.dirty = true;
  }

  /** Append a point to series k. Non-finite y is skipped, and on a log axis so is y ≤ 0. */
  push(x: number, y: number, k = 0): void {
    if (!Number.isFinite(y) || (this.log && !(y > 0))) return;
    const s = this.series[k]!;
    s.xs.push(x);
    s.ys.push(y);
    if (s.xs.length > MAX_POINTS) {
      s.xs = s.xs.filter((_, i) => i % 2 === 0);
      s.ys = s.ys.filter((_, i) => i % 2 === 0);
    }
    this.dirty = true;
  }

  /** A labeled vertical line at x (until clear()). */
  mark(x: number, label: string): void {
    this.marks.push({ x, label });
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
    for (const s of this.series) {
      const pts: string[] = [];
      for (let i = 0; i < s.xs.length; i++) pts.push(`${this.px(s.xs[i]!, xMax).toFixed(1)},${this.py(s.ys[i]!, lo, hi).toFixed(1)}`);
      s.line.setAttribute("points", pts.join(" "));
      // Direct label just above the curve's last point.
      const n = s.xs.length;
      s.end.textContent = s.label !== null && n > 0 ? s.label : "";
      if (n > 0) {
        s.end.setAttribute("x", String(this.px(s.xs[n - 1]!, xMax) - 4));
        s.end.setAttribute("y", String(Math.max(this.margin.top + 10, this.py(s.ys[n - 1]!, lo, hi) - 6)));
      }
    }
  }

  // --- internals ------------------------------------------------------------------

  private get log(): boolean {
    return this.options.scale === "log";
  }

  /** x from 0 to xMax; y from lo to hi (log: decades, so 10^lo to 10^hi). */
  private ranges(): { xMax: number; lo: number; hi: number } {
    let xMax = this.options.minXSpan ?? 1;
    for (const s of this.series) xMax = Math.max(xMax, s.xs.at(-1) ?? 0);
    for (const m of this.marks) xMax = Math.max(xMax, m.x);
    const guides = (this.options.guides ?? []).map((g) => g.y);
    const data = this.series.flatMap((s) => s.ys);
    if (this.log) {
      let lo = -16, hi = 0;
      const ys = [...data, ...guides.filter((y) => y > 0)];
      if (ys.length > 0) {
        lo = Math.floor(Math.log10(Math.min(...ys)));
        hi = Math.ceil(Math.log10(Math.max(...ys)));
        if (hi - lo < 2) { lo -= 1; hi += 1; }
      }
      return { xMax, lo, hi };
    }
    let lo = Math.min(0, ...data, ...guides), hi = Math.max(0, ...data, ...guides);
    if (hi - lo === 0) { lo -= 1; hi += 1; }
    const step = roundStep((hi - lo) / 4);
    return { xMax, lo: Math.floor(lo / step) * step, hi: Math.ceil(hi / step) * step };
  }

  private px(x: number, xMax: number): number {
    const { left, right } = this.margin;
    return left + (x / xMax) * (this.width - left - right);
  }

  private py(y: number, lo: number, hi: number): number {
    const { top, bottom } = this.margin;
    const v = this.log ? Math.log10(y) : y;
    return top + ((hi - v) / (hi - lo)) * (this.height - top - bottom);
  }

  private drawGrid(xMax: number, lo: number, hi: number): void {
    this.grid.replaceChildren();
    const { left, right, top, bottom } = this.margin, x0 = left, x1 = this.width - right, y0 = top, y1 = this.height - bottom;
    // Horizontal lines: at decades (log) or a round step (linear), thinned so labels don't crowd.
    const rows = Math.max(2, Math.floor((y1 - y0) / 22));
    const ticks: { y: number; label: string }[] = [];
    if (this.log) {
      const every = Math.max(1, Math.ceil((hi - lo) / rows));
      for (let d = lo; d <= hi; d += every) ticks.push({ y: 10 ** d, label: `1e${d}` });
    } else {
      const step = roundStep((hi - lo) / rows);
      for (let k = Math.ceil(lo / step); k * step <= hi + 1e-9 * step; k++) ticks.push({ y: k * step, label: String(Number((k * step).toPrecision(6))) });
    }
    for (const { y: v, label } of ticks) {
      const y = this.py(v, lo, hi);
      this.el("line", { x1: String(x0), x2: String(x1), y1: String(y), y2: String(y), class: v === 0 && !this.log ? "lc-axis" : "lc-gridline" }, this.grid);
      const t = this.el("text", { x: String(x0 - 6), y: String(y + 4), class: "lc-tick", "text-anchor": "end" }, this.grid);
      t.textContent = label;
    }
    for (const g of this.options.guides ?? []) {
      if (this.log && !(g.y > 0)) continue;
      const y = this.py(g.y, lo, hi);
      this.el("line", { x1: String(x0), x2: String(x1), y1: String(y), y2: String(y), class: "lc-guide" }, this.grid);
      const t = this.el("text", { x: String(x1 - 4), y: String(y - 4), class: "lc-guide-label", "text-anchor": "end" }, this.grid);
      t.textContent = g.label;
    }
    for (const m of this.marks) {
      const x = this.px(m.x, xMax);
      this.el("line", { x1: String(x), x2: String(x), y1: String(y0), y2: String(y1), class: "lc-guide" }, this.grid);
      // The label right of the line, or left of it near the right edge.
      const left = x > x1 - 90;
      const t = this.el("text", { x: String(left ? x - 4 : x + 4), y: String(y1 - 6), class: "lc-guide-label", "text-anchor": left ? "end" : "start" }, this.grid);
      t.textContent = m.label;
    }
    // x ticks at a round step.
    const step = roundStep(xMax / Math.max(2, Math.floor((x1 - x0) / 80)));
    for (let x = 0; x <= xMax + 1e-9; x += step) {
      const t = this.el("text", { x: String(this.px(x, xMax)), y: String(y1 + 16), class: "lc-tick", "text-anchor": "middle" }, this.grid);
      t.textContent = String(Number(x.toPrecision(6)));
    }
    this.el("line", { x1: String(x0), x2: String(x1), y1: String(y1), y2: String(y1), class: "lc-axis" }, this.grid);
    const xl = this.el("text", { x: String(x1), y: String(this.height - 4), class: "lc-label", "text-anchor": "end" }, this.grid);
    xl.textContent = this.options.xLabel;
    const yl = this.el("text", { x: String(x0 + 6), y: String(y0 + 12), class: "lc-label" }, this.grid);
    yl.textContent = this.options.yLabel;
    // Legend (labeled series only), top right: label, then a short line in the series' color.
    this.series.forEach((s, k) => {
      if (s.label === null) return;
      const y = y0 + 12 + 16 * k;
      const t = this.el("text", { x: String(x1 - 26), y: String(y + 4), class: "lc-label", "text-anchor": "end" }, this.grid);
      t.textContent = s.label;
      const swatch = this.el("line", { x1: String(x1 - 20), x2: String(x1 - 4), y1: String(y), y2: String(y), class: "lc-line" }, this.grid);
      swatch.style.stroke = s.color;
    });
  }

  private onHover(e: PointerEvent): void {
    if (this.series.every((s) => s.xs.length === 0)) return;
    const r = this.svg.getBoundingClientRect(), { xMax, lo, hi } = this.ranges();
    const { left, right } = this.margin;
    const x = ((e.clientX - r.left - left) / (this.width - left - right)) * xMax;
    const cx = this.px(x, xMax);
    this.hoverLine.setAttribute("x1", String(cx)); this.hoverLine.setAttribute("x2", String(cx));
    this.hoverLine.setAttribute("y1", String(this.margin.top)); this.hoverLine.setAttribute("y2", String(this.height - this.margin.bottom));
    // Each series' sample nearest to x (xs is increasing); one line of readout per series.
    const lines: string[] = [`${this.options.xLabel} = ${x.toFixed(3)}`];
    let topY = Infinity;
    for (const s of this.series) {
      if (s.xs.length === 0 || x > s.xs.at(-1)! + 0.02 * xMax) { s.dot.setAttribute("visibility", "hidden"); continue; }
      let a = 0, b = s.xs.length - 1;
      while (b - a > 1) { const m = (a + b) >> 1; if (s.xs[m]! < x) a = m; else b = m; }
      const i = Math.abs(s.xs[a]! - x) < Math.abs(s.xs[b]! - x) ? a : b, cy = this.py(s.ys[i]!, lo, hi);
      s.dot.setAttribute("cx", String(this.px(s.xs[i]!, xMax)));
      s.dot.setAttribute("cy", String(cy));
      s.dot.setAttribute("visibility", "visible");
      topY = Math.min(topY, cy);
      const value = this.log ? s.ys[i]!.toExponential(2) : s.ys[i]!.toPrecision(4);
      lines.push(s.label === null ? value : `${s.label}: ${value}`);
    }
    if (this.series.length === 1) lines.splice(0, 2, `${lines[0]}   ${lines[1] ?? ""}`); // one series: one line
    const flip = cx > this.width - 200, tx = flip ? cx - 8 : cx + 8;
    this.hoverText.setAttribute("text-anchor", flip ? "end" : "start");
    this.hoverText.replaceChildren();
    const y = Math.max(this.margin.top + 12, (Number.isFinite(topY) ? topY : this.margin.top) - 8 - 14 * (lines.length - 1));
    lines.forEach((text, k) => {
      const span = this.el("tspan", { x: String(tx), y: String(y + 14 * k) }, this.hoverText);
      span.textContent = text;
    });
    this.hover.setAttribute("visibility", "visible");
  }

  private el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string>, parent?: Element): SVGElementTagNameMap[K] {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    parent?.append(e);
    return e;
  }
}

/** The smallest of 1, 2, 5 × 10^k that is ≥ raw. */
function roundStep(raw: number): number {
  const mag = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
}
