// Web Worker: the full section run of one start (sectionRun of ../eight-section/core.ts, Simó's
// 30 000 passages and stops), so the whole torus shows a couple of seconds after a click while the
// animation is still at its first iterates.
// In: { token, x, y, passages? (default 30 000) }. Out: { token, points: Float32Array [ẋ₂, ẏ₂, ẋ₃, ẏ₃]…, stopped, iterates, passages }.

import { sectionRun } from "../eight-section/core.ts";

self.onmessage = (e: MessageEvent<{ token: number; x: number; y: number; passages?: number }>) => {
  const { token, x, y, passages = 30000 } = e.data;
  const run = sectionRun(x, y, passages);
  const points = new Float32Array(4 * run.points.length);
  run.points.forEach((p, k) => points.set(p, 4 * k));
  (self as unknown as Worker).postMessage({ token, points, stopped: run.stopped, iterates: run.points.length - 1, passages: run.passages }, [points.buffer]);
};
