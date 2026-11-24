// A brake orbit from the stable region, shown from a little before its rest to well after (NOTES.md).
// ?x=…&y=… picks the rest (C at (x, y), A and B at ∓½, scaled to the energy); default a stable one.
// Only the forward run is integrated: a brake orbit retraces itself backward, q(−t) = q(t).

import { freeFallStart } from "../../../src/index.ts";
import { ENERGY, makeStepper, system } from "../section/core.ts";

const P = new URLSearchParams(location.search);
const X = Number(P.get("x") ?? 0.07475), Y = Number(P.get("y") ?? 0.02925);
const BEFORE = Number(P.get("before") ?? 1.5); // time shown before the rest
const AFTER = Number(P.get("after") ?? 60); //    time shown after it
const DT = 0.001, TRAIL = 1.2; //                  sample spacing; trail length (time)
const COLORS = ["#8fb6ea", "#f07c48", "#e5b45f"], RADII = [3, 4, 2].map((m) => 3 + 2.2 * Math.cbrt(m));

// Forward samples of the full state (q, v) at k DT, k = 0 … AFTER/DT, from the stepper's dense output.
const n = Math.ceil(AFTER / DT) + 1, Q = new Float64Array(12 * n);
{
  const st = makeStepper("switching", 1e-12), y0 = freeFallStart(system, X, Y, ENERGY).y0, out = new Float64Array(12);
  st.reset(0, y0);
  let k = 0;
  while (k < n) {
    if (st.step(AFTER + DT) !== "ok") break;
    while (k < n && k * DT <= st.t) { st.interpolate(k * DT, out); Q.set(out, 12 * k); k++; }
  }
}
/** Positions at time t: cubic through the neighboring samples' positions and velocities
 *  (negative t: the mirror, q(−t) = q(t)). */
const at = (t: number, o: number[]) => {
  const u = Math.min(n - 1, Math.abs(t) / DT), k = Math.min(n - 2, Math.floor(u)), f = u - k;
  const h00 = (1 + 2 * f) * (1 - f) ** 2, h10 = f * (1 - f) ** 2, h01 = f * f * (3 - 2 * f), h11 = f * f * (f - 1);
  const a = 12 * k, b = 12 * (k + 1);
  for (let i = 0; i < 6; i++) o[i] = h00 * Q[a + i]! + h10 * DT * Q[a + 6 + i]! + h01 * Q[b + i]! + h11 * DT * Q[b + 6 + i]!;
  return o;
};

let extent = 0;
for (let k = 0; k < n; k++) for (let i = 0; i < 6; i++) extent = Math.max(extent, Math.abs(Q[12 * k + i]!));

const canvas = document.getElementById("c") as HTMLCanvasElement, g = canvas.getContext("2d")!;
const info = document.getElementById("info")!, speedEl = document.getElementById("speed") as HTMLInputElement;
let t = -BEFORE, playing = true, last = performance.now();
document.getElementById("play")!.onclick = (e) => { playing = !playing; (e.target as HTMLElement).textContent = playing ? "pause" : "play"; };
document.getElementById("restart")!.onclick = () => { t = -BEFORE; };

function frame(now: number) {
  const speed = 0.5 * 10 ** Number(speedEl.value); // time units per second
  if (playing) t = Math.min(AFTER, t + speed * Math.min(0.05, (now - last) / 1000));
  last = now;
  const w = (canvas.width = canvas.clientWidth * devicePixelRatio), h = (canvas.height = canvas.clientHeight * devicePixelRatio);
  const s = (0.45 * Math.min(w, h)) / extent, cx = w / 2, cy = h / 2, px = (x: number) => cx + s * x, py = (y: number) => cy - s * y;
  g.fillStyle = "#1b1a18"; g.fillRect(0, 0, w, h);
  const p: number[] = [];
  // Trails: through every sample in the last TRAIL of time (fixed vertices, so the curve doesn't
  // shimmer as t moves), ending at the interpolated current position.
  const t0 = Math.max(-BEFORE, t - TRAIL), ts: number[] = [t0];
  for (let j = Math.ceil(t0 / DT); j * DT < t; j++) if (j * DT > t0) ts.push(j * DT);
  ts.push(t);
  // Subdivide (along the cubic) wherever a body would jump more than ~1 px between vertices: close passes.
  const fine: number[] = [ts[0]!];
  for (let j = 1; j < ts.length; j++) {
    const a = at(ts[j - 1]!, []), b = at(ts[j]!, []);
    let d = 0; for (let i = 0; i < 6; i++) d = Math.max(d, s * Math.abs(b[i]! - a[i]!));
    const m = Math.min(64, Math.ceil(d / (1 * devicePixelRatio)));
    for (let q = 1; q < m; q++) fine.push(ts[j - 1]! + ((ts[j]! - ts[j - 1]!) * q) / m);
    fine.push(ts[j]!);
  }
  ts.length = 0; ts.push(...fine);
  const pts = ts.map((tt) => at(tt, []));
  // Fade in 24 continuous pieces (one path each: no overlapping joints to bead).
  g.lineWidth = 1.5 * devicePixelRatio; g.lineCap = "butt"; g.lineJoin = "round";
  const PIECES = 24, per = Math.max(1, Math.ceil((pts.length - 1) / PIECES));
  for (let b = 0; b < 3; b++) {
    g.strokeStyle = COLORS[b]!;
    for (let j0 = 0; j0 < pts.length - 1; j0 += per) {
      const j1 = Math.min(pts.length - 1, j0 + per);
      g.globalAlpha = ((ts[j1]! - t0) / (t - t0 || 1)) ** 1.5;
      g.beginPath(); g.moveTo(px(pts[j0]![2 * b]!), py(pts[j0]![2 * b + 1]!));
      for (let j = j0 + 1; j <= j1; j++) g.lineTo(px(pts[j]![2 * b]!), py(pts[j]![2 * b + 1]!));
      g.stroke();
    }
  }
  g.globalAlpha = 1;
  at(t, p);
  // The triangle, brightest at the rest.
  const glow = Math.exp(-((t / 0.25) ** 2));
  g.strokeStyle = `rgba(236, 231, 220, ${0.15 + 0.6 * glow})`; g.lineWidth = (1 + 2 * glow) * devicePixelRatio;
  g.beginPath(); g.moveTo(px(p[0]!), py(p[1]!)); g.lineTo(px(p[2]!), py(p[3]!)); g.lineTo(px(p[4]!), py(p[5]!)); g.closePath(); g.stroke();
  for (let b = 0; b < 3; b++) { g.fillStyle = COLORS[b]!; g.beginPath(); g.arc(px(p[2 * b]!), py(p[2 * b + 1]!), RADII[b]! * devicePixelRatio, 0, 2 * Math.PI); g.fill(); }
  info.textContent = `C at rest at (${X}, ${Y})   t = ${t.toFixed(2)}${Math.abs(t) < 0.05 ? "   at rest" : ""}`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
