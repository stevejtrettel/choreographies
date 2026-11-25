// A collision, unfolded: Levi-Civita regularization of the Kepler problem.
//
// Left, the physical plane: the relative position q of two bodies on a Kepler
// ellipse with a focus at the collision q = 0 (energy h = −½, semi-major axis 1,
// so only the eccentricity e moves). Right, the Levi-Civita plane: z with q = z²,
// run in the fictitious time s (dt = |q| ds), where the orbit is a harmonic
// oscillator, an ellipse centred at 0 (kepler.ts has the closed form; the
// numerical checks against the repo's integrators are in the gallery report).
//
// The squaring map is drawn as colour: a point's hue is the angle of q, so in
// the z-plane the hue wheel runs round twice, and z and −z (both drawn, the
// second hollow) always share a colour, the colour of their common square.
// The strip below is physical time against fictitious time, t = s + e sin s.
//
// At e = 1 the angular momentum is 0: q runs into 0 and comes back the way it
// came (the regularized collision, an elastic bounce), while z just passes
// straight through 0.
//
// URL: ?e=<0..1>&clock=t|s&s=<start s>&pause  (for stills)

import { addBar, chips, installHouseStyle, lookFromUrl, oklch, palette, SANS, SERIF, sep, stage } from "./house.ts";
import { lcAt, sAtTime, type LcState } from "./kepler.ts";

const params = new URLSearchParams(location.search);
const look = lookFromUrl();
const P = palette(look);
const DARK = look === "dark";
installHouseStyle(look);

const { canvas, ctx, size } = stage();

// ── state ────────────────────────────────────────────────────────────────────
type Clock = "t" | "s";
let e = clamp(Number(params.get("e") ?? 0.9), 0, 1);
let clock: Clock = params.get("clock") === "s" ? "s" : "t";
let s = Number(params.get("s") ?? 1.6);
let t = lcAt(e, s, {} as LcState).t;
let playing = !params.has("pause");
const SPEED = 0.9; // clock units per second
const TRAIL = 1.1; // trail length, in clock units

// ── controls ─────────────────────────────────────────────────────────────────
const bar = addBar();
const play = document.createElement("button");
play.className = "g-play";
const setPlay = () => { play.textContent = playing ? "❚❚" : "▶"; play.setAttribute("aria-label", playing ? "pause" : "play"); };
setPlay();
play.addEventListener("click", () => { playing = !playing; setPlay(); });
bar.appendChild(play);
sep(bar);
chips<Clock>(bar, [["t", "physical time t"], ["s", "fictitious time s"]], clock, (k) => { clock = k; });
sep(bar);
const lab = document.createElement("span");
lab.className = "g-label";
lab.textContent = "eccentricity";
const slider = document.createElement("input");
slider.type = "range";
slider.className = "g-range";
slider.min = "0"; slider.max = "1"; slider.step = "0.001";
slider.value = String(e);
const readout = document.createElement("span");
readout.className = "g-readout";
const setReadout = () => { readout.textContent = e >= 1 ? "e = 1, a collision" : `e = ${e.toFixed(3)}`; };
setReadout();
slider.addEventListener("input", () => {
  e = clamp(Number(slider.value), 0, 1);
  if (e > 0.9995) e = 1;
  t = lcAt(e, s, scratch).t; // keep the phase s; the clock follows
  setReadout();
});
bar.append(lab, slider, readout);

// ── colour ───────────────────────────────────────────────────────────────────
// The squaring map is shown by sectors: the q-plane is cut into its four
// quadrants, tinted in two alternating inks; their preimages in the z-plane are
// eight sectors of 45°, tinted to match, so z and −z always sit in the same tint.
const TINT_A = DARK ? oklch(0.33, 0.05, 250) : oklch(0.925, 0.035, 250); // steel blue
const TINT_B = DARK ? oklch(0.33, 0.05, 75) : oklch(0.94, 0.045, 80); //   warm ochre
const MOVER = DARK ? oklch(0.7, 0.19, 25) : oklch(0.6, 0.2, 25); //        the moving point and its trail
const mover = (a: number) => (DARK ? oklch(0.7, 0.19, 25, a) : oklch(0.6, 0.2, 25, a));
const CURVE_INK = DARK ? oklch(0.78, 0.09, 250) : oklch(0.45, 0.12, 250);

