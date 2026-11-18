// The syzygy map (data/syzygy-map/, written by figures/compute-syzygy-map.ts):
// the collinear shape of the k-th syzygy of a free-fall start.

import { readFileSync } from "node:fs";

import { decodePng } from "./png.ts";

const DIR = new URL("../../data/syzygy-map/", import.meta.url);

interface Meta {
  readonly spacing: number; readonly nx: number; readonly ny: number; readonly syzygies: number;
  readonly logMin: number; readonly logMax: number;
}

export class SyzygyMap {
  readonly meta: Meta;
  /** Per syzygy: log10 ρ at each grid start (NaN where there is none), row 0 at the top. */
  private readonly layers = new Map<number, Float32Array>();

  constructor() {
    this.meta = JSON.parse(readFileSync(new URL("meta.json", DIR), "utf8")) as Meta;
  }

  private layer(k: number): Float32Array {
    let layer = this.layers.get(k);
    if (layer === undefined) {
      if (k < 1 || k > this.meta.syzygies) throw new RangeError(`the syzygy map has syzygies 1 to ${this.meta.syzygies}, not ${k}`);
      const { data } = decodePng(readFileSync(new URL(`syzygy-${k}.png`, DIR)));
      const { logMin, logMax } = this.meta;
      layer = new Float32Array(data.length / 3);
      for (let i = 0; i < layer.length; i++) {
        layer[i] = data[3 * i] === 0 ? Number.NaN : logMin + (((data[3 * i + 1]! << 8) | data[3 * i + 2]!) / 65535) * (logMax - logMin);
      }
      this.layers.set(k, layer);
    }
    return layer;
  }

  /**
   * log10 ρ of the k-th syzygy of the start (x, y), where ρ says how the middle
   * body divides the segment between the other two: its distance to the nearer
   * one over the whole segment, from 1/2 (midway, the Euler configuration)
   * down to 0 (a binary collision). Interpolated between the four grid starts
   * around (x, y); NaN where unknown.
   *
   * ρ is continuous across the borders of the cylinder sets: at a border the
   * syzygy is a collision, with ρ → 0 from both sides.
   */
  logRatio(x: number, y: number, k: number): number {
    const { spacing, nx, ny } = this.meta, layer = this.layer(k);
    const u = x / spacing - 0.5, v = y / spacing - 0.5, i0 = Math.floor(u), j0 = Math.floor(v), fu = u - i0, fv = v - j0;
    let sum = 0, weight = 0;
    for (let dj = 0; dj <= 1; dj++) for (let di = 0; di <= 1; di++) {
      const i = Math.min(nx - 1, Math.max(0, i0 + di)), j = Math.min(ny - 1, Math.max(0, j0 + dj));
      const value = layer[(ny - 1 - j) * nx + i]!;
      if (Number.isNaN(value)) continue;
      const w = (di === 1 ? fu : 1 - fu) * (dj === 1 ? fv : 1 - fv);
      sum += w * value; weight += w;
    }
    return weight < 1e-6 ? Number.NaN : sum / weight;
  }

  /** All the values of log10 ρ of syzygy k on the grid (for choosing a scale). */
  values(k: number): Float32Array { return this.layer(k).filter((v) => !Number.isNaN(v)); }
}
