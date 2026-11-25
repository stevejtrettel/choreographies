// Newton's paths from the 3 × 3 grid starts around H1 (k = 7) and H2 (k = 8), as an animation.
//   node slop/prototypes/periodic-newton/animate.ts
// Writes output/periodic-newton/newton-paths.html (self-contained; open in a browser).

import { mkdirSync, writeFileSync } from "node:fs";
import { IVAN } from "../../../src/sections/brake-342.ts";
import { newton } from "./newton.ts";

const panels = ([["H1", IVAN.H1, 7], ["H2", IVAN.H2, 8]] as const).map(([name, o, k]) => {
  const cx = Math.round(o.x * 1000) / 1000, cy = Math.round(o.y * 1000) / 1000;
  const paths = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const x = cx + i * 0.001, y = cy + j * 0.001;
    try {
      const r = newton(x, y, k);
      paths.push({ converged: r.converged, points: r.iterates.map((it) => [it.x, it.y, it.residual]) });
    } catch (err) {
      paths.push({ converged: false, points: [[x, y, NaN]] });
    }
  }
  console.log(`${name}: ${paths.filter((p) => p.converged).length}/9 converged, steps: ${paths.map((p) => p.points.length - 1).join(" ")}`);
  // Window: everything the paths visit, with a margin.
  let half = 0.0015;
  for (const q of paths) for (const [x, y] of q.points) half = Math.max(half, Math.abs(x - cx) * 1.1, Math.abs(y - cy) * 1.1);
  return { name, k, target: [o.x, o.y], center: [cx, cy], half, paths };
});

const html = `<!doctype html><html><head><meta charset="utf-8"><title>Newton paths</title>
<style>
body { margin: 0; background: #fafaf7; color: #222; font: 14px system-ui, sans-serif; display: flex; flex-direction: column; align-items: center; }
.row { display: flex; gap: 24px; flex-wrap: wrap; justify-content: center; padding: 16px; }
figure { margin: 0; text-align: center; }
canvas { background: #fff; border: 1px solid #ddd; width: min(420px, 90vw); aspect-ratio: 1; }
.bar { display: flex; gap: 12px; align-items: center; }
button { font: inherit; padding: 4px 12px; }
</style></head><body>
<div class="row" id="row"></div>
<div class="bar"><button id="play">Replay</button><span id="step"></span></div>
<script>
const DATA = ${JSON.stringify(panels)};
const SIZE = 840, STEP_MS = 900;
const row = document.getElementById("row");
const views = DATA.map((p) => {
  const fig = document.createElement("figure");
  const c = document.createElement("canvas"); c.width = c.height = SIZE;
  const cap = document.createElement("figcaption"); cap.textContent = p.name + " (k = " + p.k + "), window ±" + p.half.toFixed(4);
  fig.append(c, cap); row.append(fig);
  return { p, ctx: c.getContext("2d") };
});
const maxSteps = Math.max(...DATA.flatMap((p) => p.paths.map((q) => q.points.length - 1)));
const toPx = (p, [x, y]) => [((x - p.center[0] + p.half) / (2 * p.half)) * SIZE, ((p.center[1] + p.half - y) / (2 * p.half)) * SIZE];
const at = (pts, s) => { const i = Math.min(Math.floor(s), pts.length - 1), j = Math.min(i + 1, pts.length - 1), f = Math.min(s - i, 1); return [pts[i][0] + f * (pts[j][0] - pts[i][0]), pts[i][1] + f * (pts[j][1] - pts[i][1])]; };

function draw(s) {
  for (const { p, ctx } of views) {
    ctx.clearRect(0, 0, SIZE, SIZE);
    // grid of starts
    ctx.strokeStyle = "#eee"; ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i++) { const [gx] = toPx(p, [p.center[0] + i * 0.001, 0]), [, gy] = toPx(p, [0, p.center[1] + i * 0.001]);
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, SIZE); ctx.moveTo(0, gy); ctx.lineTo(SIZE, gy); ctx.stroke(); }
    // the orbit
    const [tx, ty] = toPx(p, p.target);
    ctx.strokeStyle = "#111"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(tx, ty, 14, 0, 2 * Math.PI); ctx.stroke();
    for (const q of p.paths) {
      const col = q.converged ? "#0072b2" : "#d55e00";
      // trail
      ctx.strokeStyle = col + "66"; ctx.lineWidth = 3; ctx.beginPath();
      const [x0, y0] = toPx(p, q.points[0]); ctx.moveTo(x0, y0);
      for (let u = 0; u <= s; u += 0.02) { const [px, py] = toPx(p, at(q.points, u)); ctx.lineTo(px, py); }
      ctx.stroke();
      // start and current point
      ctx.fillStyle = "#bbb"; ctx.beginPath(); ctx.arc(x0, y0, 6, 0, 2 * Math.PI); ctx.fill();
      const [px, py] = toPx(p, at(q.points, s));
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(px, py, 9, 0, 2 * Math.PI); ctx.fill();
    }
  }
  document.getElementById("step").textContent = "step " + Math.min(Math.floor(s), maxSteps) + " / " + maxSteps;
}

let start = null;
function frame(now) {
  if (start === null) start = now;
  const s = Math.min((now - start) / STEP_MS - 0.5, maxSteps);
  draw(Math.max(s, 0));
  if (s < maxSteps) requestAnimationFrame(frame);
}
document.getElementById("play").onclick = () => { start = null; requestAnimationFrame(frame); };
requestAnimationFrame(frame);
</script></body></html>`;

mkdirSync("output/periodic-newton", { recursive: true });
writeFileSync("output/periodic-newton/newton-paths.html", html);
console.log("output/periodic-newton/newton-paths.html");
