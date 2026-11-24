// The demo prototype (NOTES.md §3, §5, §6). Left: Simó's picture of the starts on 𝒞₂ (map.ts) above
// the live orbit (LiveOrbit, regularized, fixed frame). Right: the section 𝒞 (section.ts).
// Dragging on the map scrubs through the grid starts: the start's initial condition replaces the
// orbit, and its stored torus (survey orbits/<id>.bin) with its surviving neighbors' tori faintly
// fills the section. Releasing launches the start under the pointer, and its map iterates land on the torus as the animation reaches them (newest in orange).
// Starts off the grid (the E button, or ?x=&y= in the URL) get their torus from a worker (torus-worker.ts).
// URL: ?x=…&y=… (a start), ?speed=… (time units per second), ?mode=3d.

import "../../../viz/viz.css";
import "../../../examples/page.css";
import { LiveOrbit } from "../../../viz/live-orbit.ts";
import { currentTheme } from "../../../viz/theme.ts";
import { initialLook, look, onLook, setLook } from "./look.ts";
import type { Syzygy } from "../../../src/index.ts";
import { SimoMap, type Cell } from "./map.ts"; // coloring: Simó's (survived or not) only, for now; map.ts keeps "chaos"
import { COORDS, PAIRS, SectionView, VIRIDIS_CSS } from "./section.ts";
import { MASSES, PASSAGES_PER_MAP, SIMO, SIMO_DATA, sectionCoords, startState } from "../eight-section/core.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
setLook(initialLook()); // before the panels read their colors
const P = new URLSearchParams(location.search);

// --- the section ---------------------------------------------------------------------------------

const section = new SectionView($("secPane"), $<HTMLCanvasElement>("sec"), { lx: $("lx"), ly: $("ly"), lz: $("lz"), legend: $("legend"), legendName: $("legendName"), lo: $("lo"), hi: $("hi") });
$("bar").style.background = VIRIDIS_CSS;
const pairSel = $<HTMLSelectElement>("pair");
pairSel.innerHTML = PAIRS.map((p, i) => `<option value="${i}">${p.label}</option>`).join("");
pairSel.addEventListener("change", () => { section.pair = Number(pairSel.value); section.setView(); });
const axSel = ["ax", "ay", "az"].map((id) => $<HTMLSelectElement>(id));
axSel.forEach((s, i) => {
  s.innerHTML = COORDS.map((c, k) => `<option value="${k}">${c}</option>`).join(""); s.value = String(section.axes[i]);
  s.addEventListener("change", () => {
    const v = Number(s.value), j = section.axes.indexOf(v);
    if (j >= 0 && j !== i) { section.axes[j] = section.axes[i]!; axSel[j]!.value = String(section.axes[j]); } // keep three distinct
    section.axes[i] = v; section.setView();
  });
});
function setMode(m: "2d" | "3d"): void {
  section.mode = m;
  $("m2").classList.toggle("on", m === "2d"); $("m3").classList.toggle("on", m === "3d");
  pairSel.hidden = m !== "2d"; $("axes3").hidden = m !== "3d";
  section.setView();
}
$("fit").addEventListener("click", () => section.fitNow());
$("m2").addEventListener("click", () => setMode("2d"));
$("m3").addEventListener("click", () => setMode("3d"));
setMode(P.get("mode") === "3d" ? "3d" : "2d");

// The whole torus, in a worker.
const worker = new Worker(new URL("./torus-worker.ts", import.meta.url), { type: "module" });
let token = 0, fullStatus = "";
worker.onmessage = (e: MessageEvent<{ token: number; points: Float32Array; stopped: string; iterates: number; passages: number }>) => {
  if (e.data.token !== token) return;
  const kind = e.data.stopped === "returns" ? "stable" : e.data.stopped === "collision" ? "collision" : e.data.stopped === "escape" ? "escape" : "other";
  stopAt = kind === "stable" ? null : { passages: e.data.passages, kind };
  launched.torus = e.data.points; launched.neighbors = [];
  if (!hovering) showLaunched();
  fullStatus = e.data.stopped === "returns" ? `torus: all ${e.data.iterates} returns` : `survey: near-${e.data.stopped} after ${e.data.iterates} returns`;
  showCount();
};

