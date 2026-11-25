// Every collision at once: Lemaître's global regularization of the planar
// three-body problem (src/regularize/lemaitre.ts, with Moeckel–Montgomery's
// time change dt = τ ds, τ = r12 r23 r31 / (r12 + r23 + r31)³).
//
// Three equal masses fall from rest (bodies 1, 2 at (∓½, 0), body 3 where you
// click). The run is integrated twice (run.ts): in Lemaître's coordinates in
// the fictitious time s, where a binary collision is a regular point, and by
// plain DOP853 in physical time t, which has to cut its step to zero at an
// exact collision and stops there.
//
//   left:   the bodies, in the start's frame;
//   right:  the shape sphere (Montgomery's coordinates), with the three binary
//           collision points on the equator of collinear shapes;
//   bottom: every integrator step: the regularized step in s, the same step in
//           physical time (Δt = τ Δs, dipping at each close approach), and the
//           plain integrator's step in t.
// The clock runs in t or in s. In s the bodies slow down into each close
// approach and come out smoothly; in t they whip round.
//
// URL: ?x3=&y3= (start of body 3), ?clock=t|s, ?at=<clock value> with ?pause for stills.

import { addBar, chips, installHouseStyle, lookFromUrl, oklch, palette, SANS, SERIF, sep, stage } from "../levi-civita/house.ts";
import { ThreeBodyShape } from "../../src/coords/shape.ts";
import { integrate, MASSES, search, type Run, type Step } from "./run.ts";

const params = new URLSearchParams(location.search);
const look = lookFromUrl();
const P = palette(look);
const DARK = look === "dark";
installHouseStyle(look);
const { canvas, ctx, size } = stage();

// ── inks ─────────────────────────────────────────────────────────────────────
const L0 = DARK ? 0.72 : 0.56;
const BODY = [oklch(L0 - 0.04, 0.17, 255), oklch(L0 + 0.04, 0.17, 50), oklch(L0, 0.15, 160)];
const bodyA = (k: number, a: number) => [oklch(L0 - 0.04, 0.17, 255, a), oklch(L0 + 0.04, 0.17, 50, a), oklch(L0, 0.15, 160, a)][k]!;
const SHAPE_INK = (a: number) => oklch(DARK ? 0.72 : 0.5, 0.17, 300, a);
const DS_INK = DARK ? oklch(0.8, 0.05, 250) : oklch(0.35, 0.06, 250);
const DT_INK = oklch(DARK ? 0.7 : 0.58, 0.2, 15);
const PLAIN_INK = DARK ? "rgba(213,211,207,0.45)" : "rgba(44,44,44,0.38)";

// ── state ────────────────────────────────────────────────────────────────────
const T_END = 20;
const PRESETS: Record<string, [number, number]> = { headon: [0, 2], near: [0.3, 0.5] };
type Clock = "t" | "s";
let clock: Clock = params.get("clock") === "s" ? "s" : "t";
let run: Run = integrate(Number(params.get("x3") ?? 0), Number(params.get("y3") ?? 2), T_END);
let now = Number(params.get("at") ?? 0); //      the clock, in t or s
let playing = !params.has("pause");
let hold = 0; //                                 seconds left at the end before looping
const RATE = { t: 0.42, s: 0.42 * 27 }; //       clock units per second (τ ≤ 1/27, so s runs ≥ 27× faster than t)
const WINDOW = { t: 2.2, s: 2.2 * 27 }; //       trail length
let bounds = fitBounds(run);

// ── controls ─────────────────────────────────────────────────────────────────
const bar = addBar();
const play = document.createElement("button");
play.className = "g-play";
const setPlay = () => { play.textContent = playing ? "❚❚" : "▶"; play.setAttribute("aria-label", playing ? "pause" : "play"); };
setPlay();
play.addEventListener("click", () => { playing = !playing; setPlay(); });
bar.appendChild(play);
sep(bar);
chips<Clock>(bar, [["t", "physical time t"], ["s", "fictitious time s"]], clock, (k) => {
  now = k === "s" ? sampleAt(clock, now).s : sampleAt(clock, now).t;
  clock = k;
});
sep(bar);
const presetKey = Object.entries(PRESETS).find(([, v]) => v[0] === run.x3 && v[1] === run.y3)?.[0] ?? "custom";
const setPreset = chips<string>(bar, [["headon", "head-on"], ["near", "near misses"]], presetKey, (k) => start(...PRESETS[k]!));

