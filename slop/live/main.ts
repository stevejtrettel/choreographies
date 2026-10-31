// Experimental live page: known periodic orbits (from data/ics/), the
// Šuvakov–Dmitrašinović initial-condition plane, and the shape sphere (click a
// shape to launch a brake orbit). Run with `npm run slop`.
// URL parameters: ?orbit=<set id>#<index>, ?vx=…&vy=…, ?s=a,b,c (brake orbit), &speed=…&tol=…

import "../../viz/viz.css";
import "./style.css";
import {
  brakeState, Dop853, initialState, nBodySystem, runLength, sampleAt, ThreeBodyShape,
  type InitialConditionSet, type SampleStatus, type Vec3,
} from "../../src/index.ts";
import { OrbitView, type Bounds } from "../../viz/orbit-view.ts";
import { RegionPicker } from "../../viz/region-picker.ts";
import { ShapeSphereView, type Marker } from "../../viz/shape-sphere-view.ts";
import { currentTheme, onThemeChange } from "../../viz/theme.ts";

// --- physics and data ---------------------------------------------------------------

const system = nBodySystem({ masses: [1, 1, 1] });
const ode = system.odeSystem();
const shapes = new ThreeBodyShape([1, 1, 1]);
const BRAKE_ENERGY = -1;
const energyOf = (y: Float64Array) => system.energy(y.subarray(0, 6), y.subarray(6, 12));

interface Launch {
  readonly name: string;
  readonly y0: Float64Array;
  readonly period: number | null;   // null: unknown
  readonly source: string;
  readonly plane?: { vx: number; vy: number };
  readonly brakeShape?: Vec3;
  readonly key?: string;            // "<set id>#<index>" for orbits from the data files
}

const files = import.meta.glob<InitialConditionSet>("../../data/ics/{figure-eight,suvakov-li-liao}.json", { eager: true, import: "default" });
const known: Launch[] = Object.values(files).flatMap((set) => set.orbits.map((ic, k): Launch => {
  const { y0 } = initialState(set, ic);
  const period = runLength(ic).period ?? null;
  return {
    name: ic.name, y0, period, key: `${set.id}#${k}`,
    source: `${period !== null ? `Period ${period.toFixed(4)}. ` : ""}${set.source}`,
    ...(ic.kind === "suvakov" ? { plane: { vx: Number(ic.vx), vy: Number(ic.vy) } } : {}),
  };
}));

const SUB_DT = 0.01;   // simulation time between trail samples
const PREVIEW = 40;    // time units used to frame an orbit of unknown period

/** Integrate ahead (without drawing) to find a good view box. */
function framing(y0: Float64Array, period: number | null): Bounds {
  const stepper = new Dop853(ode, { rtol: 1e-9, atol: 1e-9 }), y = new Float64Array(12);
  stepper.reset(0, y0);
  let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
  let L = 3; // clip escaping bodies at ±L (but never smaller than twice the start)
  for (let k = 0; k < 6; k++) L = Math.max(L, 2 * Math.abs(y0[k]!));
  const T = period ?? PREVIEW, frames = 600;
  for (let f = 0; f <= frames; f++) {
    if (sampleAt(stepper, (f / frames) * T, y) !== "ok") break;
    for (let i = 0; i < 3; i++) {
      const x = Math.max(-L, Math.min(L, y[2 * i]!)), yy = Math.max(-L, Math.min(L, y[2 * i + 1]!));
      xmin = Math.min(xmin, x); xmax = Math.max(xmax, x); ymin = Math.min(ymin, yy); ymax = Math.max(ymax, yy);
    }
  }
  const pad = 0.08 * Math.max(xmax - xmin, ymax - ymin, 1);
  return { xmin: xmin - pad, xmax: xmax + pad, ymin: ymin - pad, ymax: ymax + pad };
}

// --- state ---------------------------------------------------------------------------

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const ui = {
  orbit: $<HTMLDivElement>("orbit"), overlay: $<HTMLDivElement>("overlay"),
  select: $<HTMLSelectElement>("orbit-select"), source: $<HTMLParagraphElement>("orbit-source"),
  play: $<HTMLButtonElement>("play"), restart: $<HTMLButtonElement>("restart"),
  speed: $<HTMLInputElement>("speed"), speedValue: $<HTMLSpanElement>("speed-value"),
  tol: $<HTMLSelectElement>("tol"), loop: $<HTMLInputElement>("loop"),
  readout: $<HTMLDListElement>("readout"), plane: $<HTMLDivElement>("plane"),
};

