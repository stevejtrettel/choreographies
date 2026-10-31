// three.js view of the shape sphere: colored by a scalar function (the shape
// potential), with the equator (syzygies) and labelled special points, a live
// shape curve, and click-to-pick. Knows nothing about integration.
//
// Display coordinates put the Lagrange points at the poles of the screen:
// (X, Y, Z) = (s1, s3, −s2), a proper rotation of R³.

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Line2 } from "three/examples/jsm/lines/Line2.js";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { CSS2DObject, CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";

import type { Theme } from "./theme.ts";

export type Vec3 = [number, number, number];

export interface Marker { readonly label: string; readonly s: Vec3; readonly kind: "collision" | "euler" | "lagrange" }

export interface ShapeSphereOptions {
  /** Scalar field on the sphere used for color (e.g. the shape potential Û). */
  readonly field: (s: Vec3) => number;
  readonly fieldLabel: string;
  readonly markers: readonly Marker[];
  readonly onPick: (s: Vec3) => void;
}

// Sequential blue ramp (reference palette, steps 100 → 650).
const RAMP = ["#cde2fb", "#b7d3f6", "#9ec5f4", "#86b6ef", "#6da7ec", "#5598e7", "#3987e5", "#2a78d6", "#256abf", "#1c5cab", "#184f95", "#104281"];
const CURVE_LIGHT = "#eb6834", CURVE_DARK = "#d95926"; // categorical slot 2: contrasts with the blue ramp
const TRAIL = 1500;

const toDisplay = (s: ArrayLike<number>, r = 1) => new THREE.Vector3(r * s[0]!, r * s[2]!, -r * s[1]!);
const fromDisplay = (p: THREE.Vector3): Vec3 => { const n = p.length(); return [p.x / n, -p.z / n, p.y / n]; };

export class ShapeSphereView {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly labels = new CSS2DRenderer();
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  private readonly controls: OrbitControls;
  private readonly sphere: THREE.Mesh;
  private readonly equator: Line2;
  private readonly curve: Line2;
  private curveGeometry = new LineGeometry();
  private readonly curveMaterial: LineMaterial;
  private readonly current: THREE.Mesh;
  private readonly picked: THREE.Mesh;
  private readonly hoverBox: HTMLDivElement;
  private readonly trail = new Float32Array(TRAIL * 3);
  private readonly resizeObserver: ResizeObserver;
  private filled = 0;
  private dirty = false;
  private theme: Theme;
  private readonly options: ShapeSphereOptions;
  private readonly markerLabels: { label: CSS2DObject; dir: THREE.Vector3 }[] = [];

  constructor(container: HTMLElement, theme: Theme, options: ShapeSphereOptions) {
    this.container = container;
    this.theme = theme;
    this.options = options;

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(window.devicePixelRatio);
    container.appendChild(this.renderer.domElement);
    this.labels.domElement.className = "sphere-labels";
    container.appendChild(this.labels.domElement);
    this.hoverBox = document.createElement("div");
    this.hoverBox.className = "sphere-hover";
    container.appendChild(this.hoverBox);

    this.camera.position.set(2.2, 2.6, 3.6).setLength(5.2);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enablePan = false;
    this.controls.enableZoom = false;
    this.controls.enableDamping = true;

    // Sphere colored by the field (log scale between its minimum and 3× the minimum).
    const geometry = new THREE.SphereGeometry(1, 160, 120);
    const pos = geometry.getAttribute("position"), colors = new Float32Array(pos.count * 3);
    const values = new Float64Array(pos.count), v = new THREE.Vector3();
    let fmin = Infinity;
    for (let k = 0; k < pos.count; k++) {
      v.fromBufferAttribute(pos, k);
      values[k] = options.field(fromDisplay(v));
      if (values[k]! < fmin) fmin = values[k]!;
    }
    const ramp = RAMP.map((h) => new THREE.Color(h)), c = new THREE.Color();
    for (let k = 0; k < pos.count; k++) {
      const t = Math.min(1, Math.max(0, Math.log(values[k]! / fmin) / Math.log(3)));
      const x = t * (ramp.length - 1), i = Math.min(ramp.length - 2, Math.floor(x));
      c.copy(ramp[i]!).lerp(ramp[i + 1]!, x - i);
      colors[3 * k] = c.r; colors[3 * k + 1] = c.g; colors[3 * k + 2] = c.b;
    }
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    this.sphere = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true }));
    this.scene.add(this.sphere);

    // Equator: the collinear shapes.
    const eq: number[] = [];
    for (let k = 0; k <= 256; k++) { const a = (2 * Math.PI * k) / 256; eq.push(Math.cos(a) * 1.003, 0, Math.sin(a) * 1.003); }
    const eqGeometry = new LineGeometry();
    eqGeometry.setPositions(eq);
    this.equator = new Line2(eqGeometry, new LineMaterial({ color: theme.text, linewidth: 1.5 }));
    this.scene.add(this.equator);

    // Special points with labels.
    for (const m of options.markers) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(m.kind === "collision" ? 0.035 : 0.03, 16, 12),
        new THREE.MeshBasicMaterial({ color: m.kind === "collision" ? "#e34948" : "#0b0b0b" }));
      dot.position.copy(toDisplay(m.s, 1.004));
      const tag = document.createElement("span");
      tag.className = `sphere-label ${m.kind}`;
      tag.textContent = m.label;
      const label = new CSS2DObject(tag);
      label.position.copy(toDisplay(m.s, 1.16));
      this.markerLabels.push({ label, dir: toDisplay(m.s) });
      this.scene.add(dot, label);
    }

    // Live shape curve, current shape, and the picked starting shape.
    this.curveMaterial = new LineMaterial({ linewidth: 2.5, vertexColors: true });
    this.curve = new Line2(this.curveGeometry, this.curveMaterial);
    this.curve.visible = false;
    this.current = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), new THREE.MeshBasicMaterial());
    this.picked = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 8, 32), new THREE.MeshBasicMaterial());
    this.current.visible = this.picked.visible = false;
    this.scene.add(this.curve, this.current, this.picked);

    this.setupPicking();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.applyTheme(theme);
    this.resize();
  }

  /** Forget the shape curve (new orbit). */
  clear(): void {
    this.filled = 0;
    this.curve.visible = false;
    this.current.visible = false;
  }

  /** Mark the starting shape of a brake orbit (or hide the mark). */
  setPicked(s: Vec3 | null): void {
    this.picked.visible = s !== null;
    if (s !== null) {
      const p = toDisplay(s, 1.006);
      this.picked.position.copy(p);
      this.picked.lookAt(p.clone().multiplyScalar(2));
    }
  }

  /** Append the current shape to the curve (drawn at the next render). */
  push(s: ArrayLike<number>): void {
    const p = toDisplay(s, 1.008);
    this.current.position.copy(p);
    this.current.visible = true;
    const full = this.filled === TRAIL;
    if (full) this.trail.copyWithin(0, 3);
    const k = full ? TRAIL - 1 : this.filled;
    this.trail[3 * k] = p.x; this.trail[3 * k + 1] = p.y; this.trail[3 * k + 2] = p.z;
    if (!full) this.filled += 1;
    this.dirty = true;
  }

  render(): void {
    if (this.dirty && this.filled >= 2) this.updateCurve();
    this.dirty = false;
    this.controls.update();
    // Hide labels of points on the far side of the sphere.
    const eye = this.camera.position;
    for (const { label, dir } of this.markerLabels) label.visible = dir.dot(eye) > 1;
    this.renderer.render(this.scene, this.camera);
    this.labels.render(this.scene, this.camera);
  }

  applyTheme(theme: Theme): void {
    this.theme = theme;
    this.renderer.setClearColor(theme.surface);
    (this.equator.material as LineMaterial).color.set(theme.text);
    const curveColor = theme.dark ? CURVE_DARK : CURVE_LIGHT;
    (this.current.material as THREE.MeshBasicMaterial).color.set(curveColor);
    (this.picked.material as THREE.MeshBasicMaterial).color.set(theme.dark ? "#f0efec" : "#0b0b0b");
    this.dirty = true;
  }

  /** Release GPU resources and remove the view's elements from the container. */
  dispose(): void {
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const m = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(m)) m.forEach((x) => x.dispose()); else m?.dispose();
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.labels.domElement.remove();
    this.hoverBox.remove();
  }

  // --- internals ------------------------------------------------------------------

  private updateCurve(): void {
    const n = this.filled, surface = new THREE.Color(this.theme.surface), body = new THREE.Color(this.theme.dark ? CURVE_DARK : CURVE_LIGHT);
    const colors = new Float32Array(n * 3), c = new THREE.Color();
    for (let k = 0; k < n; k++) {
      c.copy(surface).lerp(body, 0.25 + (0.75 * (k + 1)) / n);
      colors[3 * k] = c.r; colors[3 * k + 1] = c.g; colors[3 * k + 2] = c.b;
    }
    this.curveGeometry.dispose();
    this.curveGeometry = new LineGeometry();
    this.curveGeometry.setPositions(this.trail.subarray(0, 3 * n));
    this.curveGeometry.setColors(colors);
    this.curve.geometry = this.curveGeometry;
    this.curve.computeLineDistances();
    this.curve.visible = true;
  }

  private setupPicking(): void {
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), el = this.renderer.domElement;
    const hit = (e: PointerEvent): Vec3 | null => {
      const r = el.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, this.camera);
      const h = ray.intersectObject(this.sphere)[0];
      return h ? fromDisplay(h.point) : null;
    };
    let down: { x: number; y: number } | null = null;
    el.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY }; });
    el.addEventListener("pointerup", (e) => {
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 4) {
        const s = hit(e);
        if (s) this.options.onPick(s);
      }
      down = null;
    });
    el.addEventListener("pointermove", (e) => {
      const s = hit(e);
      if (!s) { this.hoverBox.hidden = true; return; }
      this.hoverBox.hidden = false;
      this.hoverBox.textContent = `s = (${s.map((x) => x.toFixed(3)).join(", ")})   ${this.options.fieldLabel} = ${this.options.field(s).toFixed(3)}`;
    });
    el.addEventListener("pointerleave", () => { this.hoverBox.hidden = true; });
  }

  private resize(): void {
    const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.labels.setSize(w, h);
    for (const m of [this.equator.material, this.curveMaterial] as LineMaterial[]) m.resolution.set(w, h);
    this.camera.aspect = w / h;
    // Fit the sphere (with room for labels) in both directions.
    const half = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const fit = Math.min(half, Math.atan(Math.tan(half) * this.camera.aspect));
    this.camera.position.setLength(1.3 / Math.sin(fit));
    this.camera.updateProjectionMatrix();
  }
}
