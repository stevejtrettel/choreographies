// The syzygy census as a deep-zoom map (docs/plans/census-viewer.md). The tiles
// come from slop/census-tiles.ts (served at /census/ by vite.config.ts): 256 × 256
// PNGs whose pixels are codes, red·2^16 + green·2^8 + blue, with 0 for nothing, and
// otherwise bits 0–17 the word index + 1, bits 18–20 the refinement level, bits
// 21–23 the dataset. The map colors the codes itself, so changing the number of
// letters, the color mode or the highlight needs no new tiles.
//
// A CensusMap fills its parent with a canvas: drag to pan, scroll or pinch to zoom,
// double-click to zoom in. It reports hovers and clicks as CensusPoints; the page
// around it supplies the controls (slop/census-viewer, examples/syzygy-orbits).

import { CensusTiles, type Tile } from "./census-tiles.ts";
import { attachPanZoom } from "./pan-zoom.ts";
import { currentTheme, onThemeChange, type Theme } from "./theme.ts";

/** A rectangle of the census plane: x0, y0, x1, y1. */
export type Box = readonly [x0: number, y0: number, x1: number, y1: number];

export interface CensusDataset {
  readonly name: string;
  readonly window: Box;
  /** Spacing of the finest level. */
  readonly finest: number;
  readonly levels: number;
  /** The deepest zoom with tiles of this dataset. */
  readonly zoom: number;
  readonly starts: number;
}

export interface Census {
  /** The height of the triangle, √3/2: the side of the square that zoom 0 covers, from (0, 0) up. */
  readonly S: number;
  readonly tile: number;
  readonly maxZoom: number;
  readonly datasets: readonly CensusDataset[];
  /** Per word index: [word, reason index, starts]. */
  readonly words: readonly (readonly [string, number, number])[];
  readonly reasons: readonly string[];
  /** The length of the census's words. */
  readonly letters: number;
  readonly url: string;
  readonly tiles: ReadonlyMap<number, ReadonlySet<string>>;
}

/** Read a census's datasets, tile list and words (written by slop/census-tiles.ts). */
export async function loadCensus(url = "/census/"): Promise<Census> {
  const get = async <T>(f: string): Promise<T> => {
    const r = await fetch(url + f);
    if (!r.ok) throw new Error(`${url}${f}: ${r.status} (run node slop/census-tiles.ts survey:6 swirl:6)`);
    return (await r.json()) as T;
  };
  const [d, m, w] = await Promise.all([
    get<{ S: number; tile: number; maxZoom: number; datasets: CensusDataset[] }>("datasets.json"),
    get<Record<string, string[]>>("tiles.json"),
    get<{ reasons: string[]; words: [string, number, number][] }>("words.json"),
  ]);
  const tiles = new Map(Object.entries(m).map(([z, list]) => [Number(z), new Set(list)]));
  return { ...d, words: w.words, reasons: w.reasons, letters: 25, url, tiles };
}

/** The words' beginnings of one length: per word index its beginning's rank (−1 when the
 *  word is not trusted that far), the beginnings by rank (most starts first), and colors. */
export interface Beginnings {
  readonly of: Int32Array;
  readonly names: readonly string[];
  readonly colors: readonly RGB[];
}

/** What is under a point of the map. */
export interface CensusPoint {
  readonly x: number;
  readonly y: number;
  /** The start whose square holds (x, y). */
  readonly start: { readonly x: number; readonly y: number };
  readonly word: string;
  /** Why trust ended ("complete": it didn't, to all the census's letters). */
  readonly reason: string;
  readonly trusted: number;
  readonly level: number;
  readonly dataset: CensusDataset;
  /** The rank of its beginning at the current number of letters (−1: not trusted that far). */
  readonly beginning: number;
}

export type ColorMode = "words" | "level" | "source";
export type RGB = readonly [number, number, number];

