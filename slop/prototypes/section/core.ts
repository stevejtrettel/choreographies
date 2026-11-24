// The computation moved to src/sections/brake-342.ts (re-exported here); the PNG helpers stay.
export * from "../../../src/sections/brake-342.ts";

/** Mean turn per step (in turns) of the points (a, b) about (a0, b0), axes scaled by their spread. */
export function rotation(pts: [number, number][], a0: number, b0 = 0): number {
  const sa = Math.max(...pts.map((p) => Math.abs(p[0] - a0))) || 1, sb = Math.max(...pts.map((p) => Math.abs(p[1] - b0))) || 1;
  let total = 0, prev = Math.atan2((pts[0]![1] - b0) / sb, (pts[0]![0] - a0) / sa);
  for (const [a, b] of pts.slice(1)) {
    const ang = Math.atan2((b - b0) / sb, (a - a0) / sa);
    let d = ang - prev;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    total += d; prev = ang;
  }
  return Math.abs(total / (2 * Math.PI * (pts.length - 1)));
}

/** A white RGB canvas of side-by-side square panels, each with its own frame. */
export class Panels {
  readonly W: number; readonly H: number; readonly size: number; readonly rgb: Uint8Array;
  constructor(count: number, size = 700) {
    this.size = size; this.W = count * size; this.H = size;
    this.rgb = new Uint8Array(this.W * this.H * 3).fill(255);
    for (let k = 1; k < count; k++) for (let j = 0; j < size; j++) this.rgb.set([120, 120, 120], 3 * (j * this.W + k * size));
  }
  /** Map panel k's (a, b) to pixels: center (a0, b0), half-widths ra, rb. Returns a plot function. */
  frame(k: number, a0: number, b0: number, ra: number, rb: number) {
    const pad = 30, S = this.size, W = this.W, rgb = this.rgb;
    const X = (a: number) => Math.round(k * S + pad + ((a - a0 + ra) / (2 * ra)) * (S - 2 * pad));
    const Y = (b: number) => Math.round(pad + ((b0 + rb - b) / (2 * rb)) * (S - 2 * pad));
    for (let i = 1; i < S; i++) rgb.set([220, 220, 220], 3 * (Y(b0) * W + k * S + i));
    for (let j = 0; j < S; j++) rgb.set([220, 220, 220], 3 * (j * W + X(a0)));
    return (a: number, b: number, c: number[], r = 0, square = true) => {
      const x0 = X(a), y0 = Y(b);
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (!square && dx * dx + dy * dy > r * r) continue;
        const xx = x0 + dx, yy = y0 + dy;
        if (xx > k * S && xx < (k + 1) * S && yy >= 0 && yy < S) rgb.set(c, 3 * (yy * W + xx));
      }
    };
  }
}

export const PALETTE = [[31, 119, 180], [214, 39, 40], [44, 160, 44], [148, 103, 189], [255, 127, 14], [23, 190, 207], [140, 86, 75], [227, 119, 194], [127, 127, 127], [188, 189, 34]];
