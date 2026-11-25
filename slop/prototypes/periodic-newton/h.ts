// H_k(x, y): the shape velocity (ẋ′, ẏ′) at the k-th return to the section (k-th peak of I)
// of the rest start (x, y). Zero at a periodic brake orbit. See NOTES.md §4.

import { sectionRun, type SectionPoint } from "../../../src/sections/brake-342.ts";

/** The k-th return (x′, y′, ẋ′, ẏ′) of the rest start (x, y). Throws if the run stops first. */
export function kthReturn(x: number, y: number, k: number, tol = 1e-13): SectionPoint {
  const run = sectionRun(x, y, k, { tol });
  const p = run.points[k];
  if (!p) throw new Error(`(${x}, ${y}): stopped (${run.stopped}) after ${run.points.length - 1} returns`);
  return p;
}

/** H_k(x, y) = (ẋ′, ẏ′) at the k-th return. */
export function H(x: number, y: number, k: number, tol = 1e-13): [number, number] {
  const p = kthReturn(x, y, k, tol);
  return [p[2], p[3]];
}
