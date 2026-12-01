// Newton over the island, with the orbits live (NOTES.md §14). Left, two modes. "Orbits": every
// periodic orbit found, as its two rest points, for one k or all (slider, "all" at the left end).
// "Newton": the animation of animate-island.ts (every guess moving along its Newton path, for one
// k). Click a dot or a ring:
// the orbit that guess converged to is integrated from its rest start, one full period (twice the
// half period: at rest at the other end, then the motion retraces itself back), and repeated,
// each period reporting how far it is from closing. Turn off "repeat" to keep integrating instead,
// and watch an unstable orbit come apart.
//   npm run slop → /prototypes/periodic-newton/?run=window-K22
// Data: output/periodic-newton/island-paths-<run>.json (animate-island.ts), served at /periodic-newton/.

import "../../../viz/viz.css";
import { freeFallStart } from "../../../src/index.ts";
import { ENERGY, MASSES, system } from "../../../src/sections/brake-342.ts";
import { LiveOrbit } from "../../../viz/live-orbit.ts";
import { island } from "../../../examples/brake-search-section/scene.ts";

type Pt = [number, number];
/** late: the nudge test's late growth per period (NOTES §15); null = too fast to measure; absent = not tested. */
type Orbit = { k: number; a: Pt; b: Pt; halfPeriod: number; island: boolean; late?: number | null; growth?: number | null };
type Data = { orbits: Orbit[]; survivors: number[]; spacing: number; view: number[]; runs: string[]; byK: Record<number, { paths: number[][]; dest: number[] }> };

document.body.innerHTML = `
<style>
  body { margin: 0; background: var(--surface); color: var(--text); font: 14px system-ui, sans-serif; }
  main { display: grid; grid-template-columns: 3fr 2fr; gap: 12px; padding: 12px; max-width: 1500px; margin: 0 auto; }
  @media (max-width: 900px) { main { grid-template-columns: 1fr; } }
  .col { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  .bar { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; }
  button { font: inherit; padding: 4px 9px; border: 1px solid var(--border); background: var(--surface-2); color: var(--text); border-radius: 5px; cursor: pointer; min-width: 32px; }
  button.on { background: var(--text); color: var(--surface); }
  .seg button { border-radius: 0; margin: 0; } .seg button:first-child { border-radius: 5px 0 0 5px; } .seg button:last-child { border-radius: 0 5px 5px 0; margin-left: -1px; }
  .kctl { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 200px; } .kctl input { flex: 1; } #kVal { min-width: 4.5em; font-variant-numeric: tabular-nums; }
  .sw { display: inline-block; width: 12px; height: 12px; border-radius: 50%; vertical-align: middle; }
  #map { width: 100%; display: block; border: 1px solid var(--border); border-radius: 6px; cursor: crosshair; }
  #orbitPane { position: relative; aspect-ratio: 1; border: 1px solid var(--border); border-radius: 6px; overflow: hidden; }
  #orbitHost { position: absolute; inset: 0; }
  .muted { color: var(--muted); }
  #info { font-variant-numeric: tabular-nums; line-height: 1.5; }
  #closures { font: 12px ui-monospace, monospace; color: var(--text-2); max-height: 8em; overflow: auto; }
</style>
<main>
  <div class="col">
    <div class="bar">
      <span class="seg"><button id="mOrbits">Orbits</button><button id="mNewton">Newton</button></span>
      <label class="kctl"><input type="range" id="k" min="0" step="1"> <b id="kVal"></b></label>
    </div>
    <canvas id="map"></canvas>
    <div class="bar"><span id="newtonCtl"><button id="play">Replay</button> <button id="skip" title="Jump to the end: every guess where Newton left it">Skip to end</button></span><span id="status" class="muted"></span></div>
    <div id="legend" class="bar muted"></div>
    <div id="helpOrbits" class="muted">Each dot is a rest point of a periodic orbit (both of its ends, mirrored to y ≥ 0). Click one: the orbit runs on the right, dropped from that point (bold ring with a cross; the faint ring is its other end, where it is at rest again half a period later).
      Muted colors (same k scale): orbits outside the island. Tinted: the island (starts that last 1000τ).
      <b>Size: stability</b>, a cheap guess (nudge the start by 1e-10, see how fast it drifts off): biggest = looks stable, smaller = comes apart faster.</div>
    <div id="helpNewton" class="muted">Every start runs Newton for the k-th return. Click a dot or a ring: the orbit it converged to runs on the right (bold ring with a cross: the initial condition it is dropped from; faint ring: where it is at rest again, half a period later).
      Color: the island orbit it reaches (rings: the rest points of the island orbits at this k). Faint gray: an orbit outside the island. Red: failed. Tinted: the island (starts that last 1000τ).</div>
  </div>
  <div class="col">
    <div id="orbitPane"><div id="orbitHost"></div><div id="overlay" class="overlay" hidden></div></div>
    <div class="bar">
      <label title="On: restart from the start every period. Off: keep integrating, and report at the end of each period how far it is from the start."><input type="checkbox" id="repeat" checked> repeat one period</label>
      <label>seconds per period <input type="range" id="secs" min="3" max="60" step="1" value="12"> <span id="secsVal"></span></label>
    </div>
    <div id="info" class="muted">No orbit yet.</div>
    <div id="closures"></div>
  </div>
</main>`;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const run = new URLSearchParams(location.search).get("run") ?? "window-K22";
const DATA: Data = await (await fetch(`/periodic-newton/island-paths-${run}.json`)).json();