// ── layout ───────────────────────────────────────────────────────────────────
interface Panel { cx: number; cy: number; half: number; range: number; label: string; sub: string }
interface Layout { q: Panel; z: Panel; strip: { x: number; y: number; w: number; h: number }; narrow: boolean }

function layout(): Layout {
  const { w, h } = size();
  const narrow = w < 700 || h > w * 1.15;
  if (!narrow) {
    const top = 64, bottom = 92, stripH = Math.min(96, h * 0.11), gap = 40;
    const side = Math.max(140, Math.min((w - 2 * 48 - gap) / 2, h - top - bottom - stripH - 36));
    const total = 2 * side + gap, x0 = (w - total) / 2, y0 = top + Math.max(0, (h - top - bottom - stripH - 36 - side) / 2);
    return {
      narrow,
      q: { cx: x0 + side / 2, cy: y0 + side / 2, half: side / 2, range: 2.2, label: "physical plane", sub: "q, with the collision at 0" },
      z: { cx: x0 + side + gap + side / 2, cy: y0 + side / 2, half: side / 2, range: 1.55, label: "Levi-Civita plane", sub: "z, with q = z²" },
      strip: { x: x0, y: y0 + side + 36, w: total, h: stripH },
    };
  }
  const top = 48, bottom = 150, stripH = 64, gap = 30;
  const side = Math.max(120, Math.min(w - 32, (h - top - bottom - stripH - 28 - gap) / 2));
  const x0 = (w - side) / 2;
  return {
    narrow,
    q: { cx: x0 + side / 2, cy: top + side / 2, half: side / 2, range: 2.2, label: "physical plane", sub: "q" },
    z: { cx: x0 + side / 2, cy: top + side + gap + side / 2, half: side / 2, range: 1.55, label: "Levi-Civita plane", sub: "z, with q = z²" },
    strip: { x: Math.max(30, (w - Math.min(w - 46, 420)) / 2 + 7), y: top + 2 * side + gap + 26, w: Math.min(w - 46, 420), h: stripH },
  };
}

const toPx = (p: Panel, x: number, y: number): [number, number] => [p.cx + (x / p.range) * p.half, p.cy - (y / p.range) * p.half];

// ── drawing ──────────────────────────────────────────────────────────────────
const scratch = {} as LcState;

