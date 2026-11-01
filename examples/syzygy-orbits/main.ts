// Syzygy words, start by start. Left: the census map (viz/census-map.ts), each
// free-fall start (x, y) colored by the beginning of its syzygy word. Click a start
// and, right, its orbit is integrated live (viz/live-orbit.ts, regularized), and its
// syzygy word is spelled out as the syzygies happen, under the census's word for the
// same start. Letters are colored by body, like the bodies; the first n letters (the
// ones the map is colored by) are bold, and a letter where the two words differ is
// boxed. A click picks the start of the census square under it (the ring on the map),
// so the two words are for the same start.
// Needs the census tiles: node slop/census-tiles.ts survey swirl (served at /census/
// by vite.config.ts).
// Optional URL parameters: ?x=…&y=…&L=<letters>&speed=<multiplier>

import "../../viz/viz.css";
import "../page.css";
import { freeFallStart, NBodySystem } from "../../src/index.ts";
import { CensusMap, css, loadCensus, type CensusPoint } from "../../viz/census-map.ts";
import { CensusControls } from "../../viz/census-controls.ts";
import { LiveOrbit } from "../../viz/live-orbit.ts";
import { currentTheme, onThemeChange } from "../../viz/theme.ts";

const MASSES = [1, 1, 1];
const ENERGY = -1;
const VIEW_FACTOR = 2.5; // view half-width, in units of the start's largest distance from the center of mass
const MAX_SPELLED = 60; // letters of the live word shown

const $ = (id: string) => document.getElementById(id)!;
const params = new URLSearchParams(location.search);
const system = new NBodySystem({ masses: MASSES });
let bodyColors = currentTheme().bodies;
onThemeChange((t) => { bodyColors = t.bodies; showWords(); });

// --- The orbit.
let speed = Number(params.get("speed") ?? 1);
let current: { x: number; y: number; scale: number; census: CensusPoint | null } | null = null;
let spelled = "", lastT = 0;
const live = new LiveOrbit($("orbit"), $("overlay"), {
  speed: 1,
  tolerance: 1e-12,
  trailLength: 2000,
  regularize: true,
  onSyzygy: (z) => { spelled += String(z.middle + 1); lastT = z.t; showWords(); },
});

// --- The map (its controls report a change at once, so the orbit's state comes first).
const census = await loadCensus();
const map = new CensusMap($("map"), census, {
  letters: Number(params.get("L") ?? 4),
  onHover: (p) => hover(p),
  onClick: (p) => { if (p !== null) launch(p.start.x, p.start.y, p); },
  onChange: () => { lookUpCensusWord(); showWords(); },
});
new CensusControls($("controls"), map, { onChange: () => showWords() });

function launch(x: number, y: number, p: CensusPoint | null): void {
  const { y0, scale } = freeFallStart(system, x, y, ENERGY);
  let r = 0;
  for (let i = 0; i < 3; i++) r = Math.max(r, Math.hypot(y0[2 * i]!, y0[2 * i + 1]!));
  const R = VIEW_FACTOR * r;
  current = { x, y, scale, census: p };
  spelled = ""; lastT = 0;
  live.setSpeed(speed * scale ** 1.5); // the scaled motion is scale^{3/2} slower: keep its natural pace
  live.start(MASSES, y0, { xmin: -R, xmax: R, ymin: -R, ymax: R });
  map.setMarker({ x, y });
  $("title").textContent = `Start (${x.toFixed(6)}, ${y.toFixed(6)})`;
  $("words").hidden = false;
  const url = new URL(location.href);
  url.searchParams.set("x", String(x));
  url.searchParams.set("y", String(y));
  history.replaceState(null, "", url);
  showWords();
}

/** A start from the URL has no census word until the map's tiles under it have loaded. */
function lookUpCensusWord(): void {
  if (current === null || current.census !== null) return;
  current.census = map.pointAt(current.x, current.y);
}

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
  const p = current.census, L = map.letters;
  if (p === null) { $("censusWord").textContent = "(looking it up…)"; }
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
