// Integrator comparison: a free-fall orbit (equal masses, bodies at rest at
// (−1/2, 0), (1/2, 0), (x, y), scaled to energy E = −1 as in the free-fall
// example) integrated side by side by DOP853 (adaptive,
// 8th order) and RK4 (fixed step, 4th order) on one clock. Each trajectory is
// drawn as dots at the integrator's accepted steps, so their spacing shows; the
// chart shows max |q_RK4(t) − q_DOP853(t)| at every frame. Click (x, y) in the
// triangle to choose the start; the default is Li & Liao's periodic orbit F20,
// the equal-mass one whose closest approach is the least close. Even so, RK4
// needs about 3.5 million f-evaluations to stay within 2e-2 of DOP853 over its
// period; DOP853 at tolerance 1e-13 uses about 74,000 (measured 2026-10-31,
// unscaled). Scaled to E = −1, F20 is λ = 4.64 times larger and λ^{3/2} ≈ 10
// times slower (period 88), so that is h ≈ 1e-4 here.
// Playback is sped up by λ^{3/2}, so every start animates at its natural pace;
// "speed" multiplies that.
// Optional URL parameters: ?x=…&y=…&h=<RK4 step>&tol=<DOP853 tolerance>&speed=<multiplier>

import "../../viz/viz.css";
import "../../viz/page.css";
import {
  Dop853, freeFallStart, initialState, NBodySystem, Rk4, TraceState, traceTo,
  type InitialConditionSet, type SampleStatus, type Stepper,
} from "../../src/index.ts";
import { LineChart } from "../../viz/line-chart.ts";
import { stopMessage } from "../../viz/live-orbit.ts";
import { OrbitView } from "../../viz/orbit-view.ts";
import { RegionPicker } from "../../viz/region-picker.ts";
import { currentTheme, onThemeChange } from "../../viz/theme.ts";

const MASSES = [1, 1, 1];
const ENERGY = -1;
const VIEW_FACTOR = 2.5; // view half-width, in units of the start's largest distance from the center of mass (as in the free-fall example)
const system = new NBodySystem({ masses: MASSES });
const params = new URLSearchParams(location.search);
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// --- controls ---------------------------------------------------------------------------------

const hSelect = $<HTMLSelectElement>("h"), tolSelect = $<HTMLSelectElement>("tol"), speedSelect = $<HTMLSelectElement>("speed");
hSelect.value = params.get("h") ?? "0.001";
tolSelect.value = params.get("tol") ?? "1e-12";
speedSelect.value = params.get("speed") ?? "1";

// --- views: the two trajectories (dots at the steps) and the chart ------------------------------

const theme = currentTheme();
const views = { dop: new OrbitView($("dop"), theme, { trailLength: 1500 }), rk: new OrbitView($("rk"), theme, { trailLength: 1500 }) };
views.dop.setDotsVisible(true);
views.rk.setDotsVisible(true);
onThemeChange((t) => { views.dop.applyTheme(t); views.rk.applyTheme(t); });
const chart = new LineChart($("chart"), { scale: "log", xLabel: "t", yLabel: "|q_RK4 − q_DOP853|", minXSpan: 50 });

// --- the two runs -------------------------------------------------------------------------------

interface Run {
  readonly name: string;
  readonly stepper: Stepper;
  readonly trace: TraceState;
  readonly view: OrbitView;
  readonly label: HTMLElement;
  readonly setting: string;
  status: SampleStatus;
  // Accepted steps not yet reached by the drawn trail (the stepper runs ahead
  // of the frame time); each becomes a dot once the trail gets there.
  pending: { t: number; q: Float64Array }[];
}

let runs: Run[] = [];
let start = { x: 0, y: 0 };
let simT = 0, lastFrame: number | null = null;
const a = new Float64Array(12), b = new Float64Array(12);
let span = 1, timeScale = 1; // view width; λ^{3/2} of the current start

/** Start the free-fall orbit with the third body at (x, y), on both integrators. */
function launch(x: number, y: number): void {
  start = { x, y };
  const { y0, scale } = freeFallStart(system, x, y, ENERGY);
  let rMax = 0;
  for (let i = 0; i < 3; i++) rMax = Math.max(rMax, Math.hypot(y0[2 * i]!, y0[2 * i + 1]!));
  const R = VIEW_FACTOR * rMax, view = { xmin: -R, xmax: R, ymin: -R, ymax: R };
  span = 2 * R;
  timeScale = scale ** 1.5;
  const h = Number(hSelect.value), tol = Number(tolSelect.value);
  const dop = new Dop853(system, { rtol: tol, atol: tol }), rk = new Rk4(system);
  dop.reset(0, y0);
  rk.reset(0, y0, 1, h);
  runs = [
    { name: "DOP853", stepper: dop, view: views.dop, label: $("dop-label"), setting: `adaptive, tolerance ${tol}` },
    { name: "RK4", stepper: rk, view: views.rk, label: $("rk-label"), setting: `fixed step h = ${h}` },
  ].map((r) => {
    const trace = new TraceState(12);
    trace.begin(0, y0);
    r.view.setBodyCount(3, MASSES);
    r.view.setBounds(view);
    r.view.push(y0);
    r.view.pushDot(y0);
    return { ...r, trace, status: "ok" as SampleStatus, pending: [] };
  });
  simT = 0;
  chart.clear();
  picker.setCurrent(x, y);
  updateLabels();

  const url = new URL(location.href);
  for (const [k, v] of [["x", String(x)], ["y", String(y)], ["h", hSelect.value], ["tol", tolSelect.value], ["speed", speedSelect.value]]) {
    url.searchParams.set(k!, v!);
  }
  history.replaceState(null, "", url);
}