/** The backdrop: a disc tinted by the hue of q (turns: 1 in q, 2 in z), with circles that correspond. */
function backdrop(p: Panel, turns: 1 | 2, radii: readonly number[]): void {
  const R = p.half * 0.98;
  ctx.save();
  ctx.beginPath();
  ctx.arc(p.cx, p.cy, R, 0, 2 * Math.PI);
  ctx.clip();
  const sectors = 4 * turns;
  for (let k = 0; k < sectors; k++) {
    const a0 = (2 * Math.PI * k) / sectors, a1 = (2 * Math.PI * (k + 1)) / sectors;
    ctx.beginPath();
    ctx.moveTo(p.cx, p.cy);
    ctx.arc(p.cx, p.cy, R, -a1, -a0); // y is up in the plane
    ctx.closePath();
    ctx.fillStyle = k % 2 === 0 ? TINT_A : TINT_B;
    ctx.fill();
  }
  // Fade the tint toward the centre a little, so the orbit reads on top.
  const fade = ctx.createRadialGradient(p.cx, p.cy, 0, p.cx, p.cy, R);
  fade.addColorStop(0, DARK ? "rgba(30,29,27,0.0)" : "rgba(247,245,240,0.0)");
  fade.addColorStop(0.7, DARK ? "rgba(30,29,27,0.1)" : "rgba(247,245,240,0.1)");
  fade.addColorStop(1, DARK ? "rgba(30,29,27,0.6)" : "rgba(247,245,240,0.7)");
  ctx.fillStyle = fade;
  ctx.fillRect(p.cx - R, p.cy - R, 2 * R, 2 * R);
  // Rays every 30° of arg q (every 15° in z), and circles |q| = |z|².
  ctx.strokeStyle = DARK ? "rgba(213,211,207,0.16)" : "rgba(44,44,44,0.11)";
  ctx.lineWidth = 1;
  const rays = 12 * turns;
  for (let k = 0; k < rays; k++) {
    const a = (2 * Math.PI * k) / rays;
    ctx.beginPath();
    ctx.moveTo(p.cx, p.cy);
    ctx.lineTo(p.cx + R * Math.cos(a), p.cy - R * Math.sin(a));
    ctx.stroke();
  }
  for (const r of radii) {
    ctx.beginPath();
    ctx.arc(p.cx, p.cy, (r / p.range) * p.half, 0, 2 * Math.PI);
    ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(p.cx, p.cy, R, 0, 2 * Math.PI);
  ctx.strokeStyle = P.border;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function panelLabel(p: Panel): void {
  ctx.fillStyle = P.ink;
  ctx.font = `italic 17px ${SERIF}`;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  const x = p.cx - p.half, y = p.cy - p.half - 10;
  ctx.fillText(p.label, x, y);
  const w = ctx.measureText(p.label).width;
  ctx.fillStyle = P.secondary;
  ctx.font = `13px ${SANS}`;
  ctx.fillText(p.sub, x + w + 10, y);
}

/** A whole closed orbit (s over one period of z, 4π) through f: s ↦ point. */
function closedCurve(p: Panel, f: (st: LcState) => [number, number], color: string, width: number): void {
  ctx.beginPath();
  const N = 720;
  for (let k = 0; k <= N; k++) {
    const [x, y] = toPx(p, ...f(lcAt(e, (4 * Math.PI * k) / N, scratch)));
    if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

/** The recent past of the motion, from s0 to s1, sampled finely in s, fading with clock-age. */
function trail(p: Panel, s0: number, s1: number, f: (st: LcState) => [number, number], ageOf: (sk: number, st: LcState) => number): void {
  const N = 160;
  let prev: [number, number] | null = null;
  ctx.lineCap = "round";
  for (let k = 0; k <= N; k++) {
    const sk = s0 + ((s1 - s0) * k) / N, st = lcAt(e, sk, scratch);
    const pt = toPx(p, ...f(st));
    if (prev !== null) {
      const a = Math.max(0, 1 - ageOf(sk, st) / TRAIL);
      ctx.beginPath();
      ctx.moveTo(prev[0], prev[1]);
      ctx.lineTo(pt[0], pt[1]);
      ctx.strokeStyle = mover(0.9 * a * a);
      ctx.lineWidth = 1.5 + 3 * a;
      ctx.stroke();
    }
    prev = pt;
  }
}

function dot(x: number, y: number, r: number, fill: string | null, stroke: string, lw = 2): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
  if (fill !== null) { ctx.fillStyle = fill; ctx.fill(); }
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lw;
  ctx.stroke();
}

function strip(L: Layout): void {
  const { x, y, w, h } = L.strip, S = 4 * Math.PI, T = S + 0.0; // t(4π) = 4π
  const px = (ss: number) => x + (ss / S) * w, py = (tt: number) => y + h - (tt / T) * h;
  // axes
  ctx.strokeStyle = P.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y); ctx.lineTo(x, y + h); ctx.lineTo(x + w, y + h);
  ctx.stroke();
  // the diagonal t = s, faint, for reference
  ctx.setLineDash([3, 4]);
  ctx.beginPath(); ctx.moveTo(px(0), py(0)); ctx.lineTo(px(S), py(T)); ctx.stroke();
  ctx.setLineDash([]);
  // t(s) = s + e sin s, coloured by the hue of q
  const N = 400;
  let prev: [number, number] | null = null;
  for (let k = 0; k <= N; k++) {
    const st = lcAt(e, (S * k) / N, scratch);
    const pt: [number, number] = [px((S * k) / N), py(st.t)];
    if (prev) {
      ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(pt[0], pt[1]);
      ctx.strokeStyle = CURVE_INK;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    prev = pt;
  }
  // the moment
  const sm = ((s % S) + S) % S, st = lcAt(e, sm, scratch);
  const mx = px(sm), my = py(st.t);
  ctx.strokeStyle = P.secondary;
  ctx.globalAlpha = 0.5;
  ctx.setLineDash([2, 3]);
  ctx.beginPath(); ctx.moveTo(mx, y + h); ctx.lineTo(mx, my); ctx.lineTo(x, my); ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  dot(mx, my, 5, MOVER, P.bg, 1.5);
  // labels
  ctx.fillStyle = P.secondary;
  ctx.font = `12px ${SANS}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.fillText("fictitious time s", x + w, y + h + 6);
  ctx.save();
  ctx.translate(x - 8, y + h);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.fillText(L.narrow ? "t" : "physical time t", 0, 0);
  ctx.restore();
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = `italic 15px ${SERIF}`;
  ctx.fillStyle = P.ink;
  ctx.fillText("dt = |q| ds,   t = s + e sin s", x + 12, y);
}

function render(): void {
  const { w, h } = size();
  ctx.fillStyle = P.bg;
  ctx.fillRect(0, 0, w, h);
  const L = layout();
  backdrop(L.q, 1, [0.25, 1, 1.96]);
  backdrop(L.z, 2, [0.5, 1, 1.4]);
  panelLabel(L.q);
  panelLabel(L.z);

  const orbitInk = CURVE_INK;
  closedCurve(L.q, (st) => [st.qx, st.qy], orbitInk, 1.6);
  closedCurve(L.z, (st) => [st.zx, st.zy], orbitInk, 1.6);

  // trail: the last TRAIL units of whichever clock is running
  const sLag = clock === "t" ? sAtTime(e, t - TRAIL) : s - TRAIL;
  const age = (sk: number, st: LcState) => (clock === "t" ? t - st.t : s - sk);
  trail(L.q, sLag, s, (st) => [st.qx, st.qy], age);
  trail(L.z, sLag, s, (st) => [st.zx, st.zy], age);
  trail(L.z, sLag, s, (st) => [-st.zx, -st.zy], age);

  // the collision point q = 0
  const [ox, oy] = toPx(L.q, 0, 0);
  ctx.strokeStyle = P.ink;
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(ox - 5, oy - 5); ctx.lineTo(ox + 5, oy + 5); ctx.moveTo(ox + 5, oy - 5); ctx.lineTo(ox - 5, oy + 5); ctx.stroke();
  const [zx0, zy0] = toPx(L.z, 0, 0);
  dot(zx0, zy0, 2, P.ink, P.ink, 1);

  const st = lcAt(e, s, scratch);
  const col = MOVER;
  // z and −z, joined through 0: the two square roots of q
  const [ax, ay] = toPx(L.z, st.zx, st.zy), [bx, by] = toPx(L.z, -st.zx, -st.zy);
  ctx.setLineDash([3, 4]);
  ctx.strokeStyle = P.secondary;
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  ctx.setLineDash([]);
  dot(bx, by, 6, P.bg, col, 2.5);
  dot(ax, ay, 7, col, P.bg, 2);
  const [qx, qy] = toPx(L.q, st.qx, st.qy);
  dot(qx, qy, 7, col, P.bg, 2);
  // small labels next to the points
  ctx.font = `italic 15px ${SERIF}`;
  ctx.fillStyle = P.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("q", qx + 11, qy - 10);
  ctx.fillText("z", ax + 11, ay - 10);
  ctx.fillStyle = P.secondary;
  ctx.fillText("−z", bx + 10, by - 10);

  strip(L);
}

// ── loop ─────────────────────────────────────────────────────────────────────
let last: number | null = null;
function frame(now: number): void {
  const dt = last === null ? 0 : Math.min(0.1, (now - last) / 1000);
  last = now;
  if (playing) {
    if (clock === "t") { t += SPEED * dt; s = sAtTime(e, t); }
    else { s += SPEED * dt; t = lcAt(e, s, scratch).t; }
    // keep the numbers small; everything is periodic in s with period 4π (z) and in t with 4π
    if (s > 4 * Math.PI) { s -= 4 * Math.PI; t -= 4 * Math.PI; }
  }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
void canvas;

function clamp(x: number, lo: number, hi: number): number {
  return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : lo;
}
