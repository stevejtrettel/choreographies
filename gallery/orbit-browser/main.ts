/**
 * orbit-browser — the published periodic orbits of the planar three-body
 * problem, about 1,360 of them, from Simó, Hristov et al., Li & Liao, Šuvakov &
 * Dmitrašinović, Janković et al. and Chenciner–Féjoz–Montgomery.
 *
 * Pick a catalogue, then an orbit from its thumbnails (or search by name). The
 * orbit is integrated in the browser from the paper's own numbers with the
 * repo's DOP853 (regularized at close approaches), over the shortest piece its
 * symmetry allows (orbit.ts); the bodies trace their paths in ink as it runs.
 * The card credits the paper and reports the closure measured live.
 *
 * The thumbnails and symmetries come from build-index.ts, which runs the same
 * code over every orbit. Gallery build; house style from ../_gallery/house.
 *
 * URL: ?set=<id>&k=<index>&view=sphere&look=dark
 */
import type { InitialConditionSet } from "../../src/ics/initial-conditions.ts";
import { addBar, installHouseStyle, lookFromUrl, palette } from "../_gallery/house.ts";
import indexData from "./orbit-index.json";
import thumbsUrl from "./orbit-thumbs.bin?url";
import { Orbit, type Mode, type Perm } from "./orbit.ts";
import { SphereView } from "./sphere.ts";

const LOOK = lookFromUrl();
const P = palette(LOOK);
const params = new URLSearchParams(location.search);

// ── the three inks ─────────────────────────────────────────────────────────────
const INKS = LOOK === "dark"
  ? ["oklch(0.70 0.15 252)", "oklch(0.70 0.17 35)", "oklch(0.80 0.14 88)"]
  : ["oklch(0.50 0.17 254)", "oklch(0.57 0.19 33)", "oklch(0.70 0.155 80)"];

// ── the catalogue ─────────────────────────────────────────────────────────────

interface Entry { s: number; k: number; m: string; p?: number[]; b: number[]; r: number; L: number; c: number | null; t: number }
const INDEX = indexData as unknown as { sets: { id: string; title: string; count: number }[]; orbits: Entry[] };
const MODES: Record<string, Mode> = { c: "choreo", b: "brake", r: "relative", p: "periodic" };

interface Cat { id: string; group: string; label: string; cite: string }
const CATS: Cat[] = [
  { id: "figure-eight", group: "Choreographies", label: "The figure-eight",
    cite: "Found numerically by C. Moore (1993); existence proved by A. Chenciner and R. Montgomery (Annals of Math. 2000). Initial conditions from A. Chenciner, J. Féjoz, R. Montgomery, “Rotating Eights I,” Nonlinearity 18 (2005)." },
  { id: "simo-choreographies", group: "Choreographies", label: "Simó 2001",
    cite: "C. Simó, “New families of solutions in N-body problems,” European Congress of Mathematics, Progr. Math. 201, Birkhäuser (2001). Initial conditions provided by Simó to P. Masson." },
  { id: "hristov-2022-trivial-choreographies", group: "Choreographies", label: "Hristov et al. 2022 · figure-eight satellites",
    cite: "I. Hristov, R. Hristova, V. Dmitrašinović, K. Tanikawa, “A database of high precision trivial choreographies for the planar three-body problem,” arXiv:2210.00594 (2022). 180-digit data." },
  { id: "hristov-2024-nontrivial-choreographies", group: "Choreographies", label: "Hristov et al. 2024 · nontrivial",
    cite: "I. Hristov, R. Hristova, I. Puzynin, T. Puzynina, Z. Sharipov, Z. Tukhliev, “Searching for new nontrivial choreographies for the planar three-body problem,” Phys. Part. Nucl. 55 (2024). 180-digit data." },
  { id: "suvakov-li-liao", group: "Periodic, zero angular momentum", label: "Šuvakov & Dmitrašinović 2013",
    cite: "M. Šuvakov, V. Dmitrašinović, “Three classes of Newtonian three-body planar periodic orbits,” Phys. Rev. Lett. 110 (2013). Values from X. Li, S. Liao, arXiv:1705.00527 (2017)." },
  { id: "li-li-liao-2020-unequal-masses", group: "Periodic, zero angular momentum", label: "Li, Li & Liao 2020 · unequal masses",
    cite: "X. Li, X. Li, S. Liao, “One family of 13315 stable periodic orbits of the non-hierarchical unequal-mass triple system,” arXiv:2007.10184 (2020). A sample of the data." },
  { id: "li-liao-2018-free-fall", group: "Free fall", label: "Li & Liao 2018",
    cite: "X. Li, S. Liao, “Collisionless periodic orbits in the free-fall three-body problem,” arXiv:1805.07980 (2018), Tables A1–A5." },
  { id: "jankovic-2020-bhh-satellites", group: "Relative periodic (BHH satellites)", label: "Janković, Dmitrašinović & Šuvakov 2020",
    cite: "M. R. Janković, V. Dmitrašinović, M. Šuvakov, “A guide to hunting periodic three-body orbits with non-vanishing angular momentum,” Comput. Phys. Commun. 250 (2020), Tables 3–6." },
  { id: "li-liao-2020-bhh-satellites", group: "Relative periodic (BHH satellites)", label: "Li & Liao 2020",
    cite: "X. Li, S. Liao, “Satellites of the Broucke–Hadjidemetriou–Hénon family of periodic unequal-mass three-body orbits,” arXiv:2008.13550 (2020), Table I." },
  { id: "liao-li-yang-2022-bhh-satellites", group: "Relative periodic (BHH satellites)", label: "Liao, Li & Yang 2022",
    cite: "S. Liao, X. Li, Y. Yang, “Three-body problem — from Newton to supercomputer plus machine learning,” arXiv:2106.11010 (2022). A sample of the data." },
];
const setIndex = (id: string) => INDEX.sets.findIndex((s) => s.id === id);

