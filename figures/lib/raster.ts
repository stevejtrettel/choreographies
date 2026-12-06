// Helpers for rasters that show a region cut into pieces: where each piece has
// room for a label, the connected parts of the pieces, and embedding an image
// in an SVG.

import { encodePng, type Image } from "./png.ts";

export interface PartitionGrid {
  /** Size of the fine grid. */
  readonly width: number;
  readonly height: number;
  /** Which piece each sample is in. 0: unknown (drawn in `blank`, never bordered). */
  readonly id: Float64Array;
  /** 1 where the sample is inside the region, 0 outside (transparent). */
  readonly inside: Uint8Array;
}

/** An image as a data: URL, for an SVG <image>. */
export const dataUrl = (image: Image): string => `data:image/png;base64,${encodePng(image).toString("base64")}`;

export interface Roomiest { readonly x: number; readonly y: number; readonly room: number }

/**
 * For each piece, its roomiest spot: the sample farthest from every other
 * piece and from the edge of the region, with that distance (in samples).
 * A label fits there if the distance is large enough.
 */
export function roomiestSpots(grid: PartitionGrid): Map<number, Roomiest> {
  const { width: W, height: H, id, inside } = grid, d = roomField(grid);
  const piece = (i: number) => (inside[i] === 1 ? id[i]! : -1);
  const best = new Map<number, Roomiest>();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, p = piece(i);
    if (p <= 0) continue;
    const b = best.get(p);
    if (b === undefined || d[i]! > b.room) best.set(p, { x, y, room: d[i]! });
  }
  return best;
}

/** For each sample, its distance (in samples) to the nearest sample of another piece or the region's edge. */
export function roomField(grid: PartitionGrid): Float32Array {
  const { width: W, height: H, id, inside } = grid;
  const d = new Float32Array(W * H);
  const piece = (i: number) => (inside[i] === 1 ? id[i]! : -1);
  // Distance to the nearest sample of another piece, by two sweeps (a chamfer
  // distance: steps to side neighbors cost 1, to diagonal neighbors √2).
  const INF = 1e9, D = Math.SQRT2;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, p = piece(i);
    let v = INF;
    if (p <= 0 || x === 0 || y === 0 || x === W - 1 || y === H - 1) v = 0;
    else {
      if (piece(i - 1) !== p || piece(i - W) !== p) v = 1;
      else v = Math.min(d[i - 1]! + 1, d[i - W]! + 1, d[i - W - 1]! + D, d[i - W + 1]! + D);
    }
    d[i] = v;
  }
  for (let y = H - 2; y > 0; y--) for (let x = W - 2; x > 0; x--) {
    const i = y * W + x, p = piece(i);
    if (p <= 0) continue;
    if (piece(i + 1) !== p || piece(i + W) !== p) d[i] = Math.min(d[i]!, 1);
    else d[i] = Math.min(d[i]!, d[i + 1]! + 1, d[i + W]! + 1, d[i + W + 1]! + D, d[i + W - 1]! + D);
  }
  return d;
}

/**
 * Split the pieces into their connected parts: a grid like `grid` whose ids
 * number the parts 1, 2, 3, … (0 stays 0), and for each part the id of the
 * piece it belongs to. Two samples are connected when they share a side.
 */
export function connectedParts(grid: PartitionGrid): { parts: PartitionGrid; pieceOf: number[] } {
  const { width: W, height: H, id, inside } = grid;
  const part = new Float64Array(W * H), pieceOf: number[] = [0];
  const stack = new Int32Array(W * H);
  for (let start = 0; start < W * H; start++) {
    if (part[start] !== 0 || inside[start] === 0 || id[start] === 0) continue;
    const piece = id[start]!, label = pieceOf.length;
    pieceOf.push(piece);
    // Flood fill from `start`, with an explicit stack (recursion would overflow).
    let top = 0;
    stack[top++] = start; part[start] = label;
    while (top > 0) {
      const i = stack[--top]!, x = i % W;
      const visit = (j: number) => {
        if (part[j] === 0 && inside[j] === 1 && id[j] === piece) { part[j] = label; stack[top++] = j; }
      };
      if (x > 0) visit(i - 1);
      if (x < W - 1) visit(i + 1);
      if (i >= W) visit(i - W);
      if (i < W * (H - 1)) visit(i + W);
    }
  }
  return { parts: { width: W, height: H, id: part, inside }, pieceOf };
}

/** Every `stride`-th sample of a grid in each direction: a coarser copy, for work that needs no detail. */
export function coarsen(grid: PartitionGrid, stride: number): PartitionGrid {
  const w = Math.floor(grid.width / stride), h = Math.floor(grid.height / stride);
  const id = new Float64Array(w * h), inside = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * stride * grid.width + x * stride;
    id[y * w + x] = grid.id[i]!; inside[y * w + x] = grid.inside[i]!;
  }
  return { width: w, height: h, id, inside };
}
