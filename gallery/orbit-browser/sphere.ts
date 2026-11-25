// The shape sphere on a 2D canvas: the space of triangles up to translation,
// rotation and scale (Montgomery's coordinates, src/coords/shape.ts). The
// equator is the collinear shapes (syzygies), with the three binary collisions
// and the three Euler configurations on it; the poles are the two Lagrange
// (equilateral) triangles. Display coordinates as in viz/shape-sphere-view.ts:
// (X, Y, Z) = (s1, s3, −s2), so the Lagrange points sit at the top and bottom.

import { ThreeBodyShape } from "../../src/coords/shape.ts";

type V3 = [number, number, number];

export interface SphereStyle {
  readonly ink: string;
  readonly secondary: string;
  readonly border: string;
  readonly bg: string;
  readonly trail: string;
}

export class SphereView {
  yaw = 0.6;
  pitch = 0.32;
  private shape: ThreeBodyShape | null = null;
  private markers: { label: string; s: V3; kind: "collision" | "euler" | "lagrange" }[] = [];

  setMasses(masses: readonly number[]): void {
    this.shape = new ThreeBodyShape(masses);
    const sp = this.shape.specialPoints();
    this.markers = [
      ...sp.collisions.map((c) => ({ label: `${c.pair[0] + 1}${c.pair[1] + 1}`, s: c.s as V3, kind: "collision" as const })),
      ...sp.euler.map((e) => ({ label: "", s: e.s as V3, kind: "euler" as const })),
      ...sp.lagrange.map((l) => ({ label: "", s: l.s as V3, kind: "lagrange" as const })),
    ];
  }

  /** Shape vectors (3 per point) of positions given as a flat list of 6-tuples. */
  shapesOf(path: readonly number[], out: number[], minStep = 0): void {
    if (this.shape === null) return;
    const q = new Float64Array(6), s: V3 = [0, 0, 0];
    for (let j = 0; j + 6 <= path.length; j += 6) {
      for (let k = 0; k < 6; k++) q[k] = path[j + k]!;
      this.shape.shape(q, s);
      // Keep a point only once the curve has moved on (about a pixel and a half on screen).
      const n = out.length;
      if (minStep > 0 && n >= 3 && Math.hypot(s[0] - out[n - 3]!, s[1] - out[n - 2]!, s[2] - out[n - 1]!) < minStep) continue;
      out.push(s[0], s[1], s[2]);
    }
  }

  /** Screen offset (unit sphere) and depth (> 0: facing us) of a shape vector. */
  private project(s0: number, s1: number, s2: number): V3 {
    const X = s0, Y = s2, Z = -s1;
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const x1 = cy * X + sy * Z, z1 = -sy * X + cy * Z;
    const y2 = cp * Y - sp * z1, z2 = sp * Y + cp * z1;
    return [x1, -y2, z2];
  }

  draw(ctx: CanvasRenderingContext2D, cx: number, cy: number, R: number, dpr: number, st: SphereStyle,
    traced: readonly number[], trail: readonly number[], current: V3 | null): void {
    // The ball: paper, a soft limb, the equator (collinear shapes).
    const g = ctx.createRadialGradient(cx - 0.35 * R, cy - 0.4 * R, 0.1 * R, cx, cy, R);
    g.addColorStop(0, "rgba(255,255,255,0.5)");
    g.addColorStop(0.7, "rgba(255,255,255,0.0)");
    g.addColorStop(1, "rgba(120,110,95,0.07)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.fill();
    ctx.strokeStyle = st.border; ctx.lineWidth = 1 * dpr; ctx.stroke();

    const circle = (f: (u: number) => V3, front: boolean, dash: number[]) => {
      ctx.setLineDash(dash.map((d) => d * dpr));
      ctx.beginPath();
      let pen = false;
      for (let i = 0; i <= 180; i++) {
        const [a, b, c] = f((i / 180) * 2 * Math.PI), [x, y, z] = this.project(a, b, c);
        if ((z >= 0) !== front) { pen = false; continue; }
        if (pen) ctx.lineTo(cx + R * x, cy + R * y); else ctx.moveTo(cx + R * x, cy + R * y);
        pen = true;
      }
      ctx.stroke();
      ctx.setLineDash([]);
    };
    ctx.strokeStyle = st.secondary;
    ctx.globalAlpha = 0.25; ctx.lineWidth = 1 * dpr;
    circle((u) => [Math.cos(u), Math.sin(u), 0], false, [2, 4]);
    ctx.globalAlpha = 0.55;
    circle((u) => [Math.cos(u), Math.sin(u), 0], true, []);
    ctx.globalAlpha = 1;

    // The traced shape curve: back half faint, front half in ink.
    const runs = (pts: readonly number[], width: number, color: string, alphaFront: number, alphaBack: number) => {
      ctx.strokeStyle = color; ctx.lineWidth = width * dpr; ctx.lineJoin = "round"; ctx.lineCap = "round";
      for (const front of [false, true]) {
        ctx.globalAlpha = front ? alphaFront : alphaBack;
        ctx.beginPath();
        let pen = false;
        for (let j = 0; j + 3 <= pts.length; j += 3) {
          const [x, y, z] = this.project(pts[j]!, pts[j + 1]!, pts[j + 2]!);
          if ((z >= 0) !== front) { pen = false; continue; }
          if (pen) ctx.lineTo(cx + R * x, cy + R * y); else ctx.moveTo(cx + R * x, cy + R * y);
          pen = true;
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };
    runs(traced, 1.1, st.ink, 0.62, 0.16);
    runs(trail, 2.6, st.trail, 1, 0.35);

    // Special points.
    ctx.font = `italic ${14 * dpr}px 'EB Garamond', Georgia, serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (const m of this.markers) {
      const [x, y, z] = this.project(m.s[0], m.s[1], m.s[2]);
      const px = cx + R * x, py = cy + R * y, a = z >= 0 ? 1 : 0.3;
      ctx.globalAlpha = a;
      if (m.kind === "collision") {
        const r = 3.5 * dpr;
        ctx.strokeStyle = st.ink; ctx.lineWidth = 1.2 * dpr;
        ctx.beginPath(); ctx.moveTo(px - r, py - r); ctx.lineTo(px + r, py + r); ctx.moveTo(px - r, py + r); ctx.lineTo(px + r, py - r); ctx.stroke();
        ctx.fillStyle = st.secondary;
        if (z >= -0.2) ctx.fillText(m.label, px + 1.4 * (px - cx) / R * 14 * dpr, py + 1.4 * (py - cy) / R * 14 * dpr - 2 * dpr);
      } else {
        ctx.fillStyle = m.kind === "lagrange" ? st.ink : st.secondary;
        ctx.beginPath(); ctx.arc(px, py, (m.kind === "lagrange" ? 3 : 2.2) * dpr, 0, 2 * Math.PI); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    if (current !== null) {
      const [x, y, z] = this.project(current[0], current[1], current[2]);
      ctx.globalAlpha = z >= 0 ? 1 : 0.45;
      ctx.fillStyle = st.bg; ctx.beginPath(); ctx.arc(cx + R * x, cy + R * y, 5.5 * dpr, 0, 2 * Math.PI); ctx.fill();
      ctx.fillStyle = st.trail; ctx.beginPath(); ctx.arc(cx + R * x, cy + R * y, 4 * dpr, 0, 2 * Math.PI); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  shapeOf(q: Float64Array): V3 | null {
    if (this.shape === null) return null;
    const s: V3 = [0, 0, 0];
    this.shape.shape(q, s);
    return s;
  }
}