// The published numbers, loaded per paper (alexs-orbit is unpublished and left out).
const loaders = import.meta.glob<InitialConditionSet>(["../../data/ics/*.json", "!../../data/ics/alexs-orbit.json"], { import: "default" });
const loaded = new Map<string, InitialConditionSet>();
async function loadSet(id: string): Promise<InitialConditionSet> {
  const hit = loaded.get(id);
  if (hit) return hit;
  const load = loaders[`../../data/ics/${id}.json`];
  if (!load) throw new Error(`no data for ${id}`);
  const set = await load();
  loaded.set(id, set);
  return set;
}

// ── page ──────────────────────────────────────────────────────────────────────

installHouseStyle(LOOK);
const css = document.createElement("style");
css.textContent = `
  #view { position: fixed; inset: 0; width: 100vw; height: 100vh; display: block; touch-action: none; }
  #stage { position: fixed; left: 340px; right: 330px; top: 24px; bottom: 96px; pointer-events: none; }
  #card { position: fixed; left: 28px; top: 24px; width: 272px; max-height: calc(100vh - 62px); overflow: auto; box-sizing: border-box;
    padding: 14px 16px 12px; border-radius: 14px; color: ${P.ink}; font: 400 12.5px/1.45 'IBM Plex Sans', 'Helvetica Neue', sans-serif; }
  #card .eyebrow { font-size: 10.5px; letter-spacing: 0.08em; text-transform: uppercase; color: ${P.secondary}; }
  #card h2 { margin: 2px 0 6px; font: 500 22px/1.15 'EB Garamond', Georgia, serif; }
  #card .cite { margin: 0 0 8px; font: 400 14.5px/1.35 'EB Garamond', Georgia, serif; color: ${P.ink}; }
  #card .links a { color: ${P.accent}; text-decoration: none; margin-right: 10px; font-size: 12px; }
  #card .links a:hover { text-decoration: underline; }
  #card dl { display: grid; grid-template-columns: auto 1fr; gap: 3px 12px; margin: 10px 0 8px; padding-top: 9px; border-top: 1px solid ${P.border}; }
  #card dt { color: ${P.secondary}; }
  #card dd { margin: 0; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  #card .sym { margin: 6px 0 0; font: italic 14.5px/1.35 'EB Garamond', Georgia, serif; color: ${P.secondary}; }
  #card .word { font: 11px/1.35 ui-monospace, 'SF Mono', Menlo, monospace; color: ${P.secondary}; overflow-wrap: anywhere; }
  #card .flag { color: ${INKS[1]}; }
  #card .foot { margin-top: 10px; padding-top: 8px; border-top: 1px solid ${P.border}; font-size: 11px; color: ${P.secondary}; }
  #card button.inline { border: 0; background: none; padding: 0; font: inherit; color: ${P.accent}; cursor: pointer; }
  #index { position: fixed; right: 20px; top: 20px; bottom: 20px; width: 292px; box-sizing: border-box; border-radius: 14px;
    display: flex; flex-direction: column; padding: 12px 10px 0 12px; font: 400 13px/1.3 'IBM Plex Sans', 'Helvetica Neue', sans-serif; color: ${P.ink}; }
  .ix-head { display: flex; flex-direction: column; gap: 8px; padding-right: 2px; }
  #catalogue { appearance: none; -webkit-appearance: none; width: 100%; border: 0; border-bottom: 1px solid ${P.border}; background: transparent;
    font: italic 17px/1.3 'EB Garamond', Georgia, serif; color: ${P.ink}; padding: 2px 18px 5px 0; cursor: pointer; text-overflow: ellipsis;
    background-image: linear-gradient(45deg, transparent 50%, ${P.secondary} 50%), linear-gradient(135deg, ${P.secondary} 50%, transparent 50%);
    background-position: calc(100% - 9px) 52%, calc(100% - 4px) 52%; background-size: 5px 5px; background-repeat: no-repeat; }
  #catalogue:focus { outline: none; border-bottom-color: ${P.accent}; }
  #catalogue option, #catalogue optgroup { font: 400 14px 'IBM Plex Sans', sans-serif; color: #2c2c2c; background: #fff; }
  #search { border: 1px solid ${P.border}; border-radius: 999px; padding: 5px 12px; background: transparent; color: ${P.ink};
    font: 400 12.5px 'IBM Plex Sans', sans-serif; outline: none; }
  #search:focus { border-color: ${P.accent}; }
  .ix-count { font-size: 11px; color: ${P.secondary}; padding: 8px 0 6px; }
  #grid { flex: 1; overflow-y: auto; display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; align-content: start; padding: 0 4px 12px 0;
    scrollbar-width: thin; scrollbar-color: ${P.border} transparent; }
  .cell { border: 0; background: none; padding: 4px 2px 3px; border-radius: 10px; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 2px; color: ${P.secondary}; min-width: 0; }
  .cell:hover { background: ${LOOK === "dark" ? "rgba(255,255,255,0.05)" : "rgba(44,44,44,0.045)"}; }
  .cell.on { background: ${LOOK === "dark" ? "rgba(122,154,187,0.16)" : "rgba(61,90,128,0.10)"}; color: ${P.ink}; }
  .cell canvas { width: 72px; height: 72px; display: block; }
  .cell span { font-size: 10.5px; max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .g-bar { left: calc(50% + 5px); }
  .g-bar button.g-chip:disabled { opacity: 0.35; cursor: default; }
  .g-icon { border: 0; background: none; color: ${P.ink}; cursor: pointer; font: 400 16px/1 'IBM Plex Sans', sans-serif; padding: 4px 6px; }
  .speed { display: flex; align-items: center; gap: 8px; }
  .speed .g-range { width: 96px; }
  .speed output { width: 30px; color: ${P.secondary}; font-size: 12px; font-variant-numeric: tabular-nums; }
  #fail { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); font: italic 16px 'EB Garamond', serif; color: ${P.secondary}; pointer-events: none; }
  @media (max-width: 1100px) and (min-width: 641px) {
    #card { width: 236px; } #stage { left: 290px; right: 300px; } #index { width: 268px; }
  }
  @media (max-width: 640px) {
    #stage { left: 8px; right: 8px; top: 92px; bottom: 226px; }
    #card { left: 16px; right: 16px; top: 16px; width: auto; max-height: 72px; padding: 8px 12px; overflow: hidden; border-radius: 12px; }
    #card h2 { font-size: 18px; margin: 0 0 2px; }
    #card .cite { font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin: 0; }
    #card .eyebrow, #card .links, #card dl, #card .sym, #card .foot, #card .word { display: none; }
    #index { left: 0; right: 0; top: auto; bottom: 76px; width: auto; height: 140px; border-radius: 0; border-left: 0; border-right: 0; padding: 8px 0 0 12px; }
    .ix-head { flex-direction: row; align-items: center; padding-right: 12px; }
    #catalogue { flex: 1; min-width: 0; font-size: 15px; }
    #search { width: 92px; }
    .ix-count { display: none; }
    #grid { grid-template-columns: none; grid-auto-flow: column; grid-auto-columns: 76px; grid-template-rows: 1fr; overflow-x: auto; overflow-y: hidden; padding: 6px 12px 8px 0; }
    .cell canvas { width: 62px; height: 62px; }
    .g-bar { left: 50%; gap: 8px; padding: 6px 10px; }
    .speed .g-range { width: 64px; }
    .speed .g-label, .speed output, .g-bar .g-sep, .g-chip .long { display: none; }
  }
`;
document.head.appendChild(css);