function start(x3: number, y3: number): void {
  run = integrate(x3, y3, T_END);
  bounds = fitBounds(run);
  now = 0;
  hold = 0;
  const k = Object.entries(PRESETS).find(([, v]) => v[0] === x3 && v[1] === y3)?.[0];
  setPreset(k ?? "custom");
}

// ── sampling ─────────────────────────────────────────────────────────────────
const clockEnd = () => (clock === "t" ? run.tEnd : run.sEnd);
const keyOf = (c: Clock) => (c === "t" ? run.t : run.s);

interface Sample { t: number; s: number; q: number[]; shape: number[]; i: number }
/** The state at clock value x (linear between dense samples). */
function sampleAt(c: Clock, x: number): Sample {
  const key = keyOf(c), i = search(key, x), j = Math.min(i + 1, run.n - 1);
  const f = j === i ? 0 : Math.min(1, Math.max(0, (x - key[i]!) / (key[j]! - key[i]! || 1)));
  const lerp = (a: Float64Array, stride: number, k: number) => a[i * stride + k]! + f * (a[j * stride + k]! - a[i * stride + k]!);
  const shape = [0, 1, 2].map((k) => lerp(run.shape, 3, k)), n = Math.hypot(...shape);
  return { t: lerp(run.t, 1, 0), s: lerp(run.s, 1, 0), q: [0, 1, 2, 3, 4, 5].map((k) => lerp(run.q, 6, k)), shape: shape.map((v) => v / n), i };
}

// ── layout ───────────────────────────────────────────────────────────────────
interface Box { x: number; y: number; w: number; h: number }
interface Layout { plane: Box; sphere: Box; chart: Box; narrow: boolean }
function layout(): Layout {
  const { w, h } = size();
  const narrow = w < 760 || h > w * 1.1;
  if (!narrow) {
    const top = 64, chartH = Math.max(110, Math.min(170, h * 0.17)), bottom = 84, gap = 48;
    const panelH = Math.max(160, h - top - chartH - bottom - 78);
    const sphereW = Math.min(panelH * 0.92, (w - 96) * 0.37), planeW = Math.min(panelH * 1.15, w - 96 - gap - sphereW);
    const total = planeW + gap + sphereW, x0 = (w - total) / 2;
    return {
      narrow,
      plane: { x: x0, y: top, w: planeW, h: panelH },
      sphere: { x: x0 + planeW + gap, y: top, w: sphereW, h: panelH },
      chart: { x: x0 + 40, y: top + panelH + 40, w: total - 40, h: chartH },
    };
  }
  const top = 32, side = w - 32;
  const planeH = Math.min(side * 0.82, (h - top - 300) * 0.6);
  const sphereS = Math.min(side * 0.6, h - top - planeH - 300);
  return {
    narrow,
    plane: { x: 16, y: top + 18, w: side, h: planeH },
    sphere: { x: (w - sphereS) / 2, y: top + planeH + 46, w: sphereS, h: sphereS },
    chart: { x: 50, y: top + planeH + sphereS + 72, w: w - 66, h: Math.max(70, h - (top + planeH + sphereS + 72) - 150) },
  };
}

function fitBounds(r: Run): { cx: number; cy: number; half: number } {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < r.n; i++)
    for (let k = 0; k < 3; k++) {
      const x = r.q[6 * i + 2 * k]!, y = r.q[6 * i + 2 * k + 1]!;
      if (Math.abs(x - r.com[0]) > 1.8 || Math.abs(y - r.com[1]) > 1.8) continue; // escapers leave the frame
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, half: Math.max(x1 - x0, y1 - y0) / 2 * 1.12 + 0.05 };
}

/** Plane coordinates → pixels in the plane box (equal scales, fitted). */
function planeMap(b: Box): { px: (x: number, y: number) => [number, number]; inv: (X: number, Y: number) => [number, number] } {
  const scale = Math.min(b.w, b.h) / (2 * bounds.half), cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  return {
    px: (x, y) => [cx + (x - bounds.cx) * scale, cy - (y - bounds.cy) * scale],
    inv: (X, Y) => [bounds.cx + (X - cx) / scale, bounds.cy - (Y - cy) / scale],
  };
}