// Stored tori (the survey's section points), cached; neighbors thinned for the background.
const SURVEY = "/eight-section/eight/orbits";
// Background tori: the `count` nearest surviving grid starts, each thinned so the total stays
// near BUDGET points. (Slider; each one is a file fetch, cached.)
const BUDGET = 300_000;
const nbrIn = $<HTMLInputElement>("nbr");
const NEIGHBORS = { count: Number(P.get("nbr") ?? nbrIn.value) };
nbrIn.value = String(NEIGHBORS.count);
const showNbr = () => { $("nbrVal").textContent = nbrIn.value; };
showNbr();
nbrIn.addEventListener("input", showNbr);
nbrIn.addEventListener("change", async () => {
  NEIGHBORS.count = Number(nbrIn.value); showNbr();
  if (launchedCell) { const got = await storedWithNeighbors(launchedCell); launched.neighbors = got.neighbors; if (!hovering) section.setNeighbors(launched.neighbors); }
});
const cache = new Map<number, Promise<Float32Array>>();
function stored(id: number): Promise<Float32Array> {
  if (!cache.has(id)) cache.set(id, fetch(`${SURVEY}/${id}.bin`).then(async (r) => (r.ok ? new Float32Array(await r.arrayBuffer()) : new Float32Array(0))));
  return cache.get(id)!;
}
function thin(a: Float32Array, n: number): Float32Array {
  const m = a.length / 4;
  if (m <= n) return a;
  const out = new Float32Array(4 * n);
  for (let k = 0; k < n; k++) out.set(a.subarray(4 * Math.floor((k * m) / n), 4 * Math.floor((k * m) / n) + 4), 4 * k);
  return out;
}
async function storedWithNeighbors(c: Cell): Promise<{ torus: Float32Array; neighbors: Float32Array[] }> {
  const n = NEIGHBORS.count, radius = Math.min(25, Math.max(3, Math.ceil(Math.sqrt(n)))); // a square of about n survivors (more where some are lost)
  const near = n ? map.neighbors(c.x, c.y, radius, n) : [];
  const [torus, ...rest] = await Promise.all([stored(c.id), ...near.map((m) => stored(m.id))]);
  const per = Math.min(1500, Math.floor(BUDGET / Math.max(1, near.length))); // thin: background should read as a haze
  return { torus: torus!, neighbors: rest.map((a) => thin(a, per)) };
}

/** What the section shows when not hovering: the launched start's torus and neighbors. */
const launched: { torus: Float32Array | null; neighbors: Float32Array[] } = { torus: null, neighbors: [] };
let hovering = false, hoverToken = 0, hoverId = -1;
// The frame stays fixed only while scrubbing; the launched start's torus is always fitted.
function showLaunched(): void { section.setTorus(launched.torus, true); section.setNeighbors(launched.neighbors); section.setLiveVisible(true); }
async function hover(c: Cell | null): Promise<void> {
  if (!c || c.iterates < 50) { if (hovering) { hovering = false; hoverId = -1; showLaunched(); } return; } // nothing stored there
  if (c.id === hoverId) return;
  hoverId = c.id; hovering = true;
  const t = ++hoverToken, got = await storedWithNeighbors(c);
  if (t !== hoverToken || !hovering) return;
  section.setLiveVisible(false);
  section.setTorus(got.torus); section.setNeighbors(got.neighbors);
}
function leave(): void { hoverToken++; hoverId = -1; if (hovering) { hovering = false; showLaunched(); } }

// --- the orbit -----------------------------------------------------------------------------------

const speedIn = $<HTMLInputElement>("speed");
if (P.has("speed")) speedIn.value = String(Math.log10(Number(P.get("speed"))));
const speed = () => 10 ** Number(speedIn.value);
// Every syzygy draws a faint dark line through the bodies; every 6th (a return of the map, a new
// point on the torus) a bright orange one, the color of the newest torus point.
const syzygyStyle = (z: Syzygy) => {
  if (z.t < 1e-9) return null; // the collinear start
  return (passages + 1) % PASSAGES_PER_MAP === 0 ? { color: look().now, ms: 1400 } : { color: look().syzygy, ms: 700 };
};
const live = new LiveOrbit($("orbit"), $("overlay"), { speed: speed(), tolerance: 1e-12, trailLength: 3000, regularize: true, onSyzygy, syzygyStyle, onSample,
  // Trails stay faint for most of their length and brighten toward the body; finer bodies with a
  // soft halo; no axis cross (the syzygy lines are the only lines through the picture).
  viewStyle: { fade: 2.2, bodyScale: 0.75, halo: [2.6, 0.18], axes: false } });