function updateLabels(): void {
  for (const r of runs) {
    const { accepted, rejected, evaluations } = r.stepper.stats;
    const failed = r.status === "ok" ? "" : ` · <span class="failed">${stopMessage(system, r.stepper.t, r.stepper.y, r.status)}</span>`;
    r.label.innerHTML = `<b>${r.name}</b> · ${r.setting}<br>${accepted} steps${rejected > 0 ? ` (+${rejected} rejected)` : ""} · ${evaluations} f-evaluations${failed}`;
  }
  $("time").textContent = `t = ${simT.toFixed(2)}`;
}

function frame(now: number): void {
  const dt = lastFrame === null ? 0 : Math.min(Math.max(0, (now - lastFrame) / 1000), 0.1);
  lastFrame = now;
  if (runs.length > 0 && runs.some((r) => r.status === "ok")) {
    const target = simT + Number(speedSelect.value) * timeScale * dt;
    for (const r of runs) {
      if (r.status !== "ok") continue;
      const emit = (t: number, y: Float64Array) => {
        while (r.pending.length > 0 && r.pending[0]!.t <= t) r.view.pushDot(r.pending.shift()!.q);
        r.view.push(y);
      };
      const onStep = () => r.pending.push({ t: r.stepper.t, q: r.stepper.y.slice(0, 6) });
      r.status = traceTo(r.stepper, target, r.trace, emit, { ds: 0.003 * span, dtMax: 0.05, positions: 6, onStep });
    }
    simT = target;
    // Both at the same time t: compare positions.
    const [dop, rk] = runs as [Run, Run];
    if (dop.status === "ok" && rk.status === "ok") {
      dop.stepper.interpolate(target, a);
      rk.stepper.interpolate(target, b);
      let d = 0;
      for (let k = 0; k < 6; k++) d = Math.max(d, Math.abs(a[k]! - b[k]!));
      chart.push(target, d);
    }
    updateLabels();
  }
  views.dop.render();
  views.rk.render();
  chart.render();
  requestAnimationFrame(frame);
}

// --- the triangle: x ≥ 0, y ≥ 0, (x + 1/2)² + y² ≤ 1 (as in the free-fall example) -------------

const inRegion = (x: number, y: number) => x >= 0 && y >= 0 && (x + 0.5) ** 2 + y * y <= 1;
const boundary: [number, number][] = [[0, 0], [0.5, 0]];
for (let k = 1; k <= 60; k++) {
  const t = (k / 60) * (Math.PI / 3);
  boundary.push([-0.5 + Math.cos(t), Math.sin(t)]);
}
// Li & Liao's equal-mass periodic free-fall orbits, as dots to click.
const files = import.meta.glob<InitialConditionSet>("../../data/ics/li-liao-2018-free-fall.json", { eager: true, import: "default" });
const table = Object.values(files)[0]!;
const points = table.orbits.filter((ic) => ic.masses?.every((m) => m === 1) ?? true).map((ic) => {
  const { y0 } = initialState(table, ic);
  return { label: ic.name.replace(/ \(.*\)$/, ""), x: y0[4]!, y: y0[5]! };
});
const picker = new RegionPicker($("picker"), {
  xRange: [-0.06, 0.62], yRange: [-0.06, 0.92], boundary, contains: inRegion, points, tick: 0.2,
  onPick: (x, y) => launch(x, y),
});

for (const el of [hSelect, tolSelect]) el.addEventListener("change", () => launch(start.x, start.y));
speedSelect.addEventListener("change", () => {
  const url = new URL(location.href);
  url.searchParams.set("speed", speedSelect.value);
  history.replaceState(null, "", url);
});
$("restart").addEventListener("click", () => launch(start.x, start.y));

// Start at the URL's point, or at F20 (see the top of this file).
const px = Number(params.get("x")), py = Number(params.get("y"));
if (params.has("x") && params.has("y") && inRegion(px, py)) launch(px, py);
else { const f20 = points.find((p) => p.label === "F20")!; launch(f20.x, f20.y); }
requestAnimationFrame(frame);