/** How many letters of word i the census trusts: all of them for reason 0, "complete". */
export function trustedLength(census: Census, i: number): number {
  const [w, r] = census.words[i]!;
  return r === 0 ? census.letters : w.length;
}

const beginningsCache = new WeakMap<Census, Map<number, Beginnings>>();
/** The census words' beginnings of length L, ranked by how many starts share them (cached). */
export function beginningsOf(census: Census, L: number): Beginnings {
  let cache = beginningsCache.get(census);
  if (!cache) { cache = new Map(); beginningsCache.set(census, cache); }
  const cached = cache.get(L);
  if (cached) return cached;
  const index = new Map<string, number>(), weight: number[] = [], of = new Int32Array(census.words.length);
  census.words.forEach(([w, , n], i) => {
    if (trustedLength(census, i) < L) { of[i] = -1; return; }
    const key = w.slice(0, L);
    let g = index.get(key);
    if (g === undefined) { g = index.size; index.set(key, g); weight.push(0); }
    weight[g]! += n; of[i] = g;
  });
  const order = weight.map((_, g) => g).sort((a, b) => weight[b]! - weight[a]!);
  const rank = new Int32Array(weight.length);
  order.forEach((g, r) => { rank[g] = r; });
  const names: string[] = new Array<string>(weight.length);
  for (const [key, g] of index) names[rank[g]!] = key;
  for (let i = 0; i < of.length; i++) if (of[i]! >= 0) of[i] = rank[of[i]!]!;
  const B: Beginnings = { of, names, colors: names.map((_, r) => wordColor(r)) };
  cache.set(L, B);
  return B;
}

/**
 * The census point (x, y) read from tile code v (0: none) at the pixel centered at
 * (cx, cy); B gives its beginning's rank. The start is the level's lattice point whose
 * square holds the pixel's center: the tiles give a pixel the start whose square holds
 * its center, and when squares are smaller than pixels, rounding (x, y) itself could
 * land on a neighbor.
 */
export function censusPoint(census: Census, B: Beginnings, v: number, cx: number, cy: number, x: number, y: number): CensusPoint | null {
  if (v === 0) return null;
  const wi = (v & 0x3ffff) - 1, level = (v >>> 18) & 7, d = census.datasets[v >>> 21]!;
  const [word, r] = census.words[wi]!;
  const step = d.finest * 2 ** (d.levels - level);
  const start = { x: d.window[0] + Math.round((cx - d.window[0]) / step) * step, y: d.window[1] + Math.round((cy - d.window[1]) / step) * step };
  return { x, y, start, word, reason: census.reasons[r] ?? String(r), trusted: trustedLength(census, wi), level, dataset: d, beginning: B.of[wi]! };
}

export interface CensusMapOptions {
  readonly letters?: number;
  readonly onHover?: (p: CensusPoint | null, x: number, y: number) => void;
  readonly onClick?: (p: CensusPoint | null, x: number, y: number) => void;
  /** After the view moves or the coloring changes (debounced): e.g. to redo a legend. */
  readonly onChange?: () => void;
}

// --- Colors. Beginnings: OKLCH hues spaced by the golden angle, in order of how many starts share them.
function oklch(l: number, c: number, hDeg: number): RGB {
  const h = (hDeg * Math.PI) / 180, a = c * Math.cos(h), b = c * Math.sin(h);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3, m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3, s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_, -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_, -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_];
  const [r, g, bl] = lin.map((x) => { x = Math.min(1, Math.max(0, x)); return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)); }) as [number, number, number];
  return [r, g, bl];
}
export const wordColor = (k: number): RGB => oklch([0.62, 0.74, 0.5][k % 3]!, 0.15, (250 + k * 137.508) % 360);
const SOURCE: RGB[] = [oklch(0.72, 0.03, 250), oklch(0.68, 0.16, 50), oklch(0.62, 0.15, 150), oklch(0.6, 0.15, 300)];
const hex = (s: string): RGB => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) as unknown as RGB;
export const css = (c: RGB): string => `rgb(${c.join(",")})`;