const showSpeed = () => { $("speedVal").textContent = `${speed().toFixed(1)}×`; };
const playSpeed = () => (frozen ? 0 : speed());
speedIn.addEventListener("input", () => { live.setSpeed(playSpeed()); showSpeed(); });
showSpeed();

let passages = 0, iterates = 0;
function showCount(): void { $("count").textContent = `${passages.toLocaleString()} syzygies · ${iterates.toLocaleString()} returns${fullStatus ? ` · ${fullStatus}` : " · computing torus…"}`; }

// Where Simó's run of this start stopped (from the survey, or the worker): the animation freezes
// there with a note, since nothing past that point was computed in the survey. The browser's
// integrator could go on (it regularizes close passes): "continue anyway" lets it.
let stopAt: { passages: number; kind: "collision" | "escape" | "other" } | null = null, frozen = false;
function freeze(): void {
  if (!stopAt) return;
  frozen = true; live.setSpeed(0);
  const what = stopAt.kind === "collision" ? "near-collision: two bodies within 10⁻⁶" : stopAt.kind === "escape" ? "near-escape: two bodies more than 10 apart" : "stopped";
  $("stopText").textContent = `Simó's run stops here (${what}) after ${stopAt.passages.toLocaleString()} syzygies, ${Math.floor(stopAt.passages / 6).toLocaleString()} returns. The survey computes nothing past this point.`;
  $("stopNote").hidden = false; $("count").hidden = true;
}
function unfreeze(): void { frozen = false; $("stopNote").hidden = true; $("count").hidden = false; }
$("goOn").addEventListener("click", () => { stopAt = null; unfreeze(); live.setSpeed(speed()); });
/** Each drawn state: once past the survey's last syzygy, freeze at the close pass or the escape. */
function onSample(y: Float64Array): void {
  if (!stopAt || frozen || passages < stopAt.passages) return;
  const d = [[0, 1], [0, 2], [1, 2]].map(([i, j]) => Math.hypot(y[2 * j]! - y[2 * i]!, y[2 * j + 1]! - y[2 * i + 1]!));
  if ((stopAt.kind === "collision" && Math.min(...d) < 1e-3) || (stopAt.kind === "escape" && Math.max(...d) > 10)) freeze();
}

function onSyzygy(z: Syzygy): void {
  if (z.t < 1e-9) return; // the start is itself collinear (the Euler configuration)
  if (stopAt && passages >= stopAt.passages && !frozen) { freeze(); return; } // fallback: past the survey's last syzygy
  passages++;
  if (passages % PASSAGES_PER_MAP === 0) { iterates++; section.addLive(sectionCoords(z.y)); }
  showCount();
}

let launchedCell: Cell | null = null;
function launch(x: number, y: number, cell?: Cell): void {
  // A start exactly on the grid (from the URL, a preset like data 3, or typed) uses its stored torus.
  if (!cell) { const c = map.cell(x, y); if (c && Math.abs(c.x - x) < 1e-9 && Math.abs(c.y - y) < 1e-9) cell = c; }
  launchedCell = cell ?? null;
  $("eight").classList.toggle("on", Math.abs(SIMO.E.x - x) < 1e-12 && Math.abs(SIMO.E.y - y) < 1e-12);
  map.select(x, y);
  const y0 = startState(x, y);
  passages = 0; iterates = 0; fullStatus = "";
  unfreeze();
  const fate = cell ? map.fateOf(cell) : null;
  stopAt = fate && fate.kind !== "stable" ? { passages: fate.passages, kind: fate.kind } : null; // off-grid: set by the worker
  launched.torus = null; launched.neighbors = [];
  section.clearLive();
  section.addLive(sectionCoords(y0));
  const t = ++token;
  if (cell && cell.iterates >= 50) {
    storedWithNeighbors(cell).then((got) => {
      if (t !== token) return;
      Object.assign(launched, got);
      fullStatus = cell.iterates >= 5000 ? "stored torus: all 5000 returns" : `survey: ${map.fateOf(cell).kind === "collision" ? "near-collision" : "near-escape"} after ${cell.iterates} returns`;
      if (!hovering) showLaunched();
      showCount();
    });
  } else {
    if (!hovering) showLaunched();
    worker.postMessage({ token: t, x, y });
  }
  const r = 0.62; // the eight at h = −½ spans about ±0.55; a little room for wider orbits
  live.start(MASSES, y0, { xmin: -r, xmax: r, ymin: -r, ymax: r });
  live.setSpeed(playSpeed());
  history.replaceState(null, "", `?x=${x}&y=${y}${section.mode === "3d" ? "&mode=3d" : ""}`);
  showCount();
}

