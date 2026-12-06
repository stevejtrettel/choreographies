// Periodic orbits from papers: every initial condition in data/ics/*.json,
// sorted by type (computed from the numbers, see orbitType) and then by paper.
// Integrated live; each period starts over, so orbits loop without drifting.
// Behind a button in the corner, the shape sphere with the orbit's shape curve.
// At each syzygy a line flashes through the bodies, and the syzygy word (middle
// bodies, 1-based; "|" between periods) builds up at the bottom.
// With "color syzygies" (?coded=1), each letter of the word takes the color of the middle
// body and the word is drawn big; the syzygy lines are white and fade slowly, so a few
// are on screen together.
// ?syzygies=0 leaves them out: no lines, no word, no color checkbox.
// Optional URL parameters: ?set=<id>&k=<index>&rotating=1&info=1&sphere=1&speed=<time units per second>&tol=<tolerance>&steps=1&coded=1&syzygies=0

import "../../viz/viz.css";
import "../../viz/page.css";
import {
  Dop853, initialState, NBodySystem, ORBIT_TYPES, orbitType, runLength, sampleAt, ThreeBodyShape,
  type InitialCondition, type InitialConditionSet, type OrbitType,
} from "../../src/index.ts";
import type { Bounds } from "../../viz/orbit-view.ts";
import { LiveOrbit } from "../../viz/live-orbit.ts";
import { ShapeSphereView, shapeMarkers, type Vec3 } from "../../viz/shape-sphere-view.ts";
import { currentTheme, onThemeChange } from "../../viz/theme.ts";

const params = new URLSearchParams(location.search);

// --- the shape sphere (three bodies): s(t) for every drawn state ----------------------------

// Closed by default: a small "shape sphere" button opens it ("−" closes it). Also ?sphere=1.
const spherePanel = document.getElementById("sphere-panel")!, sphereToggle = document.getElementById("sphere-toggle")!;
let sphereOpen = params.get("sphere") === "1";
const showSphere = () => {
  spherePanel.classList.toggle("open", sphereOpen);
  sphereToggle.textContent = sphereOpen ? "−" : "shape sphere";
  sphereToggle.setAttribute("aria-label", sphereOpen ? "Hide the shape sphere" : "Show the shape sphere");
  sphereToggle.setAttribute("aria-expanded", String(sphereOpen));
};
showSphere();
const sphere = new ShapeSphereView(document.getElementById("sphere")!, currentTheme(), { markers: [] });
onThemeChange((t) => sphere.applyTheme(t));
let shape: ThreeBodyShape | null = null;
const s: Vec3 = [0, 0, 0];
// The curve keeps growing while closed (cheap), so it is there when the sphere opens.
const renderSphere = () => { if (sphereOpen) sphere.render(); requestAnimationFrame(renderSphere); };
requestAnimationFrame(renderSphere);

// --- the syzygy word: middle bodies (1-based) as the animation reaches each syzygy -------------

// Periods are separated by "|"; only the most recent part is shown.
const wordEl = document.getElementById("word")!;
let word = "";
const showWord = () => {
  const MAX = codedBox.checked ? 40 : 90; // letters shown (fewer when big)
  const shown = word.length > MAX ? "…" + word.slice(word.length - MAX) : word;
  const { bodies } = currentTheme();
  // Coded: each letter 1, 2, 3 in its body's color.
  wordEl.replaceChildren(...[...shown].map((c) => {
    if (!codedBox.checked || !"123".includes(c)) return c;
    const b = document.createElement("b");
    b.textContent = c;
    b.style.color = bodies[Number(c) - 1]!;
    return b;
  }));
  wordEl.classList.toggle("big", codedBox.checked);
  wordEl.hidden = word.length === 0;
};

const showSyzygies = params.get("syzygies") !== "0";
const live = new LiveOrbit(document.getElementById("orbit")!, document.getElementById("overlay")!, {
  onSample: (y) => { if (shape !== null) { shape.shape(y, s); sphere.push(s); } },
  ...(showSyzygies ? { onSyzygy: (z: { middle: number }) => { word += String(z.middle + 1); showWord(); } } : {}),
  speed: 1,
  // Long periods (up to T ≈ 200) need a tight tolerance to close: see test/initial-conditions.test.ts.
  tolerance: Number(params.get("tol") ?? 1e-14),
  trailLength: 2000,
  showSteps: params.get("steps") === "1",
});

// "color syzygies": the letters of the word in the middle body's color, big, and the lines white and slow to fade. Also ?coded=1.
const codedBox = document.getElementById("coded") as HTMLInputElement;
codedBox.checked = params.get("coded") === "1";
codedBox.parentElement!.hidden = !showSyzygies;
live.setCodedSyzygies(codedBox.checked);
codedBox.addEventListener("change", () => { live.setCodedSyzygies(codedBox.checked); showWord(); });