function label(b: Box, title: string, sub: string): void {
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = `italic 17px ${SERIF}`;
  ctx.fillStyle = P.ink;
  ctx.fillText(title, b.x, b.y - 10);
  const w = ctx.measureText(title).width;
  ctx.font = `12px ${SANS}`;
  ctx.fillStyle = P.secondary;
  ctx.fillText(sub, b.x + w + 10, b.y - 10);
}

// ── the physical plane ───────────────────────────────────────────────────────
function drawPlane(b: Box, cur: Sample, narrow: boolean): void {
  label(b, "the bodies", narrow ? "click to move body 3" : "click anywhere to start body 3 there");
  const { px } = planeMap(b);
  ctx.save();
  ctx.beginPath();
  ctx.rect(b.x - 8, b.y - 4, b.w + 16, b.h + 8);
  ctx.clip();
  // trails: samples in the clock window, fading with age
  const key = keyOf(clock), W = WINDOW[clock], i1 = cur.i, i0 = search(key, Math.max(0, now - W));
  const CH = 10;
  for (let k = 0; k < 3; k++) {
    for (let c = 0; c < CH; c++) {
      const a = search(key, now - W + (W * c) / CH), z = Math.min(i1, search(key, now - W + (W * (c + 1)) / CH) + 1);
      if (z <= Math.max(a, i0)) continue;
      ctx.beginPath();
      for (let i = Math.max(a, i0); i <= z; i++) {
        const [x, y] = px(run.q[6 * i + 2 * k]!, run.q[6 * i + 2 * k + 1]!);
        if (i === Math.max(a, i0)) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      if (c === CH - 1) { const [x, y] = px(cur.q[2 * k]!, cur.q[2 * k + 1]!); ctx.lineTo(x, y); }
      const f = (c + 1) / CH;
      ctx.strokeStyle = bodyA(k, 0.85 * f * f);
      ctx.lineWidth = 1 + 2.2 * f;
      ctx.lineJoin = ctx.lineCap = "round";
      ctx.stroke();
    }
  }
  // where plain DOP853 stopped
  const stop = run.plainStop;
  if (stop !== null && cur.t >= stop.t) {
    for (let k = 0; k < 3; k++) {
      const [x, y] = px(stop.q[2 * k]!, stop.q[2 * k + 1]!);
      ctx.strokeStyle = P.secondary;
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(x - 5, y - 5); ctx.lineTo(x + 5, y + 5); ctx.moveTo(x + 5, y - 5); ctx.lineTo(x - 5, y + 5); ctx.stroke();
    }
    // the label goes under the colliding pair (the closest two at the stop)
    const d = (p: readonly [number, number]) => { const [i, j] = p; return Math.hypot(stop.q[2 * i]! - stop.q[2 * j]!, stop.q[2 * i + 1]! - stop.q[2 * j + 1]!); };
    const pairs: (readonly [number, number])[] = [[0, 1], [0, 2], [1, 2]];
    const [i, j] = pairs.reduce((a, p) => (d(p) < d(a) ? p : a));
    const [x, y] = px((stop.q[2 * i]! + stop.q[2 * j]!) / 2, (stop.q[2 * i + 1]! + stop.q[2 * j + 1]!) / 2);
    ctx.font = `italic 15px ${SERIF}`;
    ctx.fillStyle = P.secondary;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(`plain integration stopped here, t = ${stop.t.toFixed(3)}`, x, y + 12);
  }
  // bodies
  for (let k = 0; k < 3; k++) {
    const [x, y] = px(cur.q[2 * k]!, cur.q[2 * k + 1]!);
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, 2 * Math.PI);
    ctx.fillStyle = BODY[k]!;
    ctx.fill();
    ctx.strokeStyle = P.bg;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.font = `12px ${SANS}`;
    ctx.fillStyle = P.secondary;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(String(k + 1), x + 10, y - 9);
  }
  ctx.restore();
}

// ── the shape sphere ─────────────────────────────────────────────────────────
const shapeOf = new ThreeBodyShape(MASSES);
const special = shapeOf.specialPoints();
let yaw = 0.6, pitch = 0.42, drifting = true;
/** Shape s = (s1, s2, s3) → display (X, Y, Z) = (s1, s3, −s2) (Lagrange points at the poles), rotated; returns [x, y, depth]. */
function view(s: ArrayLike<number>): [number, number, number] {
  const X = s[0]!, Y = s[2]!, Z = -s[1]!;
  const x1 = X * Math.cos(yaw) + Z * Math.sin(yaw), z1 = -X * Math.sin(yaw) + Z * Math.cos(yaw);
  const y2 = Y * Math.cos(pitch) - z1 * Math.sin(pitch), z2 = Y * Math.sin(pitch) + z1 * Math.cos(pitch);
  return [x1, y2, z2];
}

