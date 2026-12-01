// Drawing on a sphere, seen from far away (orthographic projection): curves are
// cut into the part on the near side and the part on the far side, so the far
// side can be drawn dashed or faint.

import { n } from "./svg.ts";

export type Vec3 = readonly [number, number, number];

export interface SphereView {
  /** Page position of the center and the radius, in points. */
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
  /** A point of the unit sphere → page [x, y] and depth (> 0: near side). */
  project(s: Vec3): [number, number, number];
  /** Path data of a curve on the sphere, split into its near and far parts. */
  curve(points: readonly Vec3[]): { near: string; far: string };
  /** The great circle whose plane has the given normal. */
  greatCircle(normal: Vec3): { near: string; far: string };
  /** The arc of a great circle from a to b (the short way). */
  arc(a: Vec3, b: Vec3): { near: string; far: string };
}

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Vec3): Vec3 => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };

/**
 * A view of the unit sphere from the direction with the given longitude and
 * latitude (degrees), with the sphere's north pole (0, 0, 1) up on the page.
 */
export function sphereView(cx: number, cy: number, radius: number, longitude: number, latitude: number): SphereView {
  const lon = (longitude * Math.PI) / 180, lat = (latitude * Math.PI) / 180;
  // An orthonormal frame: `toward` points at the viewer, `right` and `up` span the page.
  const toward: Vec3 = [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
  const right = unit(cross([0, 0, 1], toward));
  const up = cross(toward, right);

  const project = (s: Vec3): [number, number, number] =>
    [cx + radius * dot(s, right), cy - radius * dot(s, up), dot(s, toward)];

  const curve = (points: readonly Vec3[]): { near: string; far: string } => {
    let near = "", far = "";
    let previous: [number, number, number] | null = null, previousPoint: Vec3 | null = null;
    for (const s of points) {
      const p = project(s);
      if (previous === null || previousPoint === null) {
        if (p[2] >= 0) near += `M${n(p[0])},${n(p[1])}`; else far += `M${n(p[0])},${n(p[1])}`;
      } else if ((p[2] >= 0) === (previous[2] >= 0)) {
        if (p[2] >= 0) near += `L${n(p[0])},${n(p[1])}`; else far += `L${n(p[0])},${n(p[1])}`;
      } else {
        // The segment crosses the horizon: end one part there and start the other.
        const u = previous[2] / (previous[2] - p[2]);
        const h = project(unit([
          previousPoint[0] + u * (s[0] - previousPoint[0]),
          previousPoint[1] + u * (s[1] - previousPoint[1]),
          previousPoint[2] + u * (s[2] - previousPoint[2]),
        ]));
        const H = `${n(h[0])},${n(h[1])}`, P = `${n(p[0])},${n(p[1])}`;
        if (p[2] >= 0) { far += `L${H}`; near += `M${H}L${P}`; } else { near += `L${H}`; far += `M${H}L${P}`; }
      }
      previous = p; previousPoint = s;
    }
    return { near, far };
  };

  const arcPoints = (a: Vec3, b: Vec3, angle: number): Vec3[] => {
    // b′: the unit vector perpendicular to a in the plane of a and b.
    const bp = unit([b[0] - dot(a, b) * a[0], b[1] - dot(a, b) * a[1], b[2] - dot(a, b) * a[2]]);
    const steps = Math.max(2, Math.ceil((angle / Math.PI) * 180));
    return Array.from({ length: steps + 1 }, (_, i) => {
      const t = (i / steps) * angle, c = Math.cos(t), s = Math.sin(t);
      return [c * a[0] + s * bp[0], c * a[1] + s * bp[1], c * a[2] + s * bp[2]] as Vec3;
    });
  };

  return {
    cx, cy, radius, project, curve,
    greatCircle: (normal) => {
      const nn = unit(normal);
      const a = unit(cross(nn, Math.abs(nn[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
      return curve(arcPoints(a, cross(nn, a), 2 * Math.PI));
    },
    arc: (a, b) => curve(arcPoints(unit(a), unit(b), Math.acos(Math.max(-1, Math.min(1, dot(unit(a), unit(b))))))),
  };
}