// --- the animation (as in island-paths.template.html) -------------------------------------------------

const [X0, X1, Y0, Y1] = DATA.view as [number, number, number, number], STEP_MS = 1100;
const css = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const dark = () => matchMedia("(prefers-color-scheme: dark)").matches;
const COLORS = ["", "#e69f00", "#56b4e9", "#009e73", "#0072b2", "#d55e00", "#cc79a7", "#6a3d9a", "#b15928", "#1b9e77", "#e7298a", "#66a61e", "#a6761d", "#7570b3", "#1f78b4", "#8c564b", "#17becf", "#bcbd22", "#9467bd", "#ff7f0e", "#2ca02c", "#e377c2", "#4daf4a"];
const canvas = $<HTMLCanvasElement>("map"), ctx = canvas.getContext("2d")!;
const KMAX = Math.max(...Object.keys(DATA.byK).map(Number));
let mode: "orbits" | "newton" = "orbits";
let kSel = 0; // the slider: 0 = all (Orbits only), else k
let k = 7; // Newton's k (the last one picked)
let W = 0, H = 0, startTime: number | null = null, maxSteps = 0, s = 0;
let colorOf: (string | null)[] = [];
let chosen: { orbit: number; at: Pt } | null = null; // the launched orbit and its start

function setColors() {
  let n = 0;
  COLORS[0] = dark() ? "#f2f2f2" : "#111111";
  colorOf = DATA.orbits.map((o) => (o.island && k % o.k === 0 ? COLORS[n++ % COLORS.length]! : null));
}
function resize() {
  const w = canvas.clientWidth, dpr = devicePixelRatio || 1;
  W = Math.round(w * dpr); H = Math.round(W * (Y1 - Y0) / (X1 - X0));
  canvas.width = W; canvas.height = H; canvas.style.height = `${H / dpr}px`;
}
const px = (x: number, y: number): Pt => [((x - X0) / (X1 - X0)) * W, ((Y1 - y) / (Y1 - Y0)) * H];

function at(path: number[], t: number): Pt {
  const n = path.length / 2, i = Math.min(Math.floor(t), n - 1), j = Math.min(i + 1, n - 1), f = Math.min(Math.max(t - i, 0), 1);
  return [path[2 * i]! + f * (path[2 * j]! - path[2 * i]!), path[2 * i + 1]! + f * (path[2 * j + 1]! - path[2 * i + 1]!)];
}