export class CensusMap {
  readonly census: Census;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly options: CensusMapOptions;
  private L: number;
  private colorMode: ColorMode = "words";
  private pin = -1;
  private B: Beginnings;
  private readonly maxLevel: number;
  private surface: RGB = [0, 0, 0];
  private untrusted: RGB = [0, 0, 0];
  private styleVer = 0;
  private colorMemo = new Map<number, number>();
  private readonly store: CensusTiles;
  private readonly view = { cx: 0.25, cy: 0.43, s: 1 };
  private W = 0;
  private H = 0;
  private dpr = 1;
  private flight: ((now: number) => void) | null = null;
  private drawPending = false;
  private changeTimer = 0;
  private marker: { x: number; y: number } | null = null;
  private pendingFit: Box | null = null; // asked for before the canvas had a size
  private markerColor = "#000";

  constructor(parent: HTMLElement, census: Census, options: CensusMapOptions = {}) {
    this.census = census;
    this.options = options;
    this.L = Math.max(1, Math.min(census.letters, options.letters ?? 13));
    this.maxLevel = Math.max(...census.datasets.map((d) => d.levels));
    this.store = new CensusTiles(census, () => { this.requestDraw(); this.changed(); });
    this.canvas = document.createElement("canvas");
    this.canvas.className = "census-map";
    Object.assign(this.canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%", cursor: "grab", touchAction: "none" });
    parent.prepend(this.canvas); // under any cards the page floats over the map
    this.ctx = this.canvas.getContext("2d")!;
    this.applyTheme(currentTheme());
    onThemeChange((t) => { this.applyTheme(t); this.restyle(); });
    this.B = this.beginnings(this.L);
    this.listen();
    new ResizeObserver(() => {
      this.measure();
      if (this.pendingFit && this.W > 0) { const box = this.pendingFit; this.pendingFit = null; this.fit(box, false); }
      this.requestDraw(); this.changed();
    }).observe(this.canvas);
    this.measure();
    this.fit([0, 0, 0.5, census.S], false);
  }

  // --- Coloring.

  get letters(): number { return this.L; }
  setLetters(L: number): void {
    L = Math.max(1, Math.min(this.census.letters, L));
    if (L === this.L) return;
    // Keep highlighting the beginning that extends (or shortens) the highlighted one.
    const name = this.pin >= 0 ? this.B.names[this.pin] : undefined;
    this.L = L;
    this.B = this.beginnings(L);
    this.pin = name === undefined ? -1 : this.B.names.findIndex((n) => n.startsWith(name.slice(0, L)) || name.startsWith(n));
    this.restyle();
  }
  get mode(): ColorMode { return this.colorMode; }
  setMode(mode: ColorMode): void { this.colorMode = mode; this.restyle(); }
  /** The highlighted beginning (a rank at the current letters), or −1. */
  get pinned(): number { return this.pin; }
  setPinned(rank: number): void { this.pin = rank; this.restyle(); }
  /** The beginnings at the current number of letters. */
  get current(): Beginnings { return this.B; }
  get untrustedColor(): RGB { return this.untrusted; }
  levelColor(k: number): RGB { return oklch(0.9 - (0.6 * k) / this.maxLevel, 0.13, 255); }
  sourceColor(d: number): RGB { return SOURCE[d % SOURCE.length]!; }
  get levels(): number { return this.maxLevel; }

  trusted(i: number): number { return trustedLength(this.census, i); }
  beginnings(L: number): Beginnings { return beginningsOf(this.census, L); }

  private applyTheme(t: Theme): void {
    this.surface = hex(t.surface);
    this.untrusted = t.dark ? [64, 63, 60] : [226, 224, 218];
    this.markerColor = t.text;
  }
  private fade(c: RGB): RGB { return c.map((v, i) => Math.round(v + 0.82 * (this.surface[i]! - v))) as unknown as RGB; }

  /** Packed RGBA (little-endian) of a tile code, in the current coloring. */
  private colorOf(v: number): number {
    let c = this.colorMemo.get(v);
    if (c !== undefined) return c;
    if (v === 0) c = 0;
    else {
      const word = (v & 0x3ffff) - 1, level = (v >>> 18) & 7, ds = v >>> 21;
      let rgb: RGB;
      if (this.colorMode === "level") rgb = this.levelColor(level);
      else if (this.colorMode === "source") rgb = this.sourceColor(ds);
      else {
        const g = this.B.of[word]!;
        rgb = g >= 0 ? this.B.colors[g]! : this.untrusted;
        if (this.pin >= 0 && g !== this.pin) rgb = this.fade(rgb);
      }
      c = ((255 << 24) | (rgb[2] << 16) | (rgb[1] << 8) | rgb[0]) >>> 0;
    }
    this.colorMemo.set(v, c);
    return c;
  }
  private restyle(): void { this.styleVer++; this.colorMemo = new Map(); this.requestDraw(); this.changed(); }

  // --- Tiles (viz/census-tiles.ts), painted per coloring.

  private pixel(z: number): number { return this.store.pixel(z); }
  private exists(z: number, x: number, y: number): boolean { return this.store.exists(z, x, y); }
  private painted(t: Tile): OffscreenCanvas {
    t.painted ??= { canvas: new OffscreenCanvas(this.census.tile, this.census.tile), ver: -1 };
    const { canvas } = t.painted;
    if (t.painted.ver === this.styleVer) return canvas;
    const T = this.census.tile, img = new ImageData(T, T), out = new Uint32Array(img.data.buffer), codes = t.codes!;
    let last = -1, col = 0;
    for (let i = 0; i < codes.length; i++) { const v = codes[i]!; if (v !== last) { last = v; col = this.colorOf(v); } out[i] = col; }
    canvas.getContext("2d")!.putImageData(img, 0, 0);
    t.painted.ver = this.styleVer;
    return canvas;
  }

  // --- The view. Screen (CSS px) ↔ census coordinates.

  toWorld(px: number, py: number): [number, number] { return [this.view.cx + (px - this.W / 2) / this.view.s, this.view.cy - (py - this.H / 2) / this.view.s]; }
  toScreen(x: number, y: number): [number, number] { return [this.W / 2 + (x - this.view.cx) * this.view.s, this.H / 2 - (y - this.view.cy) * this.view.s]; }
  /** The first zoom whose pixels are at most a device pixel; drawn smaller with smoothing, so overviews stay sharp. */
  get zoom(): number { return Math.max(0, Math.min(this.census.maxZoom, Math.ceil(Math.log2(this.view.s * this.dpr * this.pixel(0)) - 0.2))); }
  /** Screen pixels per unit. */
  get scale(): number { return this.view.s; }
  getView(): { cx: number; cy: number; s: number } { return { ...this.view }; }
  setView(v: { cx: number; cy: number; s: number }): void { Object.assign(this.view, v); this.clampView(); this.flight = null; this.requestDraw(); this.changed(); }
  private measure(): void {
    this.dpr = devicePixelRatio || 1;
    this.W = this.canvas.clientWidth; this.H = this.canvas.clientHeight;
  }
  private clampView(): void {
    const sMin = 0.5 * Math.min(this.W / 0.5, this.H / this.census.S), sMax = 24 / (this.dpr * this.pixel(this.census.maxZoom));
    this.view.s = Math.min(sMax, Math.max(sMin, this.view.s));
  }
  /** Show a window (x0, y0, x1, y1), flying there unless `animate` is false. */
  fit(box: Box, animate = true): void {
    if (this.W === 0) { this.pendingFit = box; return; }
    const [x0, y0, x1, y1] = box, s = 0.92 * Math.min(this.W / (x1 - x0), this.H / (y1 - y0));
    const to = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, s: s > 0 ? s : 1 };
    if (!animate) { this.setView(to); return; }
    const from = { ...this.view }, t0 = performance.now(), dur = 700;
    this.flight = (now) => {
      const u = Math.min(1, (now - t0) / dur), e = u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2;
      this.view.s = Math.exp(Math.log(from.s) + e * (Math.log(to.s) - Math.log(from.s)));
      this.view.cx = from.cx + e * (to.cx - from.cx); this.view.cy = from.cy + e * (to.cy - from.cy);
      if (u >= 1) { this.flight = null; this.changed(); }
    };
    this.requestDraw();
  }
  zoomAt(px: number, py: number, f: number): void {
    const [x, y] = this.toWorld(px, py);
    this.view.s *= f; this.clampView();
    this.view.cx = x - (px - this.W / 2) / this.view.s; this.view.cy = y + (py - this.H / 2) / this.view.s;
    this.flight = null; this.requestDraw(); this.changed();
  }
  /** A ring drawn at (x, y), e.g. the start being shown elsewhere; null removes it. */
  setMarker(p: { x: number; y: number } | null): void { this.marker = p; this.requestDraw(); }