$("eight").addEventListener("click", () => { launchedId = -1; launch(SIMO.E.x, SIMO.E.y); });

// While hovering: the orbit is paused and hidden, and the hovered start is drawn instead: the
// Euler configuration (m3 at the center) with each body's velocity as an arrow.
let launchedId = -1; // the grid start now playing: hovering it previews nothing
const preview = $<HTMLCanvasElement>("preview"), pctx = preview.getContext("2d")!;
const ARROW = 0.12; // world length per unit of velocity
let previewCell: Cell | null = null;
function showPreview(c: Cell | null): void {
  previewCell = c;
  const on = c !== null;
  preview.hidden = !on;
  $("orbit").style.visibility = on ? "hidden" : "";
  $("orbitTitle").textContent = on ? "initial condition · release to launch" : "orbit (fixed frame)";
  live.setSpeed(on ? 0 : playSpeed());
  if (!c) return;
  const dpr = devicePixelRatio, w = preview.clientWidth, h = preview.clientHeight;
  if (preview.width !== w * dpr || preview.height !== h * dpr) { preview.width = w * dpr; preview.height = h * dpr; }
  pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  pctx.clearRect(0, 0, w, h);
  // World → pane pixels, from the orbit view's own mapping (so the preview sits where the orbit will).
  const r = preview.getBoundingClientRect(), a = live.pointAt(r.left, r.top), b = live.pointAt(r.left + 100, r.top + 100);
  const X = (x: number) => ((x - a.x) / (b.x - a.x)) * 100, Y = (y: number) => ((y - a.y) / (b.y - a.y)) * 100;
  const y0 = startState(c.x, c.y), theme = currentTheme();
  pctx.strokeStyle = theme.grid; pctx.lineWidth = 1;
  pctx.beginPath(); pctx.moveTo(X(y0[0]!), Y(0)); pctx.lineTo(X(y0[2]!), Y(0)); pctx.stroke(); // the line they lie on
  for (let i = 0; i < 3; i++) {
    const px = X(y0[2 * i]!), py = Y(y0[2 * i + 1]!), qx = X(y0[2 * i]! + ARROW * y0[6 + 2 * i]!), qy = Y(y0[2 * i + 1]! + ARROW * y0[7 + 2 * i]!);
    pctx.strokeStyle = pctx.fillStyle = theme.bodies[i]!; pctx.lineWidth = 2;
    pctx.beginPath(); pctx.moveTo(px, py); pctx.lineTo(qx, qy); pctx.stroke();
    const ang = Math.atan2(qy - py, qx - px);
    pctx.beginPath(); pctx.moveTo(qx, qy); pctx.lineTo(qx - 9 * Math.cos(ang - 0.4), qy - 9 * Math.sin(ang - 0.4)); pctx.lineTo(qx - 9 * Math.cos(ang + 0.4), qy - 9 * Math.sin(ang + 0.4)); pctx.fill();
    pctx.beginPath(); pctx.arc(px, py, 6, 0, 2 * Math.PI); pctx.fill();
  }
  pctx.fillStyle = theme.textSecondary; pctx.font = "12px system-ui";
  pctx.fillText(`v₃ = (${c.x.toFixed(4)}, ${c.y.toFixed(4)}),  v₁ = v₂ = −½ v₃`, 12, h - 14);
}

// --- Simó's picture ------------------------------------------------------------------------------

const map = new SimoMap($<HTMLCanvasElement>("map"), {
  scrub: (c) => { const other = c && c.id !== launchedId ? c : null; hover(other); showPreview(other); },
  end: () => { leave(); showPreview(null); },
  pick: (c) => { launchedId = c.id; launch(c.x, c.y, c); },
  hover: (text) => { $("hover").textContent = text; },
});
await map.load("/eight-section/demo");

// Light / dark: the button flips the look; every panel redraws from it.
const lookBtn = $("lookBtn");
const showLookBtn = () => { lookBtn.textContent = look().name === "paper" ? "☾" : "☀"; lookBtn.title = look().name === "paper" ? "Dark mode" : "Light mode"; };
lookBtn.addEventListener("click", () => setLook(look().name === "paper" ? "night" : "paper"));
onLook(() => { map.restyle(); section.restyle(); if (previewCell) showPreview(previewCell); showLookBtn(); });
showLookBtn();
launch(Number(P.get("x") ?? SIMO_DATA[2]!.x), Number(P.get("y") ?? SIMO_DATA[2]!.y));
