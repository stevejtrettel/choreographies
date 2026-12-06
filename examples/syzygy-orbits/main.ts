// Syzygy words, start by start. Left: the census map (viz/census-map.ts), each
// free-fall start (x, y) colored by the beginning of its syzygy word. Click a start
// and, right, its orbit is integrated live (viz/live-orbit.ts, switching Levi-Civita),
// and its syzygy word is spelled out as the syzygies happen, under the census's word
// for the same start. Letters are colored by body, like the bodies; the first n
// letters (the ones the map is colored by) are bold, and a letter where the two words
// differ is boxed. A click on the map picks the start of the census square under it
// (the ring), so the two words are for the same start.
// Trust: a second run of the same start in Lemaître's regularization shadows the live
// one (twin-check.ts). The chart under the orbit shows the distance between the two,
// as a fraction of the size; the orbit stops where trust ends, and says why.
// Click in the orbit picture to start body 3 there, with bodies 1 and 2 where they
// started in the current orbit: that is the free-fall start (x, y) with body 3 at the
// click, once bodies 1 and 2 are moved to (∓1/2, 0). It can be outside the census
// region (then there is no census word).
// Loads the census data in data/census/ (served at /census/ by vite.config.ts).
// Optional URL parameters: ?x=…&y=…&L=<letters>&speed=<multiplier>

import "../../viz/viz.css";
import "../../viz/page.css";
import { freeFallStart, NBodySystem } from "../../src/index.ts";
import { CensusMap, css, loadCensus, type CensusPoint } from "../../viz/census-map.ts";
import { CensusControls } from "../../viz/census-controls.ts";
import { LiveOrbit } from "../../viz/live-orbit.ts";
import { LineChart } from "../../viz/line-chart.ts";
import { currentTheme, onThemeChange } from "../../viz/theme.ts";
import { TwinCheck, type TrustEnd } from "./twin-check.ts";

const MASSES = [1, 1, 1];
const ENERGY = -1;
const TOLERANCE = 1e-13; // both runs
const VIEW_FACTOR = 2.5; // view half-width, in units of the start's largest distance from the center of mass
const MAX_SPELLED = 80; // letters of the live word shown
const CHART_DT = 0.02; //  time between points of the distance chart

const $ = (id: string) => document.getElementById(id)!;
const params = new URLSearchParams(location.search);
const system = new NBodySystem({ masses: MASSES });
let bodyColors = currentTheme().bodies;
onThemeChange((t) => { bodyColors = t.bodies; showWords(); });

// --- The orbit, its twin, and the chart of the distance between them.
let speed = Number(params.get("speed") ?? 1);
/** The start shown: (x, y), its scale, its initial state, and its census word (null: being looked up; "none": not in the map data). */
let current: { x: number; y: number; scale: number; y0: Float64Array; census: CensusPoint | null | "none" } | null = null;
let spelled = "", lastT = 0, lastChartT = -Infinity;
const twin = new TwinCheck(MASSES, TOLERANCE);
const chart = new LineChart($("chart"), { scale: "log", xLabel: "t", yLabel: "distance between the two runs / size", minXSpan: 10, guides: [{ y: 1e-3, label: "diverged" }] });
// The chart redraws only when asked, and only if something changed: ask every frame.
const drawChart = (): void => { chart.render(); requestAnimationFrame(drawChart); };
requestAnimationFrame(drawChart);
const live = new LiveOrbit($("orbit"), $("overlay"), {
  speed: 1,
  tolerance: TOLERANCE,
  trailLength: 2000,
  regularize: true,
  onSample: (y, t) => {
    const end = twin.sample(y, t);
    if (t - lastChartT >= CHART_DT && twin.distance > 0) { chart.push(t, twin.distance); lastChartT = t; }
    if (end) endTrust(end);
    else showTrust();
  },
  onSyzygy: (z) => {
    if (twin.end) return;
    spelled += String(z.middle + 1); lastT = z.t;
    const end = twin.syzygy(z);
    if (end) endTrust(end);
    showWords();
  },
});

function endTrust(end: TrustEnd): void {
  live.stop();
  chart.mark(end.t, "trust ends");
  showTrust();
  showWords();
}
function showTrust(): void {
  const box = $("trust"), end = twin.end;
  if (current === null) { box.textContent = ""; return; }
  box.className = `census-meta ${end ? "ended" : "ok"}`;
  box.textContent = end
    ? `Stopped at t = ${end.t.toFixed(2)}: trusted to ${end.letters} letters; then ${end.reason} (${end.detail}).`
    : `Trusted so far: ${twin.letters} letters · the runs are ${twin.distance.toExponential(1)} of the size apart`;
}

function launch(x: number, y: number, p: CensusPoint | null): void {
  const { y0, scale } = freeFallStart(system, x, y, ENERGY);
  let r = 0;
  for (let i = 0; i < 3; i++) r = Math.max(r, Math.hypot(y0[2 * i]!, y0[2 * i + 1]!));
  const R = VIEW_FACTOR * r;
  current = { x, y, scale, y0: Float64Array.from(y0), census: p };
  spelled = ""; lastT = 0; lastChartT = -Infinity;
  chart.clear();
  twin.start(y0);
  live.setSpeed(speed * scale ** 1.5); // the scaled motion is scale^{3/2} slower: keep its natural pace
  live.start(MASSES, y0, { xmin: -R, xmax: R, ymin: -R, ymax: R });
  map.setMarker({ x, y });
  $("title").textContent = `Start (${x.toFixed(6)}, ${y.toFixed(6)})`;
  $("words").hidden = false;
  const url = new URL(location.href);
  url.searchParams.set("x", String(x));
  url.searchParams.set("y", String(y));
  history.replaceState(null, "", url);
  if (p === null) void map.startAt(x, y).then((q) => {
    if (current === null || current.x !== x || current.y !== y) return; // another start since
    current.census = q ?? "none";
    showWords();
  });
  showTrust();
  showWords();
}