// "steps": draw the trails as dots at the integrator's accepted steps instead of
// curves (which are drawn from dense output between steps). Also ?steps=1.
const stepsBox = document.getElementById("steps") as HTMLInputElement;
stepsBox.checked = params.get("steps") === "1";
stepsBox.addEventListener("change", () => live.setShowSteps(stepsBox.checked));

// --- the catalog: type → paper → orbit ------------------------------------------------------

const files = import.meta.glob<InitialConditionSet>("../../data/ics/*.json", { eager: true, import: "default" });
interface Entry { readonly set: InitialConditionSet; readonly ic: InitialCondition; readonly k: number; readonly type: OrbitType }
const sets = Object.values(files).sort((a, b) => a.title.localeCompare(b.title));
const entries: Entry[] = sets.flatMap((set) => set.orbits.map((ic, k) => ({ set, ic, k, type: orbitType(set, ic) })));

const typeSelect = document.getElementById("type") as HTMLSelectElement;
const paperSelect = document.getElementById("paper") as HTMLSelectElement;
const orbitSelect = document.getElementById("orbit-select") as HTMLSelectElement;
const rotatingBox = document.getElementById("rotating") as HTMLInputElement;
const frameLabel = document.getElementById("frame-label")!;
rotatingBox.checked = params.get("rotating") === "1";

for (const type of ORBIT_TYPES) {
  const n = entries.filter((e) => e.type === type).length;
  const papers = new Set(entries.filter((e) => e.type === type).map((e) => e.set.id)).size;
  typeSelect.append(new Option(`${type} (${n} orbits, ${papers} papers)`, type));
}
const inType = () => entries.filter((e) => e.type === typeSelect.value);
const inPaper = () => inType().filter((e) => e.set.id === paperSelect.value);

function fillPapers(): void {
  paperSelect.replaceChildren();
  for (const set of sets) {
    const n = inType().filter((e) => e.set === set).length;
    if (n > 0) paperSelect.append(new Option(`${set.title} (${n})`, set.id));
  }
}
function fillOrbits(): void {
  orbitSelect.replaceChildren(...inPaper().map((e) => new Option(e.ic.name, String(e.k))));
}

// --- running one orbit --------------------------------------------------------------------

/** How much room to leave around the orbit (1 = just fits, with a 6% margin). */
const ZOOM_OUT = 1.25;

/**
 * Integrate one period ahead (without drawing) to choose a view box, in the
 * frame the orbit will be drawn in. Inertial relative periodic orbits turn, so
 * they get a box around the whole disc they sweep out.
 */
function framing(sys: NBodySystem, y0: Float64Array, T: number, rotation: number, frame: "inertial" | "rotating" | "none"): Bounds {
  const st = new Dop853(sys, { rtol: 1e-10, atol: 1e-10 }), s = new Float64Array(y0.length), r = new Float64Array(y0.length);
  st.reset(0, y0);
  let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity, radius = 0;
  for (let f = 0; f <= 800; f++) {
    const t = (f / 800) * T;
    if (sampleAt(st, t, s) !== "ok") break;
    if (frame === "rotating") sys.rotateAboutCenterOfMass(s, (-rotation * t) / T, r); else r.set(s);
    for (let i = 0; i < sys.bodies; i++) {
      const x = r[2 * i]!, y = r[2 * i + 1]!;
      xmin = Math.min(xmin, x); xmax = Math.max(xmax, x); ymin = Math.min(ymin, y); ymax = Math.max(ymax, y);
      radius = Math.max(radius, Math.hypot(x, y));
    }
  }
  if (frame === "inertial") ({ xmin, xmax, ymin, ymax } = { xmin: -radius, xmax: radius, ymin: -radius, ymax: radius });
  // Pad by 6% of the larger span, then zoom out by ZOOM_OUT about the center.
  const pad = 0.06 * Math.max(xmax - xmin, ymax - ymin), cx = (xmin + xmax) / 2, cy = (ymin + ymax) / 2;
  const hx = ZOOM_OUT * ((xmax - xmin) / 2 + pad), hy = ZOOM_OUT * ((ymax - ymin) / 2 + pad);
  return { xmin: cx - hx, xmax: cx + hx, ymin: cy - hy, ymax: cy + hy };
}

// The info panel starts collapsed to a small "info" button (the dropdowns
// already say which paper and orbit); the button opens it.
// Its state carries over from orbit to orbit. Also ?info=1.
const info = document.getElementById("info")!;
let infoOpen = params.get("info") === "1";
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = "", cls = ""): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.textContent = text;
  if (cls !== "") e.className = cls;
  return e;
};
const fmt = (x: number) => (Math.abs(x) < 1e-12 ? "0" : Math.abs(x) >= 1e-3 && Math.abs(x) < 1e4 ? x.toPrecision(10).replace(/\.?0+$/, "") : x.toExponential(3));