/** Color of k on a scale from 1 to KMAX (Orbits, all k). */
const kHue = (kk: number) => (250 - (290 * (kk - 1)) / (KMAX - 1) + 360) % 360;
const kColor = (kk: number) => `hsl(${kHue(kk)} 75% ${dark() ? 62 : 45}%)`;
/** The same hue for orbits outside the island, with the saturation and the contrast turned down. */
const kColorMuted = (kk: number) => `hsl(${kHue(kk)} 28% ${dark() ? 42 : 68}%)`;
const gray = () => (dark() ? "#777" : "#9a9a9a");

/** The orbits drawn in Orbits mode, with their colors (null: outside the island, faint gray). */
function shownOrbits(): { i: number; color: string | null }[] {
  const out: { i: number; color: string | null }[] = [];
  let n = 0;
  DATA.orbits.forEach((o, i) => {
    if (kSel !== 0 && o.k !== kSel) return;
    out.push({ i, color: !o.island ? null : kSel === 0 ? kColor(o.k) : COLORS[1 + (n++ % (COLORS.length - 1))]! });
  });
  return out;
}

function draw() {
  const r = W / 400;
  ctx.fillStyle = css("--surface"); ctx.fillRect(0, 0, W, H);
  // The island (decay-map survivors): a clear tint, not just a shade off the background.
  ctx.fillStyle = dark() ? "#3b4250" : "#d5dbe5";
  const h = DATA.spacing / 2;
  for (let i = 0; i < DATA.survivors.length; i += 2) {
    const [a, b] = px(DATA.survivors[i]! - h, DATA.survivors[i + 1]! + h), [c, d] = px(DATA.survivors[i]! + h, DATA.survivors[i + 1]! - h);
    ctx.fillRect(a, b, c - a + 0.5, d - b + 0.5);
  }
  ctx.strokeStyle = css("--grid"); ctx.lineWidth = 1;
  const [, ay] = px(0, 0); ctx.beginPath(); ctx.moveTo(0, ay); ctx.lineTo(W, ay); ctx.stroke();
  if (mode === "orbits") drawOrbits(r); else drawNewton(r);
  drawChosen(r);
}

/** Dot radius (in units of r) from the nudge test: biggest for stable-looking (late growth < 1.5 per
 *  period), shrinking with log(late growth) to the smallest at 1e4 per period or faster. */
function stabilityRadius(o: Orbit): number {
  if (o.late === undefined) return 2.6;
  const L = o.late ?? Infinity;
  if (L < 1.5) return 4.4;
  const f = Math.min(1, Math.log(L / 1.5) / Math.log(1e4 / 1.5));
  return 3.4 - 2.2 * f;
}
const stabilityWords = (o: Orbit) => o.late === undefined ? "" : (o.late ?? Infinity) < 1.5 ? "looks stable (nudge test)" :
  `unstable (nudge test): ${o.late === null || !Number.isFinite(o.late) ? "past 1e-4 within a period" : `grows ~${o.late.toPrecision(2)}× per period`}`;

function drawOrbits(r: number) {
  const shown = shownOrbits();
  // Outside the island first (faint, small), then the island orbits on top.
  // Big (stable) dots first, so the small ones stay visible on top of them.
  shown.sort((p, q) => stabilityRadius(DATA.orbits[q.i]!) - stabilityRadius(DATA.orbits[p.i]!));
  for (const pass of [false, true]) for (const { i, color } of shown) {
    if ((color !== null) !== pass) continue;
    const o = DATA.orbits[i]!;
    // Outside the island: colored by k too, but muted (all k), or k's muted color (one k).
    ctx.globalAlpha = color ? 1 : 0.8; ctx.fillStyle = color ?? kColorMuted(o.k);
    // Outside the island: the same rule, at about half the size (they stay in the background).
    const rad = (color ? stabilityRadius(o) : 0.6 + 0.5 * stabilityRadius(o)) * r;
    for (const p of [o.a, o.b]) { const [x, y] = px(p[0], Math.abs(p[1])); ctx.beginPath(); ctx.arc(x, y, rad, 0, 2 * Math.PI); ctx.fill(); }
  }
  ctx.globalAlpha = 1;
  const inIsland = shown.filter((q) => q.color).length;
  $("status").textContent = `${kSel === 0 ? "all k" : `k = ${kSel}`}: ${inIsland} orbits in the island, ${shown.length - inIsland} outside`;
}