let theme = currentTheme();
const view = new OrbitView(ui.orbit, theme);
view.setBodyCount(3);

let launch: Launch;
let stepper: Dop853;
let simT = 0, H0 = 0, playing = true, status: SampleStatus = "ok";
let closure: number | null = null;   // max |y(T) − y(0)| after the last full period
let currentEnergyError = 0;
const y = new Float64Array(12);

const speed = () => 10 ** Number(ui.speed.value);
const tolerance = () => Number(ui.tol.value);

function start(l: Launch): void {
  launch = l;
  stepper = new Dop853(ode, { rtol: tolerance(), atol: tolerance() });
  stepper.reset(0, l.y0);
  simT = 0;
  status = "ok";
  closure = null;
  H0 = energyOf(l.y0);
  y.set(l.y0);
  view.clearTrails();
  view.setBounds(framing(l.y0, l.period));
  view.push(y);
  sphere.clear();
  sphere.setPicked(l.brakeShape ?? null);
  pushShape();
  if (l.plane) plane.setCurrent(l.plane.vx, l.plane.vy);
  ui.source.textContent = l.source;
  ui.overlay.hidden = true;
  ui.loop.disabled = l.period === null;
  ui.select.value = l.key ?? "custom";
}

function fromShape(s: Vec3): Launch {
  const y0 = new Float64Array(12);
  brakeState(system, shapes, s, BRAKE_ENERGY, y0);
  return {
    name: "brake orbit", y0, period: null, brakeShape: s,
    source: `Brake orbit: starts at rest with shape s = (${s.map((x) => x.toFixed(3)).join(", ")}), E = ${BRAKE_ENERGY}.`,
  };
}

function fromPlane(vx: number, vy: number): Launch {
  const E = -2.5 + 3 * (vx * vx + vy * vy);
  return {
    name: "custom", y0: Float64Array.of(-1, 0, 1, 0, 0, 0, vx, vy, vx, vy, -2 * vx, -2 * vy), period: null, plane: { vx, vy },
    source: `vx = ${vx.toFixed(4)}, vy = ${vy.toFixed(4)}, E = ${E.toFixed(4)}${E >= 0 ? " (unbound: expect escape)" : ""}`,
  };
}

// --- animation -------------------------------------------------------------------------

let lastFrame: number | null = null, lastReadout = 0;

function frame(now: number): void {
  // The clock starts at the first frame's own timestamp.
  const dt = lastFrame === null ? 0 : Math.min(Math.max(0, (now - lastFrame) / 1000), 0.1);
  lastFrame = now;
  if (playing && status === "ok") {
    const target = simT + speed() * dt;
    while (simT < target && status === "ok") {
      let next = Math.min(target, simT + SUB_DT);
      const T = launch.period;
      if (ui.loop.checked && T !== null && next >= T) {
        // Finish the period exactly, record how well it closed, and start over.
        status = sampleAt(stepper, T, y);
        if (status !== "ok") break;
        let e = 0;
        for (let k = 0; k < 12; k++) e = Math.max(e, Math.abs(y[k]! - launch.y0[k]!));
        closure = e;
        view.push(y);
        pushShape();
        stepper.reset(0, launch.y0);
        simT -= T;
        next -= T;
        continue;
      }
      status = sampleAt(stepper, next, y);
      simT = next;
      view.push(y);
      pushShape();
    }
    if (status !== "ok") {
      ui.overlay.hidden = false;
      ui.overlay.textContent = `Integration stopped at t = ${stepper.t.toFixed(4)}: ${status === "stepTooSmall" ? "step size collapsed (near-collision?)" : status}.`;
    }
    currentEnergyError = Math.abs(energyOf(y) - H0) / Math.abs(H0);
  }
  view.render();
  sphere.render();
  if (now - lastReadout > 120) { updateReadout(); lastReadout = now; }
  requestAnimationFrame(frame);
}

