// The section panel (NOTES.md §5, §6): a main torus, its neighbors' tori faintly, and the live
// map iterates on top (newest in orange). 2D: two of (ẋ₂, ẏ₂, ẋ₃, ẏ₃), pan/zoom. 3D: three of them,
// the main torus colored by the fourth, rotatable.
// Points are kept in raw section coordinates inside one group; fitting to a torus moves that
// group's scale and offset, eased over a few frames, so the view glides from torus to torus.

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { look } from "./look.ts";

export const COORDS = ["ẋ₂", "ẏ₂", "ẋ₃", "ẏ₃"];
export const PAIRS: { pair: [number, number]; label: string }[] = [
  { pair: [2, 3], label: "body 3 (ẋ₃, ẏ₃)" }, { pair: [0, 1], label: "body 2 (ẋ₂, ẏ₂)" },
  { pair: [0, 2], label: "(ẋ₂, ẋ₃)" }, { pair: [1, 3], label: "(ẏ₂, ẏ₃)" }, { pair: [0, 3], label: "(ẋ₂, ẏ₃)" }, { pair: [1, 2], label: "(ẏ₂, ẋ₃)" },
];
const VIRIDIS = ["#440154", "#472d7b", "#3b528b", "#2c728e", "#21918c", "#28ae80", "#5ec962", "#addc30", "#fde725"].map((h) => new THREE.Color(h));
export const VIRIDIS_CSS = `linear-gradient(to right, ${VIRIDIS.map((c) => "#" + c.getHexString()).join(",")})`;
const ramp = (t: number, out: THREE.Color) => {
  const u = Math.min(1, Math.max(0, t)) * (VIRIDIS.length - 1), i = Math.min(VIRIDIS.length - 2, Math.floor(u));
  return out.copy(VIRIDIS[i]!).lerp(VIRIDIS[i + 1]!, u - i);
};
const MAX_LIVE = 6000;
const EASE = 0.25; // fraction of the way to the target fit per frame

type Range = [number, number];

export class SectionView {
  mode: "2d" | "3d" = "2d";
  axes: [number, number, number] = [0, 1, 2]; // 3D; color is the fourth
  pair = 0; // 2D: index into PAIRS
  /** Refit to each new torus (true) or keep the frame fixed, so tori can be compared as they change. */
  autoFit = false;
  private fitted = false; // the first torus is always fitted, so the view starts somewhere useful
  private torus = new Float32Array(0);
  private neighbors: Float32Array[] = [];
  private live: number[][] = [];
  private R: Range[] = COORDS.map(() => [0, 1]); // fit target, per coordinate
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly persp = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
  private readonly ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  private readonly c3: OrbitControls;
  private readonly c2: OrbitControls;
  private readonly data = new THREE.Group(); // raw coordinates; its transform is the fit
  private readonly frameBox = new THREE.Group();
  private torusPts: THREE.Points | null = null;
  private neighborPts: THREE.Points | null = null;
  private readonly livePts: THREE.Points;
  private landedAt = -Infinity; // when the newest live point arrived (ms)
  private readonly newest: THREE.Points;
  private labels: { el: HTMLElement; at: THREE.Vector3 }[] = [];
  private readonly ticks: HTMLElement[] = []; // 2D: numbers along the frame's bottom and left edges
  private readonly gridlines: HTMLElement[] = []; // 2D: faint lines across the frame at the ticks
  private readonly tickmarks: HTMLElement[] = []; // 2D: short marks outside the frame