function drawNewton(r: number) {
  DATA.orbits.forEach((o, i) => {
    // Only the orbits a guess at this k can reach; the others are not drawn.
    const c = colorOf[i];
    if (!o.island || !c) return;
    ctx.strokeStyle = c; ctx.lineWidth = 1.25 * r;
    for (const p of [o.a, o.b]) { const [x, y] = px(p[0], Math.abs(p[1])); ctx.beginPath(); ctx.arc(x, y, 4.5 * r, 0, 2 * Math.PI); ctx.stroke(); }
  });
  ctx.globalAlpha = 1;
  const { paths, dest } = DATA.byK[k]!;
  for (let g = 0; g < paths.length; g++) {
    const p = paths[g]!, n = p.length / 2, d = dest[g]!;
    if (n === 0) continue;
    if (d === -2) {
      const fade = Math.max(0, 1 - Math.max(0, s - (n - 1)));
      if (fade === 0) continue;
      ctx.globalAlpha = fade; ctx.fillStyle = "#d62728";
    } else if (d === -1 || colorOf[d] === null) { ctx.globalAlpha = 0.35; ctx.fillStyle = gray(); } // an orbit outside the island: in the background
    else { ctx.globalAlpha = 1; ctx.fillStyle = colorOf[d]!; }
    const [x, y] = at(p, s), [u, v] = px(x, Math.abs(y));
    ctx.fillRect(u - r, v - r, 2 * r, 2 * r);
  }
  ctx.globalAlpha = 1;
  $("status").textContent = `step ${Math.min(Math.floor(s), maxSteps)} of ${maxSteps} · ${paths.length} starts`;
}

function drawChosen(r: number) {
  // The launched orbit: its initial condition (where it is dropped from) bold, with a dot and a
  // cross; the other end, where it is at rest again half a period later, only a faint thin ring.
  if (chosen) {
    const o = DATA.orbits[chosen.orbit]!, [sx, sy] = chosen.at;
    const isStart = (p: Pt) => Math.hypot(p[0] - sx, Math.abs(p[1]) - sy) < 1e-12;
    const other = isStart(o.a) ? o.b : o.a, [ox, oy] = px(other[0], Math.abs(other[1])), [x, y] = px(sx, sy);
    ctx.strokeStyle = ctx.fillStyle = css("--text");
    if (Math.hypot(ox - x, oy - y) > 2 * r) {
      ctx.globalAlpha = 0.45; ctx.lineWidth = 0.75 * r;
      ctx.beginPath(); ctx.arc(ox, oy, 7 * r, 0, 2 * Math.PI); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.lineWidth = 2.5 * r;
    ctx.beginPath(); ctx.arc(x, y, 9 * r, 0, 2 * Math.PI); ctx.stroke();
    ctx.lineWidth = r;
    ctx.beginPath(); ctx.moveTo(x - 14 * r, y); ctx.lineTo(x - 10 * r, y); ctx.moveTo(x + 10 * r, y); ctx.lineTo(x + 14 * r, y);
    ctx.moveTo(x, y - 14 * r); ctx.lineTo(x, y - 10 * r); ctx.moveTo(x, y + 10 * r); ctx.lineTo(x, y + 14 * r); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 1.8 * r, 0, 2 * Math.PI); ctx.fill();
  }
}

function play() {
  setColors();
  maxSteps = Math.max(...DATA.byK[k]!.paths.map((p) => p.length / 2 - 1));
  startTime = null; requestAnimationFrame(frame);
}
function frame(now: number) {
  startTime ??= now;
  const t = Math.min((now - startTime) / STEP_MS - 0.6, maxSteps + 1);
  s = Math.max(t, 0); draw();
  if (t < maxSteps + 1) requestAnimationFrame(frame);
}

