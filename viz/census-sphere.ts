// The syzygy coloring on the shape sphere (docs/plans/plane-coloring.md §6): a rotatable
// globe whose every point, as a shape of the three bodies, is colored from the census
// (viz/census-coloring.ts), with the boundary curves of the art piece (viz/art-plane.ts)
// mapped onto it, and marked points (e.g. the periodic brake orbits). Display
// coordinates as in viz/shape-sphere-view.ts: (X, Y, Z) = (s1, s3, −s2), so the
// equator is the collinear shapes and the poles are the Lagrange shapes.
//
// The colors are an equirectangular texture. Per texel, where it folds to in the census
// triangle (and its relabeling and zoom) is computed once; its tile code is read again
// as tiles arrive; its color again when the coloring changes.

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { CSS2DObject, CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";

import { ThreeBodyShape } from "../src/coords/shape.ts";
import { COPIES, foldFreeFall, unfoldFreeFall, unfoldWord, type Fold } from "../src/ics/free-fall-symmetry.ts";
import type { ArtCurves } from "./art-plane.ts";
import { censusPoint, type Census, type RGB } from "./census-map.ts";
import { CensusColoring, permIndex, type PlaneColoring } from "./census-coloring.ts";
import type { PlanePoint } from "./census-plane.ts";
import { currentTheme, onThemeChange } from "./theme.ts";

const TEX_W = 2048, TEX_H = 1024;
const SHAPE = new ThreeBodyShape([1, 1, 1]);

/** The shape s (unit vector) of the start with body 3 at (x, y). */
function shapeOf(x: number, y: number, out: [number, number, number]): [number, number, number] {
  SHAPE.shape(Float64Array.of(-0.5, 0, 0.5, 0, x, y), out);
  return out;
}
/** The plane point z of shape s: the configuration moved so bodies 1, 2 are at (∓1/2, 0). */
const q = new Float64Array(6);
function planeOf(s: ArrayLike<number>): [number, number] {
  SHAPE.configuration(s, 1, q);
  const ux = q[2]! - q[0]!, uy = q[3]! - q[1]!, vx = q[4]! - q[0]!, vy = q[5]! - q[1]!, n = ux * ux + uy * uy;
  return [-0.5 + (vx * ux + vy * uy) / n, (vy * ux - vx * uy) / n];
}
const toDisplay = (s: ArrayLike<number>, r = 1) => new THREE.Vector3(r * s[0]!, r * s[2]!, -r * s[1]!);
const fromDisplay = (p: THREE.Vector3): [number, number, number] => { const n = p.length(); return [p.x / n, -p.z / n, p.y / n]; };
/** Stroke width (px) of a curve with split letter s, as on the art page but finer. */
const width = (s: number) => Math.max(0.6, 2.2 * 0.8 ** (Math.max(1, s) - 1));

export interface SphereMarker { readonly x: number; readonly y: number; readonly label: string }

export interface CensusSphereOptions {
  readonly letters?: number;
  readonly coloring?: PlaneColoring;
  /** Draw the boundary curves with split letter ≤ this (0: none). */
  readonly curves?: number;
  readonly onHover?: (p: PlanePoint | null) => void;
  readonly onClick?: (p: PlanePoint | null, x: number, y: number) => void;
}

export class CensusSphere {
  readonly colors: CensusColoring;
  private readonly census: Census;
  private readonly art: ArtCurves | null;
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly labels = new CSS2DRenderer();
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
  private readonly controls: OrbitControls;
  private readonly sphere: THREE.Mesh;
  private readonly canvas = document.createElement("canvas");
  private readonly texture: THREE.CanvasTexture;
  private readonly image: ImageData;
  // Per texel: where it folds to, its copy, the zoom it needs, and its tile code.
  private readonly fx = new Float64Array(TEX_W * TEX_H);
  private readonly fy = new Float64Array(TEX_W * TEX_H);
  private readonly fk = new Uint8Array(TEX_W * TEX_H);
  private readonly fz = new Uint8Array(TEX_W * TEX_H);
  private readonly code = new Uint32Array(TEX_W * TEX_H);
  private codesDirty = true;
  private colorsDirty = true;
  private curveLines: THREE.Group = new THREE.Group();
  private curveLetters: number;
  private markers: THREE.Group = new THREE.Group();
  private markerLabels: CSS2DObject[] = [];
  private readonly options: CensusSphereOptions;
  private needsRender = true;
  private recodeTimer = 0;

  constructor(container: HTMLElement, census: Census, art: ArtCurves | null, options: CensusSphereOptions = {}) {
    this.container = container;
    this.census = census;
    this.art = art;
    this.options = options;
    this.curveLetters = options.curves ?? 0;
    this.colors = new CensusColoring(census, currentTheme(), () => this.scheduleRecode(), options);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(window.devicePixelRatio);
    container.appendChild(this.renderer.domElement);
    Object.assign(this.labels.domElement.style, { position: "absolute", inset: "0", pointerEvents: "none" });
    container.appendChild(this.labels.domElement);
    this.camera.position.set(0.6, 0.9, 4.2).setLength(4.6);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enablePan = false;
    this.controls.enableDamping = true;
    this.controls.minDistance = 1.15;
    this.controls.maxDistance = 9;
    this.controls.addEventListener("change", () => { this.needsRender = true; this.updateLineResolution(); });

    this.canvas.width = TEX_W; this.canvas.height = TEX_H;
    this.image = new ImageData(TEX_W, TEX_H);
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.sphere = new THREE.Mesh(new THREE.SphereGeometry(1, 256, 128), new THREE.MeshBasicMaterial({ map: this.texture }));
    this.scene.add(this.sphere, this.curveLines, this.markers);
    this.applyTheme();
    onThemeChange((t) => { this.colors.applyTheme(t); this.applyTheme(); this.colorsDirty = true; });

    this.foldTexels();
    this.buildCurves();
    this.listen();
    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
    const loop = () => {
      this.controls.update();
      if (this.codesDirty) this.recode();
      if (this.colorsDirty) this.recolor();
      if (this.needsRender) {
        // A name on the far side of the globe would show through it: hide it there.
        const eye = this.camera.position.clone().normalize();
        for (const l of this.markerLabels) l.visible = l.position.clone().normalize().dot(eye) > 0.15;
        this.renderer.render(this.scene, this.camera); this.labels.render(this.scene, this.camera); this.needsRender = false;
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  // --- Settings.

  get letters(): number { return this.colors.letters; }
  setLetters(L: number): void { if (this.colors.setLetters(L)) this.colorsDirty = true; }
  get coloring(): PlaneColoring { return this.colors.coloring; }
  setColoring(c: PlaneColoring): void { if (this.colors.setColoring(c)) this.colorsDirty = true; }
  setBlend(bodies: readonly [RGB, RGB, RGB], decay: number): void { if (this.colors.setBlend(bodies, decay)) this.colorsDirty = true; }
  get curves(): number { return this.curveLetters; }
  /** Draw the boundary curves with split letter ≤ n (0: none). */
  setCurves(n: number): void { if (n !== this.curveLetters) { this.curveLetters = n; this.buildCurves(); } }
  /** Whether tiles are still loading. */
  get busy(): boolean { return this.colors.busy || this.codesDirty; }

  private applyTheme(): void {
    const t = currentTheme();
    this.scene.background = new THREE.Color(t.dark ? "#101010" : "#f6f5f1");
    for (const m of this.curveMaterials) m.color.set(t.dark ? "#f4f2ec" : "#1a1a18");
    this.needsRender = true;
  }

  // --- The texture.

  /** Where each texel folds to, once: texel (i, j) is longitude 2π(i + ½)/W, colatitude π(j + ½)/H on three.js's sphere. */
  private foldTexels(): void {
    const f: Fold = { x: 0, y: 0, perm: [0, 1, 2], mirrored: false }, g: Fold = { x: 0, y: 0, perm: [0, 1, 2], mirrored: false };
    const p = new THREE.Vector3();
    const zAt = (i: number, j: number): [number, number] => {
      const phi = (2 * Math.PI * (i + 0.5)) / TEX_W, theta = (Math.PI * (j + 0.5)) / TEX_H;
      p.set(-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta));
      return planeOf(fromDisplay(p));
    };
    for (let j = 0; j < TEX_H; j++) for (let i = 0; i < TEX_W; i++) {
      const [x, y] = zAt(i, j), k = j * TEX_W + i;
      foldFreeFall(x, y, f);
      // The texel's size in the triangle: the folded distance to its neighbors (the larger of the two directions).
      const [x1, y1] = zAt(i + 1, j), [x2, y2] = zAt(i, Math.min(TEX_H - 1, j + 1));
      let size = 0;
      for (const [a, b] of [[x1, y1], [x2, y2]] as const) {
        foldFreeFall(a, b, g);
        if (g.perm[0] === f.perm[0] && g.perm[1] === f.perm[1] && g.mirrored === f.mirrored) size = Math.max(size, Math.hypot(g.x - f.x, g.y - f.y));
      }
      this.fx[k] = f.x; this.fy[k] = f.y; this.fk[k] = permIndex(f.perm);
      this.fz[k] = this.colors.zoomFor(size || 1e-3);
    }
  }
  private scheduleRecode(): void {
    // Tiles arrive in bursts: read them all once the burst settles.
    clearTimeout(this.recodeTimer);
    this.recodeTimer = window.setTimeout(() => { this.codesDirty = true; }, 120);
  }
  /** Read every texel's code from the tiles (wanting the ones still missing). */
  private recode(): void {
    this.codesDirty = false;
    const c = this.colors;
    c.beginFrame();
    for (let k = 0; k < this.code.length; k++) this.code[k] = c.code(this.fx[k]!, this.fy[k]!, this.fz[k]!);
    c.endFrame();
    this.colorsDirty = true;
  }
  /** Color every texel from its code. */
  private recolor(): void {
    this.colorsDirty = false;
    const out = new Uint32Array(this.image.data.buffer), c = this.colors;
    for (let k = 0; k < out.length; k++) out[k] = this.code[k] === 0 ? 0xff202020 : c.packed(this.code[k]!, this.fk[k]!);
    this.canvas.getContext("2d")!.putImageData(this.image, 0, 0);
    this.texture.needsUpdate = true;
    this.needsRender = true;
  }

  // --- Curves.

  private curveMaterials: LineMaterial[] = [];
  private buildCurves(): void {
    this.scene.remove(this.curveLines);
    this.curveLines = new THREE.Group();
    this.curveMaterials = [];
    const art = this.art, n = this.curveLetters;
    if (art && n > 0) {
      const s: [number, number, number] = [0, 0, 0], z: [number, number] = [0, 0], minAngle = Math.PI / TEX_H;
      const bySplit = new Map<number, number[]>();
      for (let i = 0, end = art.upTo[Math.min(n, art.letters)]!; i < end; i++) {
        if (art.kind[i] === 1) continue; // trust curves left out
        const o = art.start[i]!, len = art.length[i]!, sp = art.split[i]!;
        for (const { perm, mirrored } of COPIES) {
          // Skip curves smaller than a texel on the sphere (from their ends and bounding circle).
          unfoldFreeFall(art.cx[i]!, art.cy[i]!, perm, mirrored, z); const c0 = toDisplay(shapeOf(z[0], z[1], s));
          unfoldFreeFall(art.cx[i]! + art.r[i]!, art.cy[i]!, perm, mirrored, z); const c1 = toDisplay(shapeOf(z[0], z[1], s));
          if (c0.distanceTo(c1) < minAngle) continue;
          let list = bySplit.get(sp);
          if (!list) { list = []; bySplit.set(sp, list); }
          let prev: THREE.Vector3 | null = null;
          for (let k = o; k < o + len; k++) {
            unfoldFreeFall(art.points[2 * k]!, art.points[2 * k + 1]!, perm, mirrored, z);
            const v = toDisplay(shapeOf(z[0], z[1], s), 1.0015);
            if (prev) list.push(prev.x, prev.y, prev.z, v.x, v.y, v.z);
            prev = v;
          }
        }
      }
      const ink = currentTheme().dark ? "#f4f2ec" : "#1a1a18";
      for (const [sp, pos] of bySplit) {
        const geometry = new LineSegmentsGeometry();
        geometry.setPositions(pos);
        const material = new LineMaterial({ color: ink, linewidth: width(sp), worldUnits: false, transparent: true, opacity: 0.9 });
        this.curveMaterials.push(material);
        this.curveLines.add(new LineSegments2(geometry, material));
      }
    }
    this.scene.add(this.curveLines);
    this.updateLineResolution();
    this.needsRender = true;
  }
  private updateLineResolution(): void {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    for (const m of this.curveMaterials) m.resolution.set(w, h);
  }

  // --- Markers.

  /** Mark points (starts (x, y)) in all 12 copies; the copy in the census triangle is labeled. */
  setMarkers(points: readonly SphereMarker[], color: string, labels = true): void {
    this.scene.remove(this.markers);
    for (const l of this.markerLabels) l.element.remove();
    this.markers = new THREE.Group();
    this.markerLabels = [];
    const s: [number, number, number] = [0, 0, 0], z: [number, number] = [0, 0];
    const dot = new THREE.SphereGeometry(0.009, 12, 8), material = new THREE.MeshBasicMaterial({ color });
    for (const m of points) {
      const f = foldFreeFall(m.x, m.y);
      for (const { perm, mirrored } of COPIES) {
        unfoldFreeFall(f.x, f.y, perm, mirrored, z);
        const mesh = new THREE.Mesh(dot, material);
        mesh.position.copy(toDisplay(shapeOf(z[0], z[1], s), 1.002));
        this.markers.add(mesh);
        if (labels && perm[0] === 0 && perm[1] === 1 && !mirrored) {
          const el = document.createElement("div");
          el.className = "sphere-marker-label";
          el.textContent = m.label;
          const label = new CSS2DObject(el);
          label.position.copy(toDisplay(shapeOf(z[0], z[1], s), 1.03));
          this.markers.add(label);
          this.markerLabels.push(label);
        }
      }
    }
    this.scene.add(this.markers);
    this.needsRender = true;
  }

  // --- Interaction.

  private readonly ray = new THREE.Raycaster();
  /** The plane point under client (window) coordinates, or null off the sphere. */
  private planeAt(clientX: number, clientY: number): [number, number] | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), this.camera);
    const hit = this.ray.intersectObject(this.sphere)[0];
    return hit ? planeOf(fromDisplay(hit.point)) : null;
  }
  private pointAt(x: number, y: number): PlanePoint | null {
    const f = foldFreeFall(x, y), c = this.colors;
    const { v, cx, cy } = c.codeAt(f.x, f.y, this.census.maxZoom);
    const p = censusPoint(this.census, c.beginnings, v, cx, cy, f.x, f.y);
    if (p === null) return null;
    return { x, y, fold: { x: f.x, y: f.y, perm: [...f.perm], mirrored: f.mirrored }, census: p, word: unfoldWord(p.word, f.perm), color: c.colorOf((v & 0x3ffff) - 1, permIndex(f.perm)) };
  }
  private listen(): void {
    const el = this.renderer.domElement;
    let down: [number, number] | null = null;
    el.addEventListener("pointermove", (e) => {
      if (e.buttons !== 0) return;
      const z = this.planeAt(e.clientX, e.clientY);
      this.options.onHover?.(z ? this.pointAt(z[0], z[1]) : null);
    });
    el.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; });
    el.addEventListener("pointerup", (e) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
      const z = this.planeAt(e.clientX, e.clientY);
      if (z) this.options.onClick?.(this.pointAt(z[0], z[1]), z[0], z[1]);
    });
  }
  private resize(): void {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (w === 0 || h === 0) return;
    this.renderer.setSize(w, h);
    this.labels.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.updateLineResolution();
    this.needsRender = true;
  }
}