  constructor(private readonly wrap: HTMLElement, canvas: HTMLCanvasElement, private readonly ui: { lx: HTMLElement; ly: HTMLElement; lz: HTMLElement; legend: HTMLElement; legendName: HTMLElement; lo: HTMLElement; hi: HTMLElement }) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(devicePixelRatio);
    this.scene.background = new THREE.Color(look().paper);
    this.persp.position.set(3.2, 2.4, 4.2);
    this.c3 = new OrbitControls(this.persp, canvas); this.c3.enableDamping = true;
    this.c2 = new OrbitControls(this.ortho, canvas); this.c2.enableRotate = false; this.c2.screenSpacePanning = true;
    this.scene.add(this.data, this.frameBox);
    const points = (n: number, size: number, color: string) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(3 * n), 3));
      const p = new THREE.Points(g, new THREE.PointsMaterial({ size, sizeAttenuation: false, color, depthTest: false }));
      p.frustumCulled = false;
      return p;
    };
    this.livePts = points(MAX_LIVE, 4, "#ffffff"); // colored per point: the live color, fading with age
    this.livePts.geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(3 * MAX_LIVE), 3));
    (this.livePts.material as THREE.PointsMaterial).vertexColors = true;
    this.newest = points(1, 11, look().now);
    (this.newest.material as THREE.PointsMaterial).transparent = true;
    this.livePts.renderOrder = 2; this.newest.renderOrder = 3;
    this.data.add(this.livePts, this.newest);
    new ResizeObserver(() => this.resize()).observe(wrap);
    this.resize();
    const frame = () => { this.render(); requestAnimationFrame(frame); };
    requestAnimationFrame(frame);
  }

  /** The main torus (null: none yet). Fits to it when `refit`, with auto-fit on, or the first time. */
  setTorus(points: Float32Array | null, refit = false): void {
    this.torus = points ?? new Float32Array(0);
    const first = !this.fitted && this.torus.length > 0;
    if (this.autoFit || refit || first) { this.fit(); this.fitted = this.torus.length > 0; }
    this.rebuild();
    if (first) this.snap(); // no glide in from the meaningless default frame
  }
  /** Fit the frame to the current torus now (also resets zoom and pan). */
  fitNow(): void { this.fit(); this.rebuild(); this.c2.reset(); this.c3.reset(); }
  /** Neighbors' tori, drawn faintly; they don't affect the fit. */
  setNeighbors(list: Float32Array[]): void { this.neighbors = list; this.rebuildNeighbors(); }
  /** Live map iterates. */
  clearLive(): void { this.live = []; this.placeLive(); }
  setLiveVisible(on: boolean): void { this.livePts.visible = on; this.newest.visible = on && this.live.length > 0; }
  addLive(p: number[]): void {
    this.live.push(p);
    this.landedAt = performance.now(); // the newest point "lands": see render()
    if (this.autoFit && !this.torus.length && COORDS.some((_, i) => p[i]! < this.R[i]![0] || p[i]! > this.R[i]![1])) this.fit();
    this.placeLive();
  }
  setView(): void { this.rebuild(); this.rebuildNeighbors(); this.snap(); }
  /** Redraw in the current look (after a light/dark switch). */
  restyle(): void {
    const L = look();
    (this.scene.background as THREE.Color).set(L.paper);
    (this.newest.material as THREE.PointsMaterial).color.set(L.now);
    this.rebuild(); this.rebuildNeighbors(); // rebuild re-places (and recolors) the live points
  }

  // --- geometry in raw coordinates --------------------------------------------------------------

  private dims(): [number, number, number] { return this.mode === "3d" ? this.axes : [...PAIRS[this.pair]!.pair, -1] as [number, number, number]; }
  private colorAxis(): number { return [0, 1, 2, 3].find((i) => !this.axes.includes(i))!; }
  private toPositions(src: ArrayLike<number>, n: number, out: Float32Array, from = 0): void {
    const [a, b, c] = this.dims();
    for (let k = 0; k < n; k++) { const o = 4 * (from + k); out[3 * k] = src[o + a]!; out[3 * k + 1] = src[o + b]!; out[3 * k + 2] = c >= 0 ? src[o + c]! : 0; }
  }

  private fit(): void {
    const r: Range[] = COORDS.map(() => [Infinity, -Infinity]);
    const take = (p: ArrayLike<number>, o: number) => { for (let i = 0; i < 4; i++) { r[i]![0] = Math.min(r[i]![0], p[o + i]!); r[i]![1] = Math.max(r[i]![1], p[o + i]!); } };
    if (this.torus.length) for (let k = 0; k < this.torus.length; k += 4) take(this.torus, k);
    else for (const p of this.live) take(p, 0);
    if (!(r[0]![1] >= r[0]![0])) return;
    this.R = r.map(([lo, hi]) => { const pad = 0.06 * (hi - lo || 1e-4); return [lo - pad, hi + pad]; });
  }

  private rebuild(): void {
    if (this.torusPts) { this.data.remove(this.torusPts); this.torusPts.geometry.dispose(); this.torusPts = null; }
    const is3 = this.mode === "3d", n = this.torus.length / 4, ac = this.colorAxis();
    if (n) {
      const pos = new Float32Array(3 * n), rgb = new Float32Array(3 * n), col = new THREE.Color(), grey = new THREE.Color(look().torus); // 2D: one ink for the torus
      this.toPositions(this.torus, n, pos);
      const [lo, hi] = this.R[ac]!;
      for (let k = 0; k < n; k++) {
        const c = is3 ? ramp((this.torus[4 * k + ac]! - lo) / (hi - lo), col) : grey;
        rgb[3 * k] = c.r; rgb[3 * k + 1] = c.g; rgb[3 * k + 2] = c.b;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
      // 2D: translucent points, so dense parts of the torus build up tone (paper: like print).
      // Night: additive, so overlapping points add light and dense parts of the torus glow.
      const glow = !is3 && look().name === "night";
      this.torusPts = new THREE.Points(g, new THREE.PointsMaterial({ size: is3 ? 2.2 : 2, sizeAttenuation: false, vertexColors: true, transparent: !is3, opacity: is3 ? 1 : look().torusAlpha, depthWrite: is3, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending }));
      this.torusPts.frustumCulled = false; this.torusPts.renderOrder = 1;
      this.data.add(this.torusPts);
    }
    this.placeLive();
    // Frame, labels, legend.
    for (const c of [...this.frameBox.children]) { this.frameBox.remove(c); (c as THREE.LineSegments).geometry.dispose(); }
    this.frameBox.add(new THREE.LineSegments(new THREE.EdgesGeometry(is3 ? new THREE.BoxGeometry(2, 2, 2) : new THREE.PlaneGeometry(2, 2)), new THREE.LineBasicMaterial({ color: look().muted, transparent: true, opacity: 0.45 })));
    const [a, b, c] = this.dims(), { lx, ly, lz, legend, legendName, lo, hi } = this.ui;
    lx.textContent = COORDS[a]!; ly.textContent = COORDS[b]!; lz.textContent = c >= 0 ? COORDS[c]! : ""; lz.hidden = !is3;
    this.labels = is3
      ? [{ el: lx, at: new THREE.Vector3(0, -1.15, 1.15) }, { el: ly, at: new THREE.Vector3(-1.15, 0, 1.15) }, { el: lz, at: new THREE.Vector3(1.15, -1.15, 0) }]
      : []; // 2D: placed in drawTicks, in pixels
    legend.hidden = !is3 || !n;
    legendName.textContent = `color: ${COORDS[ac]}`;
    lo.textContent = this.R[ac]![0].toFixed(4); hi.textContent = this.R[ac]![1].toFixed(4);
  }

  private rebuildNeighbors(): void {
    if (this.neighborPts) { this.data.remove(this.neighborPts); this.neighborPts.geometry.dispose(); this.neighborPts = null; }
    const n = this.neighbors.reduce((s, a) => s + a.length / 4, 0);
    if (!n) return;
    const pos = new Float32Array(3 * n);
    let k = 0;
    for (const a of this.neighbors) { const m = a.length / 4; this.toPositions(a, m, pos.subarray(3 * k)); k += m; }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.neighborPts = new THREE.Points(g, new THREE.PointsMaterial({ size: 1, sizeAttenuation: false, color: look().neighbor, transparent: true, opacity: 0.15, depthWrite: false }));
    this.neighborPts.frustumCulled = false;
    this.data.add(this.neighborPts);
  }

  private placeLive(): void {
    const n = Math.min(this.live.length, MAX_LIVE), start = this.live.length - n;
    const pos = this.livePts.geometry.getAttribute("position") as THREE.BufferAttribute, arr = pos.array as Float32Array, [a, b, c] = this.dims();
    for (let k = 0; k < n; k++) { const p = this.live[start + k]!; arr[3 * k] = p[a]!; arr[3 * k + 1] = p[b]!; arr[3 * k + 2] = c >= 0 ? p[c]! : 0; }
    pos.needsUpdate = true; this.livePts.geometry.setDrawRange(0, n);
    // Age fade: the last RECENT iterates in the full live color, older ones settle to OLD of it
    // (mixed toward the paper), so the recent path of the point stands out from its history.
    const RECENT = 24, OLD = 0.65, L = look(), live = new THREE.Color(L.live), paper = new THREE.Color(L.paper), c0 = new THREE.Color();
    const col = this.livePts.geometry.getAttribute("color") as THREE.BufferAttribute, ca = col.array as Float32Array;
    for (let k = 0; k < n; k++) {
      const age = n - 1 - k, t = age < RECENT ? 1 - (1 - OLD) * (age / RECENT) : OLD;
      c0.copy(paper).lerp(live, t); ca[3 * k] = c0.r; ca[3 * k + 1] = c0.g; ca[3 * k + 2] = c0.b;
    }
    col.needsUpdate = true;
    const last = this.live[this.live.length - 1], np = this.newest.geometry.getAttribute("position") as THREE.BufferAttribute;
    this.newest.visible = this.livePts.visible && !!last;
    if (last) { (np.array as Float32Array).set([last[a]!, last[b]!, c >= 0 ? last[c]! : 0]); np.needsUpdate = true; }
  }

  // --- the fit as a transform, eased --------------------------------------------------------------

  private target(): { s: THREE.Vector3; o: THREE.Vector3 } {
    const [a, b, c] = this.dims(), S = (i: number) => 2 / (this.R[i]![1] - this.R[i]![0]), M = (i: number) => (this.R[i]![0] + this.R[i]![1]) / 2;
    const s = new THREE.Vector3(S(a), S(b), c >= 0 ? S(c) : 1);
    return { s, o: new THREE.Vector3(-M(a) * s.x, -M(b) * s.y, c >= 0 ? -M(c) * s.z : 0) };
  }
  /** Jump to the target (after a change of axes, where easing would mean nothing). */
  private snap(): void { const t = this.target(); this.data.scale.copy(t.s); this.data.position.copy(t.o); }
  private ease(): void {
    // Ease in log scale (zooms by orders of magnitude) and in the center, then derive the offset.
    const t = this.target(), d = this.data, ls = (v: number, w: number) => Math.exp(Math.log(v) + EASE * (Math.log(w) - Math.log(v)));
    const center = (o: number, s: number) => -o / s; // the raw coordinate at the view's center
    for (const k of ["x", "y", "z"] as const) {
      const c0 = center(d.position[k], d.scale[k]), c1 = center(t.o[k], t.s[k]);
      d.scale[k] = ls(d.scale[k], t.s[k]);
      d.position[k] = -(c0 + EASE * (c1 - c0)) * d.scale[k];
    }
  }

  /**
   * 2D: tick numbers at round values along the frame (the square ±1 in scene units). The value at
   * scene coordinate u is (u − offset) / scale of the data group, so the numbers follow the eased fit;
   * camera pan/zoom moves the frame and its ticks together.
   */
  private drawTicks(cam: THREE.Camera, w: number, h: number): void {
    const MAX = 8; // per axis
    const make = (cls: string) => { const el = document.createElement("div"); el.className = cls; this.wrap.append(el); return el; };
    while (this.ticks.length < 2 * MAX) { this.ticks.push(make("tick")); this.gridlines.push(make("gridline")); this.tickmarks.push(make("tickmark")); }
    for (const el of [...this.ticks, ...this.gridlines, ...this.tickmarks]) el.hidden = true;
    if (this.mode !== "2d") return;
    const d = this.data, v = new THREE.Vector3();
    const px = (x: number, y: number) => { v.set(x, y, 0).project(cam); return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h] as const; };
    const [fx0, fy1] = px(-1, -1), [fx1, fy0] = px(1, 1); // the frame on screen: left, bottom, right, top
    (["x", "y"] as const).forEach((axis, a) => {
      // The frame spans scene u ∈ [−1, 1], i.e. values (u − offset) / scale. Ticks at round values.
      const lo = (-1 - d.position[axis]) / d.scale[axis], hi = (1 - d.position[axis]) / d.scale[axis];
      const raw = (hi - lo) / 5, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= raw)!;
      const digits = Math.max(0, -Math.floor(Math.log10(step) + 1e-9) + (step / p === 2.5 ? 1 : 0));
      let k = 0;
      for (let t = Math.ceil(lo / step - 1e-9) * step; t <= hi + 1e-9 * step && k < MAX; t += step, k++) {
        const u = t * d.scale[axis] + d.position[axis], i = a * MAX + k;
        const label = this.ticks[i]!, grid = this.gridlines[i]!, mark = this.tickmarks[i]!;
        const [sx, sy] = axis === "x" ? px(u, -1) : px(-1, u);
        grid.hidden = mark.hidden = false; label.dataset.axis = axis; // numbers off (Steve): grid and marks only
        label.textContent = t.toFixed(digits);
        label.style.left = `${sx}px`; label.style.top = `${sy}px`;
        if (axis === "x") {
          Object.assign(grid.style, { left: `${sx}px`, top: `${fy0}px`, width: "1px", height: `${fy1 - fy0}px` });
          Object.assign(mark.style, { left: `${sx}px`, top: `${fy1}px`, width: "1px", height: "5px" });
        } else {
          Object.assign(grid.style, { left: `${fx0}px`, top: `${sy}px`, width: `${fx1 - fx0}px`, height: "1px" });
          Object.assign(mark.style, { left: `${fx0 - 5}px`, top: `${sy}px`, width: "5px", height: "1px" });
        }
      }
    });
    // Axis names, set like math, just outside the frame.
    const { lx, ly } = this.ui;
    lx.style.left = `${(fx0 + fx1) / 2}px`; lx.style.top = `${fy1 + 18}px`;
    ly.style.left = `${fx0 - 18}px`; ly.style.top = `${(fy0 + fy1) / 2}px`;
  }

  /** 2D plot area (px): room for the title and controls above, ticks left and below, status at the foot. */
  private static readonly PLOT = { top: 40, bottom: 44, left: 40, right: 22 }; // top: the panel title only
  private pxPerUnit = 100; // 2D: screen px per scene unit at camera zoom 1

  private resize(): void {
    const w = this.wrap.clientWidth, h = this.wrap.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.persp.aspect = w / h; this.persp.updateProjectionMatrix();
    // The frame [−1, 1]² as large as fits in the plot area, centered in it.
    const P = SectionView.PLOT, W = Math.max(40, w - P.left - P.right), H = Math.max(40, h - P.top - P.bottom);
    const k = Math.min(W, H) / 2, cx = P.left + W / 2, cy = P.top + H / 2;
    this.pxPerUnit = k;
    Object.assign(this.ortho, { left: -cx / k, right: (w - cx) / k, top: cy / k, bottom: -(h - cy) / k });
    this.ortho.updateProjectionMatrix();
  }

  private render(): void {
    const is3 = this.mode === "3d", cam = is3 ? this.persp : this.ortho;
    this.c3.enabled = is3; this.c2.enabled = !is3;
    (is3 ? this.c3 : this.c2).update();
    this.ease();
    // The landing ping: the newest point arrives large and faint and settles over PING ms.
    const PING = 450, t = Math.min(1, (performance.now() - this.landedAt) / PING), e = 1 - (1 - t) ** 3;
    const nm = this.newest.material as THREE.PointsMaterial;
    nm.size = 11 + 22 * (1 - e); nm.opacity = 0.35 + 0.65 * e;
    this.renderer.render(this.scene, cam);
    const w = this.wrap.clientWidth, h = this.wrap.clientHeight, v = new THREE.Vector3();
    for (const l of this.labels) { v.copy(l.at).project(cam); l.el.style.left = `${((v.x + 1) / 2) * w}px`; l.el.style.top = `${((1 - v.y) / 2) * h}px`; }
    this.drawTicks(cam, w, h);
  }
}