  // --- Drawing.

  private requestDraw(): void {
    if (this.drawPending) return;
    this.drawPending = true;
    requestAnimationFrame((now) => this.draw(now));
  }
  private changed(): void {
    clearTimeout(this.changeTimer);
    this.changeTimer = window.setTimeout(() => this.options.onChange?.(), 180);
  }
  private draw(now: number): void {
    this.drawPending = false;
    if (this.flight) { this.flight(now); this.requestDraw(); }
    this.store.frame++;
    this.measure();
    const { ctx, W, H, dpr } = this;
    if (this.canvas.width !== Math.round(W * dpr) || this.canvas.height !== Math.round(H * dpr)) { this.canvas.width = Math.round(W * dpr); this.canvas.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const z = this.zoom, side = this.census.tile * this.pixel(z), n = 2 ** z, S = this.census.S;
    const [x0, y1] = this.toWorld(0, 0), [x1, y0] = this.toWorld(W, H);
    const tx0 = Math.max(0, Math.floor(x0 / side)), tx1 = Math.min(n - 1, Math.floor(x1 / side));
    const ty0 = Math.max(0, Math.floor((S - y1) / side)), ty1 = Math.min(n - 1, Math.floor((S - y0) / side));
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) this.drawTile(z, tx, ty);
    if (this.marker) {
      const [mx, my] = this.toScreen(this.marker.x, this.marker.y);
      ctx.lineWidth = 2;
      ctx.strokeStyle = this.markerColor; ctx.beginPath(); ctx.arc(mx, my, 7, 0, 2 * Math.PI); ctx.stroke();
      ctx.strokeStyle = css(this.surface); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(mx, my, 9.5, 0, 2 * Math.PI); ctx.stroke();
    }
    this.store.pump();
  }
  /** Draw the screen square of tile (z, tx, ty) from the deepest loaded tile that covers it. */
  private drawTile(z: number, tx: number, ty: number): void {
    const T = this.census.tile;
    let deepest = -1;
    for (let zz = z; zz >= 0; zz--) if (this.exists(zz, tx >> (z - zz), ty >> (z - zz))) { deepest = zz; break; }
    for (let zz = deepest; zz >= 0; zz--) {
      const sh = z - zz, ax = tx >> sh, ay = ty >> sh;
      if (!this.exists(zz, ax, ay)) continue;
      const t = zz === deepest ? this.store.want(zz, ax, ay) : this.store.get(zz, ax, ay);
      if (!t || t.state !== "ready") continue;
      t.used = this.store.frame;
      const sub = T / 2 ** sh, sx = (tx - (ax << sh)) * sub, sy = (ty - (ay << sh)) * sub;
      const side = T * this.pixel(z), [px, py] = this.toScreen(tx * side, this.census.S - ty * side), size = side * this.view.s;
      // Edges snapped to device pixels, so neighboring tiles meet exactly (no faint seams).
      const snap = (v: number) => Math.round(v * this.dpr) / this.dpr;
      const X0 = snap(px), Y0 = snap(py), X1 = snap(px + size), Y1 = snap(py + size);
      this.ctx.imageSmoothingEnabled = (size * this.dpr) / sub < 1;
      this.ctx.drawImage(this.painted(t), sx, sy, sub, sub, X0, Y0, X1 - X0, Y1 - Y0);
      return;
    }
  }