// The mode and the k slider. "All" (0) is the slider's left end, in Orbits only.
const slider = $<HTMLInputElement>("k");
slider.max = String(KMAX);
function setMode(m: "orbits" | "newton") {
  mode = m;
  $("mOrbits").classList.toggle("on", m === "orbits"); $("mNewton").classList.toggle("on", m === "newton");
  $("newtonCtl").hidden = $("helpNewton").hidden = m !== "newton"; $("helpOrbits").hidden = m !== "orbits";
  slider.min = m === "orbits" ? "0" : "1";
  if (m === "newton") kSel = kSel === 0 ? k : kSel;
  slider.value = String(kSel);
  setK();
}
function setK() {
  kSel = +slider.value;
  $("kVal").textContent = kSel === 0 ? "k = all" : `k = ${kSel}`;
  legend();
  if (mode === "newton") { k = kSel; play(); } else { startTime = -Infinity; draw(); }
}
function legend() {
  const L = $("legend");
  L.innerHTML = "";
  if (mode !== "orbits" || kSel !== 0) return;
  L.append("k:");
  for (let kk = 1; kk <= KMAX; kk++) {
    const e = document.createElement("span"); e.className = "sw"; e.style.background = kColor(kk); e.title = `k = ${kk}`;
    const lab = document.createElement("span"); lab.textContent = kk === 1 || kk % 5 === 0 || kk === KMAX ? String(kk) : "";
    L.append(e, lab);
  }
}
slider.oninput = setK;
$("mOrbits").onclick = () => setMode("orbits");
$("mNewton").onclick = () => setMode("newton");
$("play").onclick = play;
// Skip: move the clock to the end; a running animation draws its last frame and stops.
$("skip").onclick = () => {
  startTime = -Infinity; // even before the first frame (play() just reset it to null)
  s = maxSteps + 1; draw();
};
addEventListener("resize", () => { resize(); draw(); });

// --- clicking: the nearest converged dot (as drawn now) or island ring ------------------------------

canvas.addEventListener("click", (e) => {
  const rect = canvas.getBoundingClientRect(), dpr = devicePixelRatio || 1;
  const cx = (e.clientX - rect.left) * dpr, cy = (e.clientY - rect.top) * dpr, reach = 10 * dpr;
  let best = { d: reach, orbit: -1 };
  if (mode === "orbits") {
    for (const { i } of shownOrbits()) for (const p of [DATA.orbits[i]!.a, DATA.orbits[i]!.b]) {
      const [u, v] = px(p[0], Math.abs(p[1])), d = Math.hypot(u - cx, v - cy);
      if (d < best.d) best = { d, orbit: i };
    }
  } else {
  const { paths, dest } = DATA.byK[k]!;
  for (let g = 0; g < paths.length; g++) {
    if (dest[g]! < 0 || paths[g]!.length === 0) continue;
    const [x, y] = at(paths[g]!, s), [u, v] = px(x, Math.abs(y)), d = Math.hypot(u - cx, v - cy);
    if (d < best.d) best = { d, orbit: dest[g]! };
  }
  DATA.orbits.forEach((o, i) => {
    if (!o.island || !colorOf[i]) return; // only the rings drawn at this k
    for (const p of [o.a, o.b]) { const [u, v] = px(p[0], Math.abs(p[1])), d = Math.hypot(u - cx, v - cy); if (d < best.d) best = { d, orbit: i }; }
  });
  }
  if (best.orbit < 0) return;
  // Launch from the orbit's rest point nearest the click (either end, either sign of y: all are the same orbit).
  const o = DATA.orbits[best.orbit]!, X = X0 + (cx / W) * (X1 - X0), Y = Y1 - (cy / H) * (Y1 - Y0);
  const ends = [o.a, o.b, [o.a[0], -o.a[1]] as Pt, [o.b[0], -o.b[1]] as Pt].filter((p) => p[1] >= 0);
  const start = ends.reduce((p, q) => (Math.hypot(q[0] - X, q[1] - Y) < Math.hypot(p[0] - X, p[1] - Y) ? q : p));
  launch(best.orbit, start);
});

