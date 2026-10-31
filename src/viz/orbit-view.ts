// three.js view of a planar N-body configuration: bodies as discs with fading
// trails. Knows nothing about integration: it is fed positions
// [x0, y0, x1, y1, …] one frame at a time.

import * as THREE from "three";
import { Line2 } from "three/examples/jsm/lines/Line2.js";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";

import type { Theme } from "./theme.ts";

export interface Bounds { xmin: number; xmax: number; ymin: number; ymax: number }

const DEFAULT_TRAIL = 900; // samples kept per body
const TRAIL_WIDTH = 2;    // px
const BODY_RADIUS = 0.012; // fraction of the larger view span

export class OrbitView {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  private readonly resizeObserver: ResizeObserver;

  private theme: Theme;
  private bounds: Bounds = { xmin: -1.5, xmax: 1.5, ymin: -1, ymax: 1 };
  private bodies: { disc: THREE.Mesh; line: Line2; material: LineMaterial; geometry: LineGeometry; trail: Float32Array }[] = [];
  private readonly trailLength: number; // samples kept per body
  private filled = 0; // samples in the trails (≤ trailLength)
  private dirty = false; // trails changed since the last render
  private readonly axes: THREE.LineSegments;
  private readonly container: HTMLElement;

  constructor(container: HTMLElement, theme: Theme, options: { trailLength?: number } = {}) {
    this.container = container;
    this.trailLength = options.trailLength ?? DEFAULT_TRAIL;
    this.theme = theme;
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(window.devicePixelRatio);
    container.appendChild(this.renderer.domElement);

    const axesGeometry = new THREE.BufferGeometry();
    axesGeometry.setAttribute("position", new THREE.Float32BufferAttribute([-1e3, 0, 0, 1e3, 0, 0, 0, -1e3, 0, 0, 1e3, 0], 3));
    this.axes = new THREE.LineSegments(axesGeometry, new THREE.LineBasicMaterial({ color: theme.grid }));
    this.scene.add(this.axes);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.applyTheme(theme);
    this.resize();
  }

  /** Prepare for `n` bodies; clears trails. */
  setBodyCount(n: number): void {
    for (const b of this.bodies) {
      this.scene.remove(b.disc, b.line);
      b.disc.geometry.dispose();
      (b.disc.material as THREE.Material).dispose();
      b.geometry.dispose();
      b.material.dispose();
    }
    this.bodies = [];
    for (let i = 0; i < n; i++) {
      const color = this.theme.bodies[i % this.theme.bodies.length]!;
      const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ color }));
      disc.position.z = 1;
      const geometry = new LineGeometry();
      const material = new LineMaterial({ linewidth: TRAIL_WIDTH, vertexColors: true, worldUnits: false });
      material.resolution.set(this.container.clientWidth, this.container.clientHeight);
      const line = new Line2(geometry, material);
      line.visible = false;
      this.scene.add(line, disc);
      this.bodies.push({ disc, line, material, geometry, trail: new Float32Array(this.trailLength * 3) });
    }
    this.filled = 0;
    this.updateDiscScale();
  }

  setBounds(bounds: Bounds): void {
    this.bounds = bounds;
    this.resize();
    this.updateDiscScale();
  }

  clearTrails(): void {
    this.filled = 0;
    for (const b of this.bodies) b.line.visible = false;
  }

  /** Move the bodies to positions q and extend their trails (drawn at the next render). */
  push(q: Float64Array): void {
    const full = this.filled === this.trailLength;
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i]!, x = q[2 * i]!, y = q[2 * i + 1]!;
      b.disc.position.set(x, y, 1);
      if (full) b.trail.copyWithin(0, 3); // drop the oldest sample
      const k = full ? this.trailLength - 1 : this.filled;
      b.trail[3 * k] = x;
      b.trail[3 * k + 1] = y;
      b.trail[3 * k + 2] = 0;
    }
    if (!full) this.filled += 1;
    this.dirty = true;
  }

  render(): void {
    if (this.dirty && this.filled >= 2) this.updateTrails();
    this.dirty = false;
    this.renderer.render(this.scene, this.camera);
  }

  applyTheme(theme: Theme): void {
    this.theme = theme;
    this.renderer.setClearColor(theme.surface);
    (this.axes.material as THREE.LineBasicMaterial).color.set(theme.grid);
    this.bodies.forEach((b, i) => (b.disc.material as THREE.MeshBasicMaterial).color.set(theme.bodies[i % theme.bodies.length]!));
    if (this.filled >= 2) this.updateTrails();
  }

  dispose(): void {
    this.resizeObserver.disconnect();
    this.setBodyCount(0);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  // --- internals ------------------------------------------------------------------

  /** Trails fade from the surface color (oldest) to the body color (newest). */
  private updateTrails(): void {
    const n = this.filled, surface = new THREE.Color(this.theme.surface), c = new THREE.Color();
    this.bodies.forEach((b, i) => {
      const body = new THREE.Color(this.theme.bodies[i % this.theme.bodies.length]!);
      const colors = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) {
        c.copy(surface).lerp(body, (k + 1) / n);
        colors[3 * k] = c.r; colors[3 * k + 1] = c.g; colors[3 * k + 2] = c.b;
      }
      // LineGeometry reallocates on every call; fine for a few bodies × trailLength points.
      b.geometry.dispose();
      b.geometry = new LineGeometry();
      b.geometry.setPositions(b.trail.subarray(0, 3 * n));
      b.geometry.setColors(colors);
      b.line.geometry = b.geometry;
      b.line.computeLineDistances();
      b.line.visible = true;
    });
  }

  private updateDiscScale(): void {
    const span = Math.max(this.bounds.xmax - this.bounds.xmin, this.bounds.ymax - this.bounds.ymin);
    for (const b of this.bodies) b.disc.scale.setScalar(BODY_RADIUS * span);
  }

  /** Fit the bounds into the container, preserving aspect ratio. */
  private resize(): void {
    const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    for (const b of this.bodies) b.material.resolution.set(w, h);

    const { xmin, xmax, ymin, ymax } = this.bounds;
    const cx = (xmin + xmax) / 2, cy = (ymin + ymax) / 2;
    let halfW = (xmax - xmin) / 2, halfH = (ymax - ymin) / 2;
    if (halfW / halfH > w / h) halfH = (halfW * h) / w; else halfW = (halfH * w) / h;
    this.camera.left = cx - halfW;
    this.camera.right = cx + halfW;
    this.camera.top = cy + halfH;
    this.camera.bottom = cy - halfH;
    this.camera.updateProjectionMatrix();
  }
}
