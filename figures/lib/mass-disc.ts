// The disc of triangle shapes at any masses: the mass-weighted shape sphere (src/coords/shape.ts) seen from
// above its pole, equal-area (the paper's choice) or orthographic, turned so that B13 is at the top and
// B12 next clockwise. Bodies are named by mass: 1 the lightest, 3 the next, 2 the heaviest.

import { ThreeBodyShape } from "../../src/index.ts";
import { colorOfName, INK, PAPER } from "./style.ts";
import { attrs } from "./svg.ts";
import type { Sample, Sampler } from "./word-map.ts";

/** The paper's name of each of a run's bodies (code order), by mass: 1 the lightest, 3 the next, 2 the heaviest. */
export function namesByMass(m: readonly number[]): number[] {
  const order = [0, 1, 2].sort((a, b) => m[a]! - m[b]! || a - b), name = [0, 0, 0];
  [1, 3, 2].forEach((c, r) => { name[order[r]!] = c; });
  return name;
}

/**
 * The disc of a row: the mass-weighted shape sphere at `masses` (code bodies, paper names `name`),
 * projected from above its pole (L only for equal masses) and turned so that B13 is at the top and B12 next clockwise. `word`
 * gives the sample at a shape s of that sphere.
 */
export function massDisc(masses: number[], name: number[], word: (s: [number, number, number]) => Sample | null = () => null, PROJ: "ortho" | "area" = "area") {
  const W = new ThreeBodyShape(masses as [number, number, number]);
  const theta = (pair: [number, number]) => {
    const c = W.specialPoints().collisions.find((c) => pair.every((n) => c.pair.some((b) => name[b] === n)))!;
    return Math.atan2(c.s[1], c.s[0]);
  };
  const t13 = theta([1, 3]), t12 = theta([1, 2]), t23 = theta([2, 3]);
  const cw = (sigma: number, t: number) => (((-sigma * (t - t13)) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const sigma = cw(1, t12) < cw(1, t23) ? 1 : -1;
  /** The disc angle (from +X, counterclockwise) of a sphere angle. */
  const discAngle = (t: number) => Math.PI / 2 + sigma * (t - t13);
  const sampler: Sampler = (u, v) => {
    const X = 2 * u - 1, Y = 1 - 2 * v, r2 = X * X + Y * Y;
    if (r2 > 1) return null;
    const r = Math.sqrt(r2), s3 = PROJ === "area" ? 1 - r2 : Math.sqrt(1 - r2), rho = PROJ === "area" ? r * Math.sqrt(2 - r2) : r;
    const t = t13 + sigma * (Math.atan2(Y, X) - Math.PI / 2);
    return word([rho * Math.cos(t), rho * Math.sin(t), s3]);
  };
  /** The rim: an arc between each two collisions in the color of the body they share, and the collisions as dots. */
  const rim = (left: number, top: number, D: number): string[] => {
    const cx = left + D / 2, cy = top + D / 2, R = D / 2, out: string[] = [];
    const at = (a: number) => `${(cx + R * Math.cos(a)).toFixed(2)},${(cy - R * Math.sin(a)).toFixed(2)}`;
    const pairs: [number, number][] = [[1, 3], [1, 2], [2, 3]];
    const a = new Map(pairs.map((p) => [p.join(""), discAngle(theta(p))]));
    for (const [p, q, b] of [["13", "12", 1], ["12", "23", 2], ["23", "13", 3]] as const) {
      const a0 = a.get(p)!, a1 = a.get(q)!, other = a.get(["13", "12", "23"].find((k) => k !== p && k !== q)!)!;
      // The arc from a0 to a1 that does not pass the third collision.
      const ccw = (x: number) => (((x - a0) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      const sweep = ccw(other) > ccw(a1) ? 0 : 1, span = sweep === 0 ? ccw(a1) : 2 * Math.PI - ccw(a1);
      out.push(`<path d="M${at(a0)}A${R.toFixed(2)},${R.toFixed(2)} 0 ${span > Math.PI ? 1 : 0} ${sweep} ${at(a1)}"${attrs({ fill: "none", stroke: colorOfName(b), "stroke-width": 1.4 })}/>`);
    }
    // The Euler points (where they are at these masses), in the color of the body in the middle, and L at the center.
    for (const e of W.specialPoints().euler) {
      const t = discAngle(Math.atan2(e.s[1], e.s[0]));
      out.push(`<circle${attrs({ cx: cx + R * Math.cos(t), cy: cy - R * Math.sin(t), r: 1.2, fill: colorOfName(name[e.middle]!), stroke: PAPER, "stroke-width": 0.4 })}/>`);
    }
    // L is the pole only for equal masses: at other masses it sits off the center, where the sectors meet.
    const l = W.specialPoints().lagrange.find((p) => p.s[2] > 0)!.s, rl = PROJ === "area" ? Math.sqrt(1 - l[2]) : Math.hypot(l[0], l[1]), tl = discAngle(Math.atan2(l[1], l[0]));
    out.push(`<circle${attrs({ cx: cx + R * rl * Math.cos(tl), cy: cy - R * rl * Math.sin(tl), r: 1.1, fill: INK, stroke: PAPER, "stroke-width": 0.4 })}/>`);
    for (const t of a.values()) out.push(`<circle${attrs({ cx: cx + R * Math.cos(t), cy: cy - R * Math.sin(t), r: 1.2, fill: INK, stroke: PAPER, "stroke-width": 0.4 })}/>`);
    return out;
  };
  /** The unit-disc point (X right, Y up) of a shape s of this sphere; the lower hemisphere folds onto the upper (the mirror image). */
  const toDisc = (s: readonly number[]): [number, number] => {
    const s3 = Math.abs(s[2]!), r = PROJ === "area" ? Math.sqrt(Math.max(0, 1 - s3)) : Math.hypot(s[0]!, s[1]!), t = discAngle(Math.atan2(s[1]!, s[0]!));
    return [r * Math.cos(t), r * Math.sin(t)];
  };
  /** A shape s of this sphere, turned as the disc is (B13 toward the top of the disc, B12 next clockwise), still on the sphere: for 3D pictures. */
  const turn = (s: readonly number[]): [number, number, number] => {
    const rho = Math.hypot(s[0]!, s[1]!), t = discAngle(Math.atan2(s[1]!, s[0]!));
    return [rho * Math.cos(t), rho * Math.sin(t), s[2]!];
  };
  return { sampler, rim, toDisc, turn, shape: W };
}