// --- The map (its controls report a change at once, so the orbit's state comes first).
const census = await loadCensus();
const map = new CensusMap($("map"), census, {
  letters: Number(params.get("L") ?? 13),
  onHover: (p) => hover(p),
  onClick: (p) => { if (p !== null) launch(p.start.x, p.start.y, p); },
  onChange: () => showWords(),
});
new CensusControls($("controls"), map, { onChange: () => showWords() });

// --- Clicks in the orbit picture (after the map exists, which launch() uses): body 3
// starts at the click, bodies 1 and 2 where they started.
let down: [number, number] | null = null;
$("orbit").addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; });
$("orbit").addEventListener("pointerup", (e) => {
  if (down === null || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
  down = null;
  const p = live.pointAt(e.clientX, e.clientY);
  // The similarity taking the starting positions of bodies 1 and 2 to (−1/2, 0) and
  // (1/2, 0) takes the click to (x, y): x + iy = (p − m) / (q2 − q1), m their midpoint.
  const q = current?.y0 ?? Float64Array.of(-0.5, 0, 0.5, 0);
  const ax = q[2]! - q[0]!, ay = q[3]! - q[1]!, cx = p.x - (q[0]! + q[2]!) / 2, cy = p.y - (q[1]! + q[3]!) / 2, n = ax * ax + ay * ay;
  const x = (cx * ax + cy * ay) / n, y = (cy * ax - cx * ay) / n;
  if (Math.abs(y) < 1e-9) return; // collinear: the start is itself a syzygy
  launch(x, y, null);
});

for (const b of $("speed").querySelectorAll<HTMLButtonElement>("button")) b.classList.toggle("on", Number(b.dataset.v) === speed);
for (const b of $("speed").querySelectorAll<HTMLButtonElement>("button")) b.onclick = () => {
  speed = Number(b.dataset.v);
  for (const o of $("speed").querySelectorAll("button")) o.classList.toggle("on", o === b);
  if (current) live.setSpeed(speed * current.scale ** 1.5);
};

// --- The two words.
const letter = (ch: string, cls: string) => `<span class="letter ${cls}" style="color:${bodyColors[Number(ch) - 1] ?? "inherit"}">${ch}</span>`;
function showWords(): void {
  if (current === null) return;
  const p = current.census === "none" ? null : current.census, L = map.letters;
  if (current.census === "none") $("censusWord").textContent = "not a start in the census data";
  else if (p === null) $("censusWord").textContent = "(looking it up…)";
  else {
    const B = map.current, sw = `<span class="census-swatch" style="background:${css(p.beginning >= 0 ? B.colors[p.beginning]! : map.untrustedColor)}"></span>`;
    const lost = p.reason === "complete" ? "" : `<span class="lost">${"·".repeat(Math.max(0, census.letters - p.word.length))}</span>`;
    $("censusWord").innerHTML = sw + [...p.word].map((ch, i) => letter(ch, i < L ? "pre" : "rest")).join("") + lost;
  }
  const compared = p === null ? 0 : Math.min(p.trusted, p.word.length);
  let differs = -1;
  $("liveWord").innerHTML = `<span class="census-swatch" style="visibility:hidden"></span>` + [...spelled.slice(0, MAX_SPELLED)].map((ch, i) => {
    const off = p !== null && i < compared && ch !== p.word[i];
    if (off && differs < 0) differs = i;
    return letter(ch, `${i < L ? "pre" : "rest"}${off ? " differs" : ""}${i >= census.letters ? " extra" : ""}`);
  }).join("") + (spelled.length > MAX_SPELLED ? "…" : "");
  const agree = p === null ? ""
    : differs >= 0 ? ` · differs from the census at letter ${differs + 1}`
    : spelled.length >= compared ? ` · agrees with the census's ${compared} trusted letters`
    : " · agrees with the census so far";
  const trust = p !== null && p.reason !== "complete" ? ` · the census trusts ${p.trusted} letters (${p.reason})` : "";
  $("status").textContent = `${spelled.length} syzygies, t = ${lastT.toFixed(2)}${agree}${trust}`;
}

// --- Hover card on the map.
function hover(p: CensusPoint | null): void {
  const box = $("hover");
  if (p === null) { box.className = "census-card empty"; box.textContent = "No start here."; return; }
  const L = map.letters, B = map.current, pre = Math.min(L, p.trusted);
  box.className = "census-card";
  box.innerHTML = `<span class="census-word"><span class="census-swatch" style="background:${css(p.beginning >= 0 ? B.colors[p.beginning]! : map.untrustedColor)}"></span><span class="pre">${p.word.slice(0, pre)}</span><span class="rest">${p.word.slice(pre)}</span></span>`;
}

const px = Number(params.get("x")), py = Number(params.get("y"));
if (params.has("x") && params.has("y")) launch(px, py, null);
