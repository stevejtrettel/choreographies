// Tests for the free-fall symmetries (src/ics/free-fall-symmetry.ts).
//
// Bounds (measured 2026-12-02). Rounding: 1e-15, a few units in the last place of coordinates and
// of (x + 1/2)² + y² up to 1 (unit 2.2e-16).

import assert from "node:assert/strict";
import test from "node:test";

import { SyzygyDetector } from "../src/coords/syzygy.ts";
import { freeFallStart } from "../src/ics/free-fall.ts";
import { COPIES, foldFreeFall, unfoldFreeFall, unfoldWord } from "../src/ics/free-fall-symmetry.ts";
import { NBodySystem } from "../src/model/nbody.ts";
import { RegularizedStepper } from "../src/regularize/switching.ts";

const inTriangle = (x: number, y: number, eps = 1e-15) => x >= -eps && y >= -eps && (x + 0.5) ** 2 + y * y <= 1 + eps;
const PERMS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]] as const;

/** The point z' of the start whose body k is body perm[k] of the start at z, mirrored if asked. */
function image(x: number, y: number, perm: readonly number[], mirror: boolean): [number, number] {
  const qx = [-0.5, 0.5, x], qy = [0, 0, y];
  const [a, b, c] = perm as [number, number, number];
  const ux = qx[b]! - qx[a]!, uy = qy[b]! - qy[a]!, vx = qx[c]! - qx[a]!, vy = qy[c]! - qy[a]!, n = ux * ux + uy * uy;
  const X = -0.5 + (vx * ux + vy * uy) / n, Y = (vy * ux - vx * uy) / n;
  return [X, mirror ? -Y : Y];
}

/** Deterministic pseudo-random numbers in [0, 1) (Park–Miller, as in model-nbody.test.ts; no Math.random in tests). */
function uniform(seed: number): () => number {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}

test("folding lands in the census triangle, and is the identity there", () => {
  // Measured: no folded point outside the triangle at all (these 2000 points, and 20 runs of 2000
  // random ones); the identity is off by up to 5.6e-17.
  const rand = uniform(20261203);
  for (let i = 0; i < 2000; i++) {
    const x = 6 * rand() - 3, y = 6 * rand() - 3, f = foldFreeFall(x, y);
    assert.ok(inTriangle(f.x, f.y), `(${x}, ${y}) folds to (${f.x}, ${f.y})`);
  }
  for (const [x, y] of [[0.1, 0.2], [0.37, 0.21], [0.02, 0.8], [0.45, 0.3]] as const) {
    const f = foldFreeFall(x, y);
    assert.ok(Math.abs(f.x - x) < 1e-15 && Math.abs(f.y - y) < 1e-15 && f.perm.join() === "0,1,2" && !f.mirrored);
  }
});

test("all 12 images of a point fold back to it, with the relabeling that made them", () => {
  // Measured: 1.5e-16.
  for (const [x, y] of [[0.21, 0.43], [0.05, 0.62], [0.33, 0.12]] as const) {
    for (const perm of PERMS) for (const mirror of [false, true]) {
      const [X, Y] = image(x, y, perm, mirror), f = foldFreeFall(X, Y);
      assert.ok(Math.abs(f.x - x) < 1e-15 && Math.abs(f.y - y) < 1e-15, `image ${perm}${mirror ? " mirrored" : ""}: (${f.x}, ${f.y})`);
      assert.equal(f.mirrored, mirror);
      // Body k of the folded start is body perm[k] of the image, and body perm[k] of the
      // image is body k of (x, y): f.perm inverts perm.
      for (let k = 0; k < 3; k++) assert.equal(perm[f.perm[k]!], k);
    }
  }
});

test("the word at a point is the relabeled word of its folded point", () => {
  const system = new NBodySystem({ masses: [1, 1, 1] });
  const word = (x: number, y: number, n: number) => {
    const { y0 } = freeFallStart(system, x, y, -1);
    const s = new RegularizedStepper(system, { rtol: 1e-13, atol: 1e-13 });
    s.reset(0, y0);
    const d = new SyzygyDetector();
    d.begin(0, y0);
    let w = "";
    while (w.length < n && s.t < 100) { s.step(); for (const z of d.scan(s)) w += z.middle + 1; }
    return w.slice(0, n);
  };
  for (const [x, y] of [[1.3, 0.7], [-0.8, -0.4], [0.1, -1.6], [-2.5, 0.3], [0.9, -0.05]] as const) {
    const f = foldFreeFall(x, y);
    assert.equal(word(x, y, 15), unfoldWord(word(f.x, f.y, 15), f.perm), `(${x}, ${y})`);
  }
});

test("unfolding is the inverse of folding, copy by copy, and the 12 copies tile the plane", () => {
  // Measured: 1.5e-16; the nearest two copies are 0.10 apart (> 1e-6: distinct).
  for (const [x, y] of [[0.21, 0.43], [0.05, 0.62], [0.33, 0.12]] as const) {
    const images = COPIES.map(({ perm, mirrored }) => {
      const [X, Y] = unfoldFreeFall(x, y, perm, mirrored), f = foldFreeFall(X, Y);
      assert.ok(Math.abs(f.x - x) < 1e-15 && Math.abs(f.y - y) < 1e-15, `copy ${perm}${mirrored ? " mirrored" : ""}`);
      assert.equal(f.perm.join(), perm.join());
      assert.equal(f.mirrored, mirrored);
      return [X, Y];
    });
    // Twelve different points.
    for (let i = 0; i < 12; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(images[i]![0]! - images[j]![0]!, images[i]![1]! - images[j]![1]!) > 1e-6);
  }
});