// --- the orbit ------------------------------------------------------------------------------------

const live = new LiveOrbit($("orbitHost"), $("overlay"), {
  speed: 1, tolerance: 1e-13, trailLength: 6000, regularize: true,
  onSample: (_y, t) => showTime(t),
  // Returns to the section (peaks of I). Running on (no repeat), every 2k-th return is the end of a
  // period: how far it is from the start at rest, |(x′ − x, y′ − y, ẋ′, ẏ′)| (as check-periods.ts).
  section: { event: island.event, direction: -1, onCrossing: (c) => onReturn(c.y) },
  viewStyle: { fade: 2.2, bodyScale: 0.75, halo: [2.6, 0.18], axes: false },
});
let periods = 0, tLast = 0, returns = 0;

function onReturn(y: Float64Array) {
  if (!chosen || $<HTMLInputElement>("repeat").checked) return;
  returns++;
  const o = DATA.orbits[chosen.orbit]!;
  if (returns % (2 * o.k) !== 0) return;
  const [x, yy] = chosen.at, p = island.coords(y), err = Math.hypot(p[0] - x, p[1] - yy, p[2], p[3]);
  periods++;
  addClosure(`period ${periods}: ${err.toExponential(1)} from the start at rest`);
}
function addClosure(line: string) { $("closures").textContent = `${line}\n` + $("closures").textContent; }

function speed() { return chosen ? (2 * DATA.orbits[chosen.orbit]!.halfPeriod) / +$<HTMLInputElement>("secs").value : 1; }

function launch(orbit: number, start: Pt) {
  chosen = { orbit, at: start }; periods = 0; tLast = 0; returns = 0;
  const o = DATA.orbits[orbit]!, T = 2 * o.halfPeriod, y0 = freeFallStart(system, start[0], start[1], ENERGY).y0;
  $("closures").textContent = "";
  const loop = $<HTMLInputElement>("repeat").checked
    ? { period: T, onPeriod: (c: number) => { periods++; addClosure(`period ${periods}: misses closing by ${c.toExponential(1)}`); } }
    : undefined;
  live.start(MASSES, y0, { xmin: -1.35, xmax: 1.35, ymin: -1.35, ymax: 1.35 }, loop);
  live.setSpeed(speed());
  $("closures").style.whiteSpace = "pre";
  showTime(0);
  draw();
}

function showTime(t: number) {
  if (!chosen) return;
  tLast = t;
  const o = DATA.orbits[chosen.orbit]!, [x, y] = chosen.at;
  // The other end, in the same mirror image as the start.
  const m = (p: Pt): Pt => [p[0], -p[1]], same = (p: Pt) => Math.hypot(p[0] - x, p[1] - y) < 1e-12;
  const other = same(o.a) ? o.b : same(o.b) ? o.a : same(m(o.a)) ? m(o.b) : m(o.a);
  $("info").innerHTML =
    `k = ${o.k}${o.island ? "" : " · outside the island"}${stabilityWords(o) ? ` · ${stabilityWords(o)}` : ""} · half period ${o.halfPeriod.toFixed(6)} (${(o.halfPeriod / 1.7789447675).toFixed(4)} × P's)<br>` +
    `start (${x.toFixed(10)}, ${y.toFixed(10)}) · other end (${other[0].toFixed(6)}, ${other[1].toFixed(6)})<br>` +
    `t = ${tLast.toFixed(2)} = ${(tLast / o.halfPeriod).toFixed(2)} half periods`;
}

$("secs").oninput = () => { $("secsVal").textContent = $<HTMLInputElement>("secs").value; live.setSpeed(speed()); };
$("secsVal").textContent = $<HTMLInputElement>("secs").value;
$("repeat").onchange = () => { if (chosen) launch(chosen.orbit, chosen.at); };

resize(); setColors(); setMode("orbits");