function updateReadout(): void {
  const s = stepper.stats;
  const rows: [string, string][] = [
    ["orbit", launch.name],
    ["t", `${simT.toFixed(3)}${launch.period !== null ? ` / ${launch.period.toFixed(3)}` : ""}`],
    ["steps", `${s.accepted} accepted, ${s.rejected} rejected`],
    ["rhs evaluations", String(s.evaluations)],
    ["energy error", currentEnergyError.toExponential(2) + " (relative)"],
    ["closure", closure === null ? "—" : `${closure.toExponential(2)} after one period`],
    ["status", status],
  ];
  ui.readout.replaceChildren(...rows.flatMap(([k, v]) => {
    const dt = document.createElement("dt"), dd = document.createElement("dd");
    dt.textContent = k; dd.textContent = v;
    return [dt, dd];
  }));
}

// --- shape sphere --------------------------------------------------------------------------

const shapeNow: Vec3 = [0, 0, 0];
function pushShape(): void {
  shapes.shape(y.subarray(0, 6), shapeNow);
  sphere.push(shapeNow);
}

const special = shapes.specialPoints();
const markers: Marker[] = [
  ...special.collisions.map((c) => ({ label: `B${c.pair[0]}${c.pair[1]}`, s: c.s, kind: "collision" as const })),
  ...special.euler.map((e) => ({ label: `E${e.middle}`, s: e.s, kind: "euler" as const })),
  ...special.lagrange.map((l) => ({ label: l.orientation > 0 ? "L+" : "L−", s: l.s, kind: "lagrange" as const })),
];
const sphere = new ShapeSphereView($<HTMLDivElement>("sphere"), theme, {
  field: (s) => shapes.shapePotential(s),
  fieldLabel: "Û",
  markers,
  onPick: (s) => start(fromShape(s)),
});

// --- initial-condition plane: bound region vx² + vy² < 5/6 ---------------------------------

const R_BOUND = Math.sqrt(5 / 6);
const boundary: [number, number][] = [[0, 0]];
for (let k = 0; k <= 60; k++) { const a = (k / 60) * (Math.PI / 2); boundary.push([R_BOUND * Math.cos(a), R_BOUND * Math.sin(a)]); }
const plane = new RegionPicker(ui.plane, {
  xRange: [-0.04, 1], yRange: [-0.04, 1], boundary, tick: 0.2,
  contains: (vx, vy) => vx >= 0 && vy >= 0 && vx * vx + vy * vy < 5 / 6,
  points: known.filter((l) => l.plane).map((l) => ({ label: l.name, x: l.plane!.vx, y: l.plane!.vy })),
  onPick: (vx, vy, point) => {
    const match = point ? known.find((l) => l.plane && l.plane.vx === point.x && l.plane.vy === point.y) : undefined;
    start(match ?? fromPlane(vx, vy));
  },
});

// --- controls ----------------------------------------------------------------------------

for (const l of known) ui.select.add(new Option(l.name, l.key!));
ui.select.add(new Option("custom (plane or sphere)", "custom"));
ui.select.addEventListener("change", () => {
  const l = known.find((x) => x.key === ui.select.value);
  if (l) start(l);
});

ui.play.addEventListener("click", () => { playing = !playing; ui.play.textContent = playing ? "Pause" : "Play"; });
ui.restart.addEventListener("click", () => start(launch));
ui.tol.addEventListener("change", () => start(launch));
const showSpeed = () => { ui.speedValue.textContent = `${speed().toPrecision(2)} time units / s`; };
ui.speed.addEventListener("input", showSpeed);
showSpeed();

onThemeChange((t) => { theme = t; view.applyTheme(t); sphere.applyTheme(t); });

const params = new URLSearchParams(location.search);
if (params.has("speed")) { ui.speed.value = String(Math.log10(Number(params.get("speed")))); showSpeed(); }
if (params.has("tol")) ui.tol.value = params.get("tol")!;
const vxParam = params.get("vx"), vyParam = params.get("vy"), sParam = params.get("s");
if (sParam !== null) {
  const [a, b, c] = sParam.split(",").map(Number) as [number, number, number], n = Math.hypot(a, b, c);
  start(fromShape([a / n, b / n, c / n]));
} else if (vxParam !== null && vyParam !== null) start(fromPlane(Number(vxParam), Number(vyParam)));
else start(known.find((l) => l.key === params.get("orbit")) ?? known.find((l) => l.name === "Figure-eight") ?? known[0]!);
requestAnimationFrame(frame);