function start(e: Entry): void {
  const { set, ic } = e, { masses, y0 } = initialState(set, ic), sys = new NBodySystem({ masses });
  shape = masses.length === 3 ? new ThreeBodyShape(masses) : null;
  sphere.clear();
  sphere.setMarkers(shape !== null ? shapeMarkers(shape) : []);
  sys.toCenterOfMassFrame(y0, y0);
  const { period, rotation, duration } = runLength(ic), theta = rotation ?? 0;
  const frame = rotation === undefined ? "none" : rotatingBox.checked ? "rotating" : "inertial";
  const T = period ?? duration ?? 20;
  frameLabel.hidden = rotation === undefined;
  // About 12 seconds per period, at least one time unit per second.
  live.setSpeed(Number(params.get("speed") ?? Math.max(1, T / 12)));

  // Info panel: the paper, the numbers, and the closure measured live.
  const closure = el("dd", "after the first period");
  const ours = (field: string) => ((ic.computed ?? []).includes(field) ? el("span", " (computed by us)", "ours") : "");
  const q = y0.subarray(0, 6), v = y0.subarray(6);
  const rows: [string, (string | HTMLElement)[]][] = [
    ["orbit", [ic.name]],
    ["masses", [masses.map(fmt).join(", ")]],
    ...(period !== undefined ? [["period T", [fmt(period), ours("period")]] as [string, (string | HTMLElement)[]]] : []),
    ...(rotation !== undefined ? [["rotation θ", [`${fmt(rotation)} rad = ${fmt((rotation * 180) / Math.PI)}°`, ours("rotation")]] as [string, (string | HTMLElement)[]]] : []),
    ["energy E", [fmt(sys.energy(q, v))]],
    ["ang. mom. J", [fmt(sys.angularMomentum(q, v))]],
  ];
  const dl = el("dl");
  for (const [k, vals] of rows) { const dd = el("dd"); dd.append(...vals); dl.append(el("dt", k), dd); }
  dl.append(el("dt", rotation !== undefined ? "|y(T) − R(θ)y(0)|" : "|y(T) − y(0)|"), closure);
  const links = el("p");
  for (const l of set.links ?? []) { const a = el("a", l.label); a.href = l.url; a.target = "_blank"; a.rel = "noopener"; links.append(a); }
  const about = el("details");
  about.append(el("summary", "about this data"), el("p", set.source), ...(set.notes !== undefined ? [el("p", set.notes)] : []));
  const body = el("div");
  body.append(...(links.childElementCount > 0 ? [links] : []), dl, ...(ic.notes !== undefined ? [el("p", ic.notes)] : []), about);
  const title = el("h2", set.title), toggle = el("button", "", "toggle");
  const show = () => {
    body.hidden = title.hidden = !infoOpen;
    info.classList.toggle("open", infoOpen);
    toggle.textContent = infoOpen ? "−" : "info";
    toggle.setAttribute("aria-label", infoOpen ? "Hide details" : "Show details");
    toggle.setAttribute("aria-expanded", String(infoOpen));
  };
  toggle.addEventListener("click", () => { infoOpen = !infoOpen; show(); });
  show();
  const head = el("div", "", "head");
  head.append(title, toggle);
  info.replaceChildren(head, body);

  const onPeriod = (c: number) => { closure.textContent = c.toExponential(1); if (showSyzygies) { word += " | "; showWord(); } };
  word = "";
  showWord();
  live.start(masses, y0, framing(sys, y0, T, theta, frame), period !== undefined
    ? { period, ...(rotation !== undefined ? { rotation } : {}), frame: frame === "rotating" ? "rotating" : "inertial", onPeriod }
    : undefined);

  const url = new URL(location.href);
  url.searchParams.set("set", set.id);
  url.searchParams.set("k", String(e.k));
  if (rotatingBox.checked) url.searchParams.set("rotating", "1"); else url.searchParams.delete("rotating");
  history.replaceState(null, "", url);
}

const current = () => inPaper().find((e) => String(e.k) === orbitSelect.value)!;
typeSelect.addEventListener("change", () => { fillPapers(); fillOrbits(); start(current()); });
paperSelect.addEventListener("change", () => { fillOrbits(); start(current()); });
orbitSelect.addEventListener("change", () => start(current()));
rotatingBox.addEventListener("change", () => start(current()));
sphereToggle.addEventListener("click", () => {
  sphereOpen = !sphereOpen;
  showSphere();
  const url = new URL(location.href);
  if (sphereOpen) url.searchParams.set("sphere", "1"); else url.searchParams.delete("sphere");
  history.replaceState(null, "", url);
});
const step = (d: number) => {
  const i = orbitSelect.selectedIndex + d;
  if (i < 0 || i >= orbitSelect.options.length) return;
  orbitSelect.selectedIndex = i;
  start(current());
};
document.getElementById("prev")!.addEventListener("click", () => step(-1));
document.getElementById("next")!.addEventListener("click", () => step(1));

// Initial choice: from the URL, else the figure-eight.
const initial = entries.find((e) => e.set.id === (params.get("set") ?? "figure-eight") && e.k === Number(params.get("k") ?? 0)) ?? entries[0]!;
typeSelect.value = initial.type;
fillPapers();
paperSelect.value = initial.set.id;
fillOrbits();
orbitSelect.value = String(initial.k);
start(initial);
