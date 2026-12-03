// The first syzygies of free fall, for the talk. Left: the census map (viz/census-map.ts),
// each free-fall start (x, y) colored by the first 1 to 5 letters of its syzygy word.
// Click a start and, right, its orbit is integrated live (switching Levi-Civita) at a slow
// pace. A line is drawn at each syzygy and its letter, the middle body, is spelled in that
// body's color. The orbit runs through as many syzygies as the map has letters, then
// continues a little (STOP_AFTER) and stops. The word is never longer than that: a syzygy
// beyond it is not spelled, and stops the orbit.
// Loads the census data in data/census/ (served at /census/ by vite.config.ts).
// Optional URL parameters: ?x=…&y=…&L=<1 to 5>&speed=<multiplier>

import "../../viz/viz.css";
import "../../viz/page.css";
import { freeFallStart, NBodySystem } from "../../src/index.ts";
import { CensusMap, loadCensus, type CensusPoint } from "../../viz/census-map.ts";
import { LiveOrbit } from "../../viz/live-orbit.ts";
import { currentTheme, onThemeChange } from "../../viz/theme.ts";

const MASSES = [1, 1, 1];
const ENERGY = -1;
const VIEW_FACTOR = 2.5; // view half-width, in units of the start's largest distance from the center of mass
/** After the last syzygy, the orbit runs on for this fraction of the time since the syzygy before it (at least MIN_EXTRA). */
const STOP_AFTER = 0.3, MIN_EXTRA = 0.02;

const $ = (id: string) => document.getElementById(id)!;
const params = new URLSearchParams(location.search);
const system = new NBodySystem({ masses: MASSES });
const speed = Number(params.get("speed") ?? 0.5);
let bodyColors = currentTheme().bodies;

const MAX_LETTERS = 5; // the buttons go up to this
let letters = Math.min(Math.max(Number(params.get("L") ?? 1), 1), MAX_LETTERS);
let current: { x: number; y: number } | null = null;
let spelled = "", stopAt = Infinity, stopped = false, lastSyzygyT = 0;

const live = new LiveOrbit($("orbit"), $("overlay"), {
  speed: 1,
  tolerance: 1e-12,
  trailLength: 2000,
  regularize: true,
  onSample: (_y, t) => {
    if (t < stopAt) return;
    live.stop();
    stopped = true;
    showWord();
  },
  onSyzygy: (z) => {
    if (spelled.length >= letters) { // one more than asked for: not part of the word
      live.stop();
      stopped = true;
      showWord();
      return;
    }
    spelled += String(z.middle + 1);
    if (spelled.length === letters) stopAt = z.t + Math.max(STOP_AFTER * (z.t - lastSyzygyT), MIN_EXTRA);
    lastSyzygyT = z.t;
    showWord();
  },
});
live.setCodedSyzygies(true);

const letter = (ch: string) => `<span style="color:${bodyColors[Number(ch) - 1]}">${ch}</span>`;

function showWord(): void {
  $("words").hidden = current === null;
  $("word").innerHTML = [...spelled].map(letter).join("");
  $("status").textContent = stopped ? `${letters === 1 ? "The first syzygy" : `The first ${letters} syzygies`}, and a little after.`
    : spelled.length === 0 ? "Waiting for the first syzygy…" : `${spelled.length} of ${letters} syzygies`;
}

function launch(x: number, y: number): void {
  const { y0, scale } = freeFallStart(system, x, y, ENERGY);
  let r = 0;
  for (let i = 0; i < 3; i++) r = Math.max(r, Math.hypot(y0[2 * i]!, y0[2 * i + 1]!));
  const R = VIEW_FACTOR * r;
  current = { x, y };
  spelled = ""; stopAt = Infinity; stopped = false; lastSyzygyT = 0;
  live.setSpeed(speed * scale ** 1.5); // the scaled motion is scale^{3/2} slower: keep its natural pace
  live.start(MASSES, y0, { xmin: -R, xmax: R, ymin: -R, ymax: R });
  map.setMarker({ x, y });
  $("title").textContent = `Start (${x.toFixed(4)}, ${y.toFixed(4)})`;
  showWord();
  const url = new URL(location.href);
  url.searchParams.set("x", String(x));
  url.searchParams.set("y", String(y));
  history.replaceState(null, "", url);
}

// --- The map, and the buttons that set how many letters color it.
const census = await loadCensus();
const map = new CensusMap($("map"), census, {
  letters,
  onHover: (p) => hover(p),
  onClick: (p) => { if (p !== null) launch(p.start.x, p.start.y); },
});

function setLetters(L: number): void {
  letters = L;
  map.setLetters(L);
  for (const b of $("letters").querySelectorAll<HTMLButtonElement>("button")) b.classList.toggle("on", Number(b.dataset.v) === L);
  const url = new URL(location.href);
  url.searchParams.set("L", String(L));
  history.replaceState(null, "", url);
  hover(null);
  if (current !== null) launch(current.x, current.y); // the same start, now through L syzygies
}
for (const b of $("letters").querySelectorAll<HTMLButtonElement>("button")) b.onclick = () => setLetters(Number(b.dataset.v));
setLetters(letters);

onThemeChange((t) => { bodyColors = t.bodies; keys(); showWord(); });
function keys(): void { [1, 2, 3].forEach((k) => { $(`k${k}`).style.color = bodyColors[k - 1]!; }); }
keys();

// --- Hover card on the map: the first letters of the start's word.
function hover(p: CensusPoint | null): void {
  const box = $("hover");
  if (p === null) { box.className = "census-card empty"; box.textContent = "Hover to read a start's first letters; click to watch its orbit."; return; }
  box.className = "census-card";
  box.innerHTML = `<span class="census-word">${[...p.word.slice(0, letters)].map(letter).join("")}</span>`;
}

const px = Number(params.get("x")), py = Number(params.get("y"));
if (params.has("x") && params.has("y")) launch(px, py);