function drawSphere(b: Box, cur: Sample, narrow: boolean): void {
  label(b, "the shape sphere", narrow ? "" : "collinear shapes on the equator");
  const R = Math.min(b.w, b.h) / 2 - 22, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  const sp = (v: [number, number, number]): [number, number] => [cx + R * v[0], cy - R * v[1]];
  // the ball
  const g = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
  g.addColorStop(0, DARK ? "#3a3936" : "#ffffff");
  g.addColorStop(1, DARK ? "#262523" : "#e6e1d8");
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = P.border; ctx.lineWidth = 1; ctx.stroke();
  // circles: the equator (collinear shapes) bold, two latitudes faint
  const circle = (lat: number, ink: string, backInk: string, width: number) => {
    const N = 120;
    let prev: [number, number, number] | null = null;
    for (let k = 0; k <= N; k++) {
      const a = (2 * Math.PI * k) / N, c = Math.cos(lat);
      const v = view([c * Math.cos(a), c * Math.sin(a), Math.sin(lat)]);
      if (prev) {
        const front = prev[2] + v[2] > 0;
        ctx.beginPath(); ctx.moveTo(...sp(prev)); ctx.lineTo(...sp(v));
        ctx.strokeStyle = front ? ink : backInk; ctx.lineWidth = front ? width : 1; ctx.stroke();
      }
      prev = v;
    }
  };
  const faint = DARK ? "rgba(213,211,207,0.12)" : "rgba(44,44,44,0.10)", fainter = DARK ? "rgba(213,211,207,0.06)" : "rgba(44,44,44,0.05)";
  circle(0.6, faint, fainter, 1);
  circle(-0.6, faint, fainter, 1);
  circle(0, DARK ? "rgba(213,211,207,0.5)" : "rgba(44,44,44,0.42)", fainter, 1.4);
  // the shape curve over the clock window, fading with age; dimmer behind
  const key = keyOf(clock), W = WINDOW[clock], i0 = search(key, Math.max(0, now - W)), i1 = cur.i;
  const step = Math.max(1, Math.floor((i1 - i0) / 1500));
  let prev: [number, number, number] | null = null;
  for (let i = i0; i <= i1; i += step) {
    const v = view(run.shape.subarray(3 * i, 3 * i + 3));
    if (prev) {
      const age = Math.max(0, Math.min(1, (now - key[i]!) / W)), a = (1 - age) ** 2, front = v[2] > 0;
      ctx.beginPath(); ctx.moveTo(...sp(prev)); ctx.lineTo(...sp(v));
      ctx.strokeStyle = SHAPE_INK((front ? 0.9 : 0.3) * a);
      ctx.lineWidth = front ? 1 + 2 * a : 1;
      ctx.stroke();
    }
    prev = v;
  }
  // special points: binary collisions (rings, labelled), Lagrange (small dots)
  ctx.font = `12px ${SANS}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const c of special.collisions) {
    const v = view(c.s), [x, y] = sp(v), front = v[2] > 0;
    ctx.globalAlpha = front ? 1 : 0.35;
    ctx.beginPath(); ctx.arc(x, y, 6, 0, 2 * Math.PI);
    ctx.fillStyle = P.bg; ctx.fill();
    ctx.strokeStyle = P.ink; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 1.8, 0, 2 * Math.PI); ctx.fillStyle = P.ink; ctx.fill();
    ctx.fillStyle = P.ink;
    ctx.fillText(`${c.pair[0] + 1}–${c.pair[1] + 1} collide`, x, y + (v[1] > -0.3 ? -17 : 17));
    ctx.globalAlpha = 1;
  }
  for (const l of special.lagrange) {
    const v = view(l.s), [x, y] = sp(v);
    ctx.globalAlpha = v[2] > 0 ? 0.8 : 0.3;
    ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 2 * Math.PI); ctx.fillStyle = P.secondary; ctx.fill();
    ctx.globalAlpha = 1;
  }
  // now
  const v = view(cur.shape), [x, y] = sp(v);
  ctx.beginPath(); ctx.arc(x, y, 6, 0, 2 * Math.PI);
  ctx.fillStyle = SHAPE_INK(v[2] > 0 ? 1 : 0.45); ctx.fill();
  ctx.strokeStyle = P.bg; ctx.lineWidth = 2; ctx.stroke();
  sphereBox = { cx, cy, R };
}
let sphereBox = { cx: 0, cy: 0, R: 1 };

// ── the step-size chart ──────────────────────────────────────────────────────
const LOG_MIN = -9, LOG_MAX = 1;
function drawChart(b: Box, cur: Sample, narrow: boolean): void {
  // the axis grows with the clock, from a minimum span of 6 units of t (or the s that takes)
  const minSpan = clock === "t" ? 6 : sampleAt("t", 6).s;
  const end = Math.min(clockEnd(), Math.max(minSpan, now * 1.04));
  const X = (x: number) => b.x + (x / end) * b.w;
  const Y = (v: number) => { const l = Math.log10(Math.max(v, 10 ** (LOG_MIN - 1))); return b.y + b.h - ((Math.max(LOG_MIN - 0.4, l) - LOG_MIN) / (LOG_MAX - LOG_MIN)) * b.h; };
  // grid
  ctx.font = `11px ${SANS}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let p = LOG_MIN + 1; p <= LOG_MAX; p += 2) {
    const y = Y(10 ** p);
    ctx.strokeStyle = P.faint; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(b.x, y); ctx.lineTo(b.x + b.w, y); ctx.stroke();
    ctx.fillStyle = P.secondary;
    ctx.fillText(p === 0 ? "1" : `10${sup(p)}`, b.x - 6, y);
  }
  ctx.strokeStyle = P.border;
  ctx.beginPath(); ctx.moveTo(b.x, b.y + b.h); ctx.lineTo(b.x + b.w, b.y + b.h); ctx.stroke();
  ctx.textAlign = "right"; ctx.textBaseline = "top";
  ctx.fillText(clock === "t" ? "physical time t" : "fictitious time s", b.x + b.w, b.y + b.h + 5);
  ctx.save();
  ctx.translate(b.x - 38, b.y + b.h / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center"; ctx.textBaseline = "bottom";
  ctx.fillText("step size", 0, 0);
  ctx.restore();

  const at = (st: Step) => (clock === "t" ? st.t : st.s);
  const series = (steps: Step[], val: (st: Step) => number, ink: string, width: number) => {
    ctx.beginPath();
    let first = true;
    for (const st of steps) {
      const x = at(st);
      if (!(x <= now)) break;
      const px = X(x), py = Y(val(st));
      if (first) { ctx.moveTo(px, py); first = false; } else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = ink; ctx.lineWidth = width; ctx.lineJoin = "round"; ctx.stroke();
  };
  ctx.save();
  ctx.beginPath(); ctx.rect(b.x, b.y - 4, b.w, b.h + 8); ctx.clip();
  series(run.plainSteps, (st) => st.dt, PLAIN_INK, 1.2);
  series(run.steps, (st) => st.ds, DS_INK, 1.6);
  series(run.steps, (st) => st.dt, DT_INK, 1.6);
  ctx.restore();
  // the plain integrator's stop
  const stop = run.plainStop;
  if (stop !== null && cur.t >= stop.t) {
    const x = X(clock === "t" ? stop.t : run.plainSteps.length ? run.plainSteps[run.plainSteps.length - 1]!.s : 0);
    ctx.setLineDash([3, 3]); ctx.strokeStyle = P.secondary; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, b.y); ctx.lineTo(x, b.y + b.h); ctx.stroke(); ctx.setLineDash([]);
    ctx.font = `italic 14px ${SERIF}`; ctx.fillStyle = P.secondary; ctx.textAlign = "left"; ctx.textBaseline = "bottom";
    ctx.fillText(narrow ? "plain stops" : "plain DOP853 stops: its step size went to 0", x + 6, b.y + b.h - 4);
  }
  // now
  const xn = X(now);
  ctx.strokeStyle = P.border; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(xn, b.y); ctx.lineTo(xn, b.y + b.h); ctx.stroke();
  // legend
  const items: [string, string][] = narrow
    ? [[DS_INK, "step in s"], [DT_INK, "same step in t"], [PLAIN_INK, "plain, in t"]]
    : [[DS_INK, "regularized step in s"], [DT_INK, "the same step in t (Δt = τ Δs)"], [PLAIN_INK, "plain DOP853 step in t"]];
  ctx.font = `12px ${SANS}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
  let lx = b.x + 8;
  const ly = b.y - 16;
  for (const [ink, text] of items) {
    const tw = ctx.measureText(text).width;
    ctx.strokeStyle = ink; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + 14, ly); ctx.stroke();
    ctx.fillStyle = P.ink; ctx.fillText(text, lx + 19, ly);
    lx += 19 + tw + (narrow ? 12 : 22);
  }
  // a line of facts, under the chart (desktop)
  if (!narrow) {
    const reg = `regularized: ${run.steps.length} steps through ${run.encounters} close approaches (closest ${sci(run.closest)})`;
    const plain = stop === null ? `plain: ${run.plainSteps.length} steps` : `plain: stopped at t = ${stop.t.toFixed(3)} after ${run.plainSteps.length} steps`;
    ctx.font = `12px ${SANS}`; ctx.fillStyle = P.secondary; ctx.textAlign = "left"; ctx.textBaseline = "top";
    ctx.fillText(`${reg}   ·   ${plain}${run.note ? `   ·   ${run.note}` : ""}`, b.x, b.y + b.h + 5);
  }
}
const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const sup = (p: number) => (p < 0 ? "⁻" : "") + String(Math.abs(p)).split("").map((d) => SUP[Number(d)]).join("");
const sci = (x: number) => { const p = Math.floor(Math.log10(x)); return `${(x / 10 ** p).toFixed(0)}×10${sup(p)}`; };

// ── interaction ──────────────────────────────────────────────────────────────
let drag: { x: number; y: number; yaw: number; pitch: number } | null = null;
canvas.addEventListener("pointerdown", (ev) => {
  const L = layout();
  const dx = ev.clientX - sphereBox.cx, dy = ev.clientY - sphereBox.cy;
  if (Math.hypot(dx, dy) < sphereBox.R + 10) {
    drag = { x: ev.clientX, y: ev.clientY, yaw, pitch };
    drifting = false;
    canvas.setPointerCapture(ev.pointerId);
    return;
  }
  const b = L.plane;
  if (ev.clientX < b.x || ev.clientX > b.x + b.w || ev.clientY < b.y || ev.clientY > b.y + b.h) return;
  // the clicked point is in the current view's frame, which is the start's frame
  const [x, y] = planeMap(b).inv(ev.clientX, ev.clientY);
  if (Math.min(Math.hypot(x + 0.5, y), Math.hypot(x - 0.5, y)) < 0.06) return;
  start(Number(x.toFixed(4)), Number(y.toFixed(4)));
});
canvas.addEventListener("pointermove", (ev) => {
  if (drag === null) {
    const L = layout(), b = L.plane;
    const inPlane = ev.clientX >= b.x && ev.clientX <= b.x + b.w && ev.clientY >= b.y && ev.clientY <= b.y + b.h;
    const inSphere = Math.hypot(ev.clientX - sphereBox.cx, ev.clientY - sphereBox.cy) < sphereBox.R + 10;
    canvas.style.cursor = inSphere ? "grab" : inPlane ? "crosshair" : "default";
    return;
  }
  yaw = drag.yaw + (ev.clientX - drag.x) * 0.01;
  pitch = Math.max(-1.4, Math.min(1.4, drag.pitch + (ev.clientY - drag.y) * 0.01));
});
const endDrag = () => { drag = null; };
canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);

// ── loop ─────────────────────────────────────────────────────────────────────
let last: number | null = null;
function frame(time: number): void {
  const dt = last === null ? 0 : Math.min(0.1, (time - last) / 1000);
  last = time;
  if (drifting) yaw += 0.06 * dt;
  if (playing) {
    if (hold > 0) { hold -= dt; if (hold <= 0) now = 0; }
    else {
      now += RATE[clock] * dt;
      if (now >= clockEnd()) { now = clockEnd(); hold = 2.5; }
    }
  }
  const { w, h } = size();
  ctx.fillStyle = P.bg;
  ctx.fillRect(0, 0, w, h);
  const L = layout(), cur = sampleAt(clock, now);
  drawPlane(L.plane, cur, L.narrow);
  drawSphere(L.sphere, cur, L.narrow);
  drawChart(L.chart, cur, L.narrow);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
