// The survey's starts (pack.ts writes them): a table of starts (true position, returns survived, how
// it ended, crossings, survey id) and the scene's lattice of indices into it, saying which start each
// cell shows (a coarse start fills a block of cells; empty cells have none).

import type { Fate, Grid, Scene } from "./scene.ts";

export interface Start { readonly x: number; readonly y: number; readonly returns: number; readonly fate: Fate; readonly crossings: number; readonly id: number }

const FATES: readonly Fate[] = ["stable", "collision", "escape", "other"];

export class Starts {
  readonly grid: Grid;
  private readonly xy: Float64Array;
  private readonly info: Int32Array;
  private readonly index: Int32Array;

  private constructor(grid: Grid, xy: Float64Array, info: Int32Array, index: Int32Array) {
    this.grid = grid; this.xy = xy; this.info = info; this.index = index;
  }

  /** The packed starts of a scene, or none at all if it has no data (then everything is computed live). */
  static async load(scene: Scene): Promise<Starts> {
    const G = scene.grid;
    if (!scene.data) return new Starts(G, new Float64Array(0), new Int32Array(0), new Int32Array(G.nx * G.ny).fill(-1));
    const buf = await (await fetch(new URL(scene.data.starts, location.href))).arrayBuffer(), N = new Int32Array(buf, 0, 1)[0]!;
    return new Starts(G, new Float64Array(buf, 8, 2 * N), new Int32Array(buf, 8 + 16 * N, 4 * N), new Int32Array(buf, 8 + 32 * N, G.nx * G.ny));
  }

  /** The start shown in lattice cell (i, j), or null (outside the lattice, or no start there). */
  cell(i: number, j: number): Start | null {
    const G = this.grid;
    if (i < 0 || i >= G.nx || j < 0 || j >= G.ny) return null;
    const k = this.index[j * G.nx + i]!;
    if (k < 0) return null;
    return { x: this.xy[2 * k]!, y: this.xy[2 * k + 1]!, returns: this.info[4 * k]!, fate: FATES[this.info[4 * k + 1]!] ?? "other", crossings: this.info[4 * k + 2]!, id: this.info[4 * k + 3]! };
  }

  /** The start shown at the plane point (x, y), or null. */
  at(x: number, y: number): Start | null {
    const G = this.grid;
    return this.cell(Math.round((x - G.x0) / G.step), Math.round((y - G.y0) / G.step));
  }
}
