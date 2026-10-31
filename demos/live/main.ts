// Live three-body demo: an orbit gallery plus the Šuvakov–Dmitrašinović
// initial-condition plane. Core integrates; viz draws; this file wires them.

import {
  brakeState, Dop853, nBodySystem, sampleAt, suvakovEnergy, suvakovState, threeBodyOrbits, ThreeBodyShape,
  type SampleStatus, type Vec3,
} from "../../src/core/index.ts";
import { IcPlane } from "../../src/viz/ic-plane.ts";
import { OrbitView, type Bounds } from "../../src/viz/orbit-view.ts";
import { ShapeSphereView, type Marker } from "../../src/viz/shape-sphere-view.ts";
import { currentTheme, onThemeChange } from "../../src/viz/theme.ts";

// --- physics -----------------------------------------------------------------------

const system = nBodySystem({ masses: [1, 1, 1] });
const ode = system.odeSystem();
const shapes = new ThreeBodyShape([1, 1, 1]);
const BRAKE_ENERGY = -1;
const energyOf = (y: Float64Array) => system.energy(y.subarray(0, 6), y.subarray(6, 12));

interface Launch {
  readonly name: string;
  readonly y0: Float64Array;
  readonly period: number | null;   // null: unknown (picked from the plane)
  readonly source: string;
  readonly plane?: { vx: number; vy: number };
  readonly brakeShape?: Vec3;
  readonly catalogueId?: string;
}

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
  plane.setCurrent(l.plane?.vx ?? null, l.plane?.vy);
  ui.source.textContent = l.source;
  ui.overlay.hidden = true;
  ui.loop.disabled = l.period === null;
  ui.select.value = l.catalogueId ?? "custom";
}

function fromCatalogue(id: string): Launch {
  const o = threeBodyOrbits.find((x) => x.id === id)!;
  return {
    name: o.name, y0: Float64Array.from([...o.q0, ...o.v0]), period: o.period, source: `Period ${o.period.toFixed(4)}. ${o.source}`,
    ...(o.plane ? { plane: { ...o.plane } } : {}), catalogueId: o.id,
  };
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
  const { q0, v0 } = suvakovState(vx, vy), E = suvakovEnergy(vx, vy);
  return {
    name: "custom", y0: Float64Array.from([...q0, ...v0]), period: null, plane: { vx, vy },
    source: `vx = ${vx.toFixed(4)}, vy = ${vy.toFixed(4)}, E = ${E.toFixed(4)}${E >= 0 ? " (unbound: expect escape)" : ""}`,
  };
}

// --- animation -------------------------------------------------------------------------

let lastFrame: number | null = null, lastReadout = 0;

function frame(now: number): void {
  // Clock starts at the first frame's own timestamp (it can precede performance.now() at load).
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

// --- controls ----------------------------------------------------------------------------

// Label placement for points that would otherwise collide.
const LABEL_AT: Record<string, "left" | "above"> = { "dragonfly": "above", "moth-3": "left", "goggles": "above" };

const plane = new IcPlane(ui.plane, {
  points: threeBodyOrbits.filter((o) => o.plane).map((o) => ({
    id: o.id, label: o.name.replace(" (Šuvakov plane)", ""), vx: o.plane!.vx, vy: o.plane!.vy,
    ...(LABEL_AT[o.id] ? { labelAt: LABEL_AT[o.id]! } : {}),
  })),
  energy: suvakovEnergy,
  boundRadius: Math.sqrt(5 / 6),
  onPick: (vx, vy, id) => start(id !== undefined ? fromCatalogue(id) : fromPlane(vx, vy)),
});

for (const o of threeBodyOrbits) ui.select.add(new Option(o.name, o.id));
ui.select.add(new Option("custom (plane or sphere)", "custom"));
ui.select.addEventListener("change", () => { if (ui.select.value !== "custom") start(fromCatalogue(ui.select.value)); });

ui.play.addEventListener("click", () => { playing = !playing; ui.play.textContent = playing ? "Pause" : "Play"; });
ui.restart.addEventListener("click", () => start(launch));
ui.tol.addEventListener("change", () => start(launch));
const showSpeed = () => { ui.speedValue.textContent = `${speed().toPrecision(2)} time units / s`; };
ui.speed.addEventListener("input", showSpeed);
showSpeed();

onThemeChange((t) => { theme = t; view.applyTheme(t); plane.applyTheme(t); sphere.applyTheme(t); });

// URL parameters, e.g. ?orbit=moth-1&speed=10&tol=1e-9, ?vx=0.3&vy=0.5, or ?s=0.3,0.2,0.9 (brake orbit).
const params = new URLSearchParams(location.search);
if (params.has("speed")) { ui.speed.value = String(Math.log10(Number(params.get("speed")))); showSpeed(); }
if (params.has("tol")) ui.tol.value = params.get("tol")!;
const vxParam = params.get("vx"), vyParam = params.get("vy"), orbitParam = params.get("orbit"), sParam = params.get("s");
if (sParam !== null) {
  const [a, b, c] = sParam.split(",").map(Number) as [number, number, number], n = Math.hypot(a, b, c);
  start(fromShape([a / n, b / n, c / n]));
} else if (vxParam !== null && vyParam !== null) start(fromPlane(Number(vxParam), Number(vyParam)));
else start(fromCatalogue(threeBodyOrbits.some((o) => o.id === orbitParam) ? orbitParam! : "figure-eight"));
requestAnimationFrame(frame);