const canvas = document.getElementById("view") as HTMLCanvasElement;
const ctx = canvas.getContext("2d")!;
const stageEl = document.getElementById("stage")!;
const card = document.getElementById("card")!;
const catSelect = document.getElementById("catalogue") as HTMLSelectElement;
const search = document.getElementById("search") as HTMLInputElement;
const countEl = document.getElementById("count")!;
const grid = document.getElementById("grid")!;

// ── thumbnails ────────────────────────────────────────────────────────────────

let thumbBytes: Uint8Array | null = null;
const thumbsReady = fetch(thumbsUrl).then((r) => r.arrayBuffer()).then((b) => { thumbBytes = new Uint8Array(b); });

function drawThumb(c: HTMLCanvasElement, e: Entry): void {
  if (thumbBytes === null) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1), css = c.clientWidth || 72;
  c.width = c.height = Math.round(css * dpr);
  const g = c.getContext("2d")!, s = (css * dpr) / 256;
  g.clearRect(0, 0, c.width, c.height);
  g.lineJoin = "round"; g.lineCap = "round";
  const bytes = thumbBytes;
  let o = e.t;
  const curves = bytes[o++]!;
  if (curves === 0) {
    // A dense orbit: an N × N map of path density, 4 bits per cell, drawn in ink.
    const N = bytes[o++]!, img = new ImageData(N, N), hex = P.ink.slice(1);
    const r = parseInt(hex.slice(0, 2), 16), gr = parseInt(hex.slice(2, 4), 16), b = parseInt(hex.slice(4, 6), 16);
    for (let i = 0; i < N * N; i++) {
      const byte = bytes[o + (i >> 1)]!, v = i % 2 === 0 ? byte >> 4 : byte & 15;
      img.data.set([r, gr, b, Math.round(v * 12)], 4 * i);
    }
    const tmp = document.createElement("canvas");
    tmp.width = tmp.height = N;
    tmp.getContext("2d")!.putImageData(img, 0, 0);
    g.imageSmoothingQuality = "high";
    g.drawImage(tmp, 0, 0, c.width, c.height);
    return;
  }
  for (let ci = 0; ci < curves; ci++) {
    const n = (bytes[o]! << 8) | bytes[o + 1]!;
    o += 2;
    g.beginPath();
    for (let j = 0; j < n; j++) {
      const x = bytes[o + 2 * j]! * s, y = bytes[o + 2 * j + 1]! * s;
      if (j === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    o += 2 * n;
    g.strokeStyle = curves === 1 ? P.ink : INKS[ci]!;
    g.globalAlpha = curves === 1 ? 0.78 : 0.85;
    g.lineWidth = 0.8 * dpr;
    g.stroke();
  }
}

const shortName = (name: string) => name.replace(/^Table 1: /, "").replace(/, stable$/, "").replace(/^case (\d): m = /, "$1 · ");

let visible: Entry[] = [];
let currentEntry: Entry | null = null;
const cells = new Map<Entry, HTMLButtonElement>();
const observer = new IntersectionObserver((items) => {
  for (const it of items) {
    if (!it.isIntersecting) continue;
    const el = it.target as HTMLButtonElement, e = (el as unknown as { entry: Entry }).entry;
    void thumbsReady.then(() => drawThumb(el.querySelector("canvas")!, e));
    observer.unobserve(el);
  }
}, { root: grid, rootMargin: "200px" });

async function fillGrid(): Promise<void> {
  const cat = catSelect.value, si = setIndex(cat);
  const set = await loadSet(cat);
  const q = search.value.trim().toLowerCase().replace(/\s+/g, "");
  visible = INDEX.orbits.filter((e) => e.s === si && (q === "" || set.orbits[e.k]!.name.toLowerCase().replace(/\s+/g, "").includes(q)));
  countEl.textContent = `${visible.length} of ${set.orbits.length} orbit${set.orbits.length === 1 ? "" : "s"}`;
  grid.replaceChildren();
  cells.clear();
  for (const e of visible) {
    const b = document.createElement("button");
    b.className = "cell" + (e === currentEntry ? " on" : "");
    b.setAttribute("role", "option");
    const name = set.orbits[e.k]!.name;
    b.title = name;
    const c = document.createElement("canvas");
    const label = document.createElement("span");
    label.textContent = shortName(name);
    b.append(c, label);
    (b as unknown as { entry: Entry }).entry = e;
    b.addEventListener("click", () => void choose(e));
    grid.append(b);
    cells.set(e, b);
    observer.observe(b);
  }
}

// Catalogue select, grouped.
{
  let group: HTMLOptGroupElement | null = null;
  for (const c of CATS) {
    if (group === null || group.label !== c.group) { group = document.createElement("optgroup"); group.label = c.group; catSelect.append(group); }
    const n = INDEX.sets[setIndex(c.id)]!.count;
    group.append(new Option(`${c.label} (${n})`, c.id));
  }
}
catSelect.addEventListener("change", () => { search.value = ""; void fillGrid().then(() => { if (visible[0]) void choose(visible[0]); }); });
search.addEventListener("input", () => void fillGrid());

// ── the running orbit ─────────────────────────────────────────────────────────

let orbit: Orbit | null = null;
let entry: Entry | null = null;
let playT = 0;          // global (physical) time
let playing = true;
let preroll = true;  // the opening orbit starts fully traced
let speedMul = 1;
let baseRate = 1;       // time units per second at 1×
let trailTime = 1;      // time units of trail behind each body
let view: "plane" | "sphere" = params.get("view") === "sphere" ? "sphere" : "plane";
const sphere = new SphereView();
let shapes: number[] = []; // traced shape curve, 3 per point
let shapeT = 0;

// The traced ink: an offscreen layer, added to as time advances.
const ink = document.createElement("canvas");
const inkCtx = ink.getContext("2d")!;
let inkT = 0;
let dpr = 1;
let W = 0, H = 0;
let frame = { cx: 0, cy: 0, scale: 1, bx: 0, by: 0 };
let flash: { x0: number; y0: number; x1: number; y1: number; born: number } | null = null;
let lastArea = 0;

function resize(): void {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  W = Math.round(window.innerWidth * dpr); H = Math.round(window.innerHeight * dpr);
  canvas.width = W; canvas.height = H;
  ink.width = W; ink.height = H;
  reframe();
}

function reframe(): void {
  if (entry === null || orbit === null) return;
  const r = stageEl.getBoundingClientRect();
  let [xmin, ymin, xmax, ymax] = entry.b as [number, number, number, number];
  if (orbit.mode === "relative" && !orbit.rotating) { xmin = ymin = -entry.r; xmax = ymax = entry.r; }
  const m = 1.1;
  const scale = Math.min(r.width / ((xmax - xmin) * m), r.height / ((ymax - ymin) * m)) * dpr;
  frame = { cx: (r.left + r.width / 2) * dpr, cy: (r.top + r.height / 2) * dpr, scale, bx: (xmin + xmax) / 2, by: (ymin + ymax) / 2 };
  redrawInk();
}

const sx = (x: number) => frame.cx + (x - frame.bx) * frame.scale;
const sy = (y: number) => frame.cy - (y - frame.by) * frame.scale;

/** Stroke one body's path from a flat 6-tuple list onto ctx. */
function strokeBody(g: CanvasRenderingContext2D, pts: readonly number[], i: number, from = 0, to = pts.length / 6): void {
  g.beginPath();
  for (let j = from; j < to; j++) {
    const x = sx(pts[6 * j + 2 * i]!), y = sy(pts[6 * j + 2 * i + 1]!);
    if (j === from) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.stroke();
}

function inkLimit(): number { return orbit === null ? 0 : Math.min(playT, orbit.repeat); }

function addInk(a: number, b: number): void {
  if (orbit === null || !(b > a)) return;
  const pts = orbit.path(a, b);
  inkCtx.lineWidth = 1.3 * dpr; inkCtx.lineJoin = "round"; inkCtx.lineCap = "round";
  for (let i = 0; i < 3; i++) {
    inkCtx.strokeStyle = orbit.mode === "choreo" ? P.ink : INKS[i]!;
    strokeBody(inkCtx, pts, i);
  }
}

function redrawInk(): void {
  inkCtx.clearRect(0, 0, ink.width, ink.height);
  if (orbit === null) return;
  const end = inkLimit();
  const start = orbit.repeat === Infinity ? Math.max(0, end - 40 * orbit.T) : 0;
  addInk(start, end);
  inkT = end;
}

function resetShapes(): void { shapes = []; shapeT = 0; }

async function choose(e: Entry): Promise<void> {
  const setId = INDEX.sets[e.s]!.id;
  const set = await loadSet(setId);
  const ic = set.orbits[e.k]!;
  const span = Math.max(e.b[2]! - e.b[0]!, e.b[3]! - e.b[1]!);
  const keepRotating = orbit?.rotating ?? true;
  orbit = new Orbit(set, ic, { mode: MODES[e.m]!, ...(e.p ? { perm: e.p as unknown as Perm } : {}) }, span);
  orbit.rotating = keepRotating;
  entry = e;
  currentEntry = e;
  for (const [x, el] of cells) el.classList.toggle("on", x === e);
  cells.get(e)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  sphere.setMasses(orbit.masses);
  // About 0.3 view-widths of travel per second, a period lasting between 8 s and 10 min.
  const repeatTime = orbit.mode === "relative" ? orbit.T : orbit.repeat;
  baseRate = repeatTime / Math.min(600, Math.max(8, e.L / 0.3));
  // Trails: what the bodies covered in the last 2.4 s, but never more than 0.8 view-widths of path.
  trailTime = Math.min(2.4 * baseRate, (0.8 * repeatTime) / e.L);
  restart();
  if (preroll) {
    // The first orbit opens already traced once (integrated now, synchronously).
    preroll = false;
    orbit.advance(orbit.tau);
    playT = orbit.mode === "relative" ? orbit.T : orbit.repeat;
    redrawInk();
  }
  renderCard(set);
  const url = new URL(location.href);
  url.searchParams.set("set", setId); url.searchParams.set("k", String(e.k));
  history.replaceState(null, "", url);
}

function restart(): void {
  playT = 0; inkT = 0; flash = null; lastArea = 0;
  resetShapes();
  reframe();
}

// ── the card ──────────────────────────────────────────────────────────────────

const fmt = (x: number, d = 6) => (Math.abs(x) < 1e-12 ? "0" : Number(x.toPrecision(d)).toString());
const sci = (x: number) => {
  if (!Number.isFinite(x)) return "—";
  const [m, ex] = x.toExponential(1).split("e");
  return `${m} × 10${String(Number(ex)).replace("-", "⁻").replace(/\d/g, (d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(d)]!)}`;
};
let closureEl: HTMLElement | null = null;

function renderCard(set: InitialConditionSet): void {
  if (orbit === null || entry === null) return;
  const o = orbit, ic = set.orbits[entry.k]!, cat = CATS.find((c) => c.id === set.id)!;
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = "") => {
    const x = document.createElement(tag); if (cls) x.className = cls; if (text) x.textContent = text; return x;
  };
  const eyebrow = el("div", "eyebrow", { choreo: "Choreography", brake: "Free fall", relative: "Relative periodic", periodic: "Periodic" }[o.mode]);
  const h = el("h2", "", ic.name);
  const cite = el("p", "cite", cat.cite);
  const links = el("div", "links");
  for (const l of set.links ?? []) { const a = el("a", "", l.label); a.href = l.url; a.target = "_blank"; a.rel = "noopener"; links.append(a); }

  const q = o.y0.subarray(0, 6), v = o.y0.subarray(6);
  const J = o.system.angularMomentum(q, v), E = o.system.energy(q, v);
  const dl = el("dl");
  const row = (k: string, val: string | HTMLElement) => { const dd = el("dd"); dd.append(val); dl.append(el("dt", "", k), dd); return dd; };
  row("period", `T = ${fmt(o.T, 8)}`);
  if (!o.masses.every((m) => m === o.masses[0])) row("masses", o.masses.map((m) => fmt(m)).join(", "));
  row("energy", fmt(E));
  row("ang. mom.", Math.abs(J) < 1e-6 ? "0" : fmt(J));
  if (o.mode === "relative") {
    const deg = (o.theta * 180) / Math.PI;
    row("rotation", `θ = ${fmt(deg, 5)}° per period${(ic.computed ?? []).includes("rotation") ? " (θ computed by us)" : ""}`);
  }
  const piece = { choreo: "T/3", brake: "T/2", relative: "T", periodic: "T" }[o.mode];
  closureEl = row("closure", "integrating…");
  closureEl.title = `max |y(${piece}) − g·y(0)| / max |y(0)|, measured as the orbit runs`;

  const sym = el("p", "sym");
  const thetaDeg = fmt((o.theta * 180) / Math.PI, 4);
  sym.textContent = {
    choreo: "All three bodies run around one curve, a third of a period apart. Integrated over T/3; the rest of the period is the same piece with the bodies relabelled.",
    brake: "The bodies start at rest, stop again at T/2, and retrace their paths. Integrated over T/2.",
    relative: `After each period the whole configuration has turned by ${thetaDeg}°.`,
    periodic: "Integrated over one full period.",
  }[o.mode];
  if (o.mode === "relative") {
    const b = el("button", "inline", o.rotating ? "Show the inertial frame." : "Show the rotating frame.");
    sym.append(" ", o.rotating ? "Drawn in the frame that turns with it, where it closes. " : "Drawn in the inertial frame. ", b);
    b.addEventListener("click", () => { o.rotating = !o.rotating; restart(); renderCard(set); });
  }
  const parts: HTMLElement[] = [eyebrow, h, cite];
  if (links.childElementCount) parts.push(links);
  parts.push(dl, sym);
  if (ic.notes?.startsWith("free-group word")) parts.push(el("p", "word", ic.notes.replace("free-group word ", "word ")));
  const foot = el("div", "foot", "Integrated live in your browser from the published initial conditions: DOP853, tolerance 10⁻¹⁴, regularized at close approaches. Code: S. Trettel and R. Montgomery.");
  parts.push(foot);
  card.replaceChildren(...parts);
  updateClosure();
}

function updateClosure(): void {
  if (closureEl === null || orbit === null) return;
  if (orbit.failure !== null) { closureEl.textContent = `integration stopped (${orbit.failure})`; closureEl.className = "flag"; return; }
  if (!orbit.done) return;
  const c = orbit.closure;
  closureEl.textContent = sci(c);
  if (c > 1e-4) {
    closureEl.className = "flag";
    const simo = entry !== null && INDEX.sets[entry.s]!.id === "simo-choreographies";
    closureEl.title = simo
      ? "Simó’s values are accurate to about 10⁻⁶ and most of these orbits are unstable, so this one does not close cleanly in double precision."
      : "The published digits do not close this orbit cleanly in double precision.";
  }
}

// ── the bar ───────────────────────────────────────────────────────────────────

const bar = addBar();
const playBtn = document.createElement("button");
playBtn.className = "g-play";
const showPlay = () => { playBtn.textContent = playing ? "❚❚" : "▶"; playBtn.setAttribute("aria-label", playing ? "Pause" : "Play"); };
showPlay();
playBtn.addEventListener("click", () => { playing = !playing; showPlay(); });
const resetBtn = document.createElement("button");
resetBtn.className = "g-icon"; resetBtn.textContent = "↺"; resetBtn.setAttribute("aria-label", "Start over"); resetBtn.title = "Start over";
resetBtn.addEventListener("click", () => restart());

const speed = document.createElement("label");
speed.className = "speed";
const speedLabel = document.createElement("span"); speedLabel.className = "g-label"; speedLabel.textContent = "speed";
const range = document.createElement("input");
range.type = "range"; range.className = "g-range"; range.min = "-2"; range.max = "2"; range.step = "0.01"; range.value = "0";
range.setAttribute("aria-label", "Speed");
const out = document.createElement("output");
const showSpeed = () => { speedMul = 2 ** Number(range.value); out.textContent = `${speedMul < 1 ? speedMul.toFixed(2).replace(/^0/, "") : speedMul.toFixed(speedMul < 10 ? 1 : 0)}×`; };
range.addEventListener("input", showSpeed);
showSpeed();
speed.append(speedLabel, range, out);

const step = (d: number) => {
  const i = visible.findIndex((e) => e === entry);
  const next = visible[i + d];
  if (next) void choose(next);
};
const prev = document.createElement("button"); prev.className = "g-icon"; prev.textContent = "‹"; prev.setAttribute("aria-label", "Previous orbit"); prev.title = "Previous orbit";
const next = document.createElement("button"); next.className = "g-icon"; next.textContent = "›"; next.setAttribute("aria-label", "Next orbit"); next.title = "Next orbit";
prev.addEventListener("click", () => step(-1)); next.addEventListener("click", () => step(1));

const planeChip = document.createElement("button"); planeChip.className = "g-chip"; planeChip.textContent = "plane";
const sphereChip = document.createElement("button"); sphereChip.className = "g-chip"; sphereChip.innerHTML = '<span class="long">shape </span>sphere';
const showView = () => { planeChip.classList.toggle("on", view === "plane"); sphereChip.classList.toggle("on", view === "sphere"); };
planeChip.addEventListener("click", () => { view = "plane"; showView(); });
sphereChip.addEventListener("click", () => { view = "sphere"; showView(); });
showView();

const sep = () => { const s = document.createElement("span"); s.className = "g-sep"; return s; };
bar.append(playBtn, resetBtn, speed, sep(), prev, next, sep(), planeChip, sphereChip);

// Dragging the shape sphere turns it; the slow drift stops once it is grabbed.
let drift = true, drag: { x: number; y: number; yaw: number; pitch: number } | null = null;
canvas.addEventListener("pointerdown", (ev) => {
  if (view !== "sphere") return;
  drift = false; drag = { x: ev.clientX, y: ev.clientY, yaw: sphere.yaw, pitch: sphere.pitch };
  canvas.setPointerCapture(ev.pointerId);
});
canvas.addEventListener("pointermove", (ev) => {
  if (drag === null) return;
  sphere.yaw = drag.yaw + (ev.clientX - drag.x) * 0.008;
  sphere.pitch = Math.max(-1.4, Math.min(1.4, drag.pitch + (ev.clientY - drag.y) * 0.008));
});
canvas.addEventListener("pointerup", () => { drag = null; });

// ── drawing ───────────────────────────────────────────────────────────────────

const pos = new Float64Array(6);

function drawTrail(pts: readonly number[], i: number, color: string, width: number): void {
  const n = pts.length / 6;
  if (n < 2) return;
  const chunks = 22;
  ctx.strokeStyle = color; ctx.lineJoin = "round"; ctx.lineCap = "round";
  for (let c = 0; c < chunks; c++) {
    const a = Math.floor((c * (n - 1)) / chunks), b = Math.floor(((c + 1) * (n - 1)) / chunks) + 1;
    if (b - a < 2) continue;
    const f = (c + 1) / chunks;
    ctx.globalAlpha = f * f;
    ctx.lineWidth = (0.5 + width * f) * dpr;
    strokeBody(ctx, pts, i, a, b);
  }
  ctx.globalAlpha = 1;
}

function drawPlane(trailPts: number[]): void {
  if (orbit === null) return;
  ctx.globalAlpha = orbit.mode === "choreo" ? 0.34 : 0.36;
  ctx.drawImage(ink, 0, 0);
  ctx.globalAlpha = 1;
  // Syzygy: the line through the three bodies, fading.
  if (flash !== null) {
    const age = (performance.now() - flash.born) / 900;
    if (age >= 1) flash = null;
    else {
      ctx.strokeStyle = P.secondary; ctx.globalAlpha = 0.38 * (1 - age); ctx.lineWidth = 1 * dpr;
      ctx.beginPath(); ctx.moveTo(sx(flash.x0), sy(flash.y0)); ctx.lineTo(sx(flash.x1), sy(flash.y1)); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  for (let i = 0; i < 3; i++) drawTrail(trailPts, i, INKS[i]!, 1.9);
  const mMax = Math.max(...orbit.masses);
  for (let i = 0; i < 3; i++) {
    const r = (2.6 + 3.2 * Math.sqrt(orbit.masses[i]! / mMax)) * dpr, x = sx(pos[2 * i]!), y = sy(pos[2 * i + 1]!);
    ctx.fillStyle = P.bg; ctx.beginPath(); ctx.arc(x, y, r + 1.8 * dpr, 0, 2 * Math.PI); ctx.fill();
    ctx.fillStyle = INKS[i]!; ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fill();
  }
}

function drawSphere(trailPts: number[]): void {
  if (orbit === null) return;
  const r = stageEl.getBoundingClientRect();
  const R = Math.min(r.width, r.height) * 0.37 * dpr;
  const trail: number[] = [];
  sphere.shapesOf(trailPts, trail);
  sphere.draw(ctx, (r.left + r.width / 2) * dpr, (r.top + r.height / 2) * dpr, R, dpr,
    { ink: P.ink, secondary: P.secondary, border: P.border, bg: P.bg, trail: P.accent }, shapes, trail, sphere.shapeOf(pos));
}

let last: number | null = null;
function tick(now: number): void {
  const dt = last === null ? 0 : Math.min(0.1, (now - last) / 1000);
  last = now;
  ctx.fillStyle = P.bg;
  ctx.fillRect(0, 0, W, H);
  if (orbit !== null) {
    const o = orbit;
    if (playing) playT += dt * baseRate * speedMul;
    if (!o.done) {
      o.advance(Math.min(playT, o.tau));
      if (o.done || o.failure !== null) updateClosure();
      if (playT > o.reached) playT = o.reached; // integration stopped short
    }
    // Ink up to now (or to one full repeat).
    const lim = inkLimit();
    if (lim > inkT) { addInk(inkT, lim); inkT = lim; }
    // Shapes traced so far, up to one period (the shape curve does not see the frame).
    const shapeLimit = Math.min(playT, o.mode === "relative" ? o.T : o.repeat);
    if (shapeLimit > shapeT) { sphere.shapesOf(o.path(shapeT, shapeLimit), shapes, 0.012); shapeT = shapeLimit; }
    o.positionsAt(playT, pos);
    // Syzygies: the signed area changes sign.
    const area = (pos[2]! - pos[0]!) * (pos[5]! - pos[1]!) - (pos[3]! - pos[1]!) * (pos[4]! - pos[0]!);
    if (lastArea !== 0 && Math.sign(area) !== Math.sign(lastArea) && area !== 0) {
      const d = (i: number, j: number) => Math.hypot(pos[2 * i]! - pos[2 * j]!, pos[2 * i + 1]! - pos[2 * j + 1]!);
      const pairs: [number, number][] = [[0, 1], [0, 2], [1, 2]];
      const [i, j] = pairs.reduce((a, b) => (d(b[0], b[1]) > d(a[0], a[1]) ? b : a));
      const dx = pos[2 * j]! - pos[2 * i]!, dy = pos[2 * j + 1]! - pos[2 * i + 1]!;
      flash = { x0: pos[2 * i]! - 0.25 * dx, y0: pos[2 * i + 1]! - 0.25 * dy, x1: pos[2 * j]! + 0.25 * dx, y1: pos[2 * j + 1]! + 0.25 * dy, born: performance.now() };
    }
    lastArea = area;
    const trailPts = o.path(Math.max(0, playT - (view === "plane" ? 1 : 0.5) * trailTime), playT);
    if (view === "plane") drawPlane(trailPts);
    else {
      if (drift) sphere.yaw += dt * 0.12;
      drawSphere(trailPts);
    }
  }
  requestAnimationFrame(tick);
}

// ── go ────────────────────────────────────────────────────────────────────────

window.addEventListener("resize", resize);
resize();
const DEFAULT = { set: "simo-choreographies", k: 21 };
const wantSet = params.get("set") ?? DEFAULT.set, wantK = Number(params.get("k") ?? DEFAULT.k);
const first = INDEX.orbits.find((e) => INDEX.sets[e.s]!.id === wantSet && e.k === wantK) ?? INDEX.orbits[0]!;
catSelect.value = INDEX.sets[first.s]!.id;
currentEntry = first;
void fillGrid().then(() => choose(first));
requestAnimationFrame(tick);