  // --- Reading the map.

  /** What is at (x, y), or null if no start covers it (or its tile isn't loaded). */
  pointAt(x: number, y: number): CensusPoint | null {
    const { v, cx, cy } = this.store.codeAt(x, y, this.zoom);
    return this.decode(v, cx, cy, x, y);
  }
  /**
   * The census start at exactly (x, y), if the map data has it: read from the finest
   * tile there, fetched if need be. Null for any other point, and for a start whose
   * square is smaller than that tile's pixels (the tiles keep only one start per pixel).
   */
  async startAt(x: number, y: number): Promise<CensusPoint | null> {
    const T = this.census.tile, S = this.census.S;
    for (let z = this.census.maxZoom; z >= 0; z--) {
      const p = this.pixel(z), tx = Math.floor(x / (T * p)), ty = Math.floor((S - y) / (T * p));
      if (!this.exists(z, tx, ty)) continue;
      const t = await this.store.ensure(z, tx, ty);
      if (t.state !== "ready") return null;
      const c = Math.floor(x / p) - tx * T, r = Math.floor((S - y) / p) - ty * T;
      const point = this.decode(t.codes![r * T + c]!, (tx * T + c + 0.5) * p, S - (ty * T + r + 0.5) * p, x, y);
      return point !== null && Math.hypot(point.start.x - x, point.start.y - y) < 1e-12 ? point : null;
    }
    return null;
  }
  /** The point (x, y) read from tile code v at the pixel centered at (cx, cy). */
  private decode(v: number, cx: number, cy: number, x: number, y: number): CensusPoint | null {
    return censusPoint(this.census, this.B, v, cx, cy, x, y);
  }
  /** Pixels per beginning rank (−1: not trusted that far) in view, from the tiles drawn, every other pixel. */
  countInView(): { counts: Map<number, number>; total: number } {
    const counts = new Map<number, number>(), T = this.census.tile, S = this.census.S, z = this.zoom, p = this.pixel(z);
    const [x0, y1] = this.toWorld(0, 0), [x1, y0] = this.toWorld(this.W, this.H);
    let total = 0;
    for (const t of this.store.values()) {
      if (t.state !== "ready" || t.z !== z) continue;
      for (let r = 0; r < T; r += 2) {
        const y = S - (t.y * T + r + 0.5) * p;
        if (y < y0 || y > y1) continue;
        for (let c = 0; c < T; c += 2) {
          const x = (t.x * T + c + 0.5) * p;
          if (x < x0 || x > x1) continue;
          const v = t.codes![r * T + c]!;
          if (v === 0) continue;
          const g = this.B.of[(v & 0x3ffff) - 1]!;
          total++; counts.set(g, (counts.get(g) ?? 0) + 1);
        }
      }
    }
    return { counts, total };
  }

  // --- Pan, zoom, pinch, hover, click (viz/pan-zoom.ts).

  private listen(): void {
    attachPanZoom(this.canvas, {
      pan: (dx, dy) => { this.view.cx -= dx / this.view.s; this.view.cy += dy / this.view.s; this.flight = null; this.requestDraw(); this.changed(); },
      zoomAt: (px, py, f) => this.zoomAt(px, py, f),
      hover: (px, py) => { const [x, y] = this.toWorld(px, py); this.options.onHover?.(this.pointAt(x, y), x, y); },
      click: (px, py) => { const [x, y] = this.toWorld(px, py); this.options.onClick?.(this.pointAt(x, y), x, y); },
    });
  }
}
