// Regularization, live, in six modes.
//
// Two bodies: unit masses whose relative position q = q2 − q1 solves Kepler with
// μ = 2, on the energy level h = −μ/(2a), a = 1. The slider sets the angular
// momentum ℓ = q × q̇ (per unit reduced mass) as a fraction of the circular
// orbit's √(μa); each orbit starts at apocenter on the positive x-axis. At ℓ = 0
// the bodies start at rest, collide, and bounce, while z just passes through 0.
//
// Three bodies: bodies 1, 2 start at rest at (∓1/2, 0), body 3 at rest wherever
// you click. LeviCivitaPair regularizes the pair 1–2 only: z = √(q2 − q1), on
// the total energy E. The pair's Kepler energy h, computed from E, is changed
// by body 3's tidal pull F. The chart shows h(t): nearly flat while body 3 is far (a perturbed
// Kepler orbit), swinging when it comes close. Collisions of 1 and 2 are
// regular; collisions with body 3 still stop the integration.
//
// Switching: the same start, integrated by RegularizedStepper in physical time
// (via LiveOrbit). It is in Cartesian coordinates while the bodies are apart and
// switches to Levi-Civita coordinates for a pair i–j while ρ = r_ij / min(r_ik,
// r_jk) < 0.1, back above 0.2 (src/regularize/switching.ts). Shown: the chart
// being drawn (badge), the regularized pair (a line joins it), the integrator's
// steps as dots, dark where taken in Levi-Civita coordinates, a log of switches,
// the z-plane of the regularized pair (empty while Cartesian), and ρ(t) of the
// closest pair against the two thresholds. Every collision of a pair is regular;
// a triple encounter still stops it.
//
// Regularized vs plain: the same start integrated side by side by plain DOP853
// and by RegularizedStepper on one clock, with their position difference below
// (compare.ts).
//
// Global (Lemaître): the same start in LemaitreThreeBody, which regularizes all
// three binary collisions at once and is integrated in its coordinates the
// whole time (docs/plans/pullback-regularization.md). Right: Lemaître's cover,
// the sphere of [x1 : x2] (top), mapping 4:1 onto the shape sphere (bottom),
// branched at the octahedron's six vertices over the three binary-collision
// points. The chart shows τ = dt/ds, which dips at every close approach.
//
// Plain vs binary vs global: the same start in all three integrators side by
// side, with their pairwise differences below.
//
// The pair modes: the z-plane shows ±z (body 2's color) and ±iz (body 1's). About the
// pair's center of mass, body 2 is (m1/μ)(±z)² and body 1 is (m2/μ)(±iz)²:
// z ↦ −z is the other root of the same configuration, z ↦ iz swaps the bodies.
// DOP853 integrates in fictitious time s (dt = |q2 − q1| ds). Trail samples are
// evenly spaced in s, so they bunch up in t at close approaches by themselves.
// Optional URL parameters: ?mode=2|3|switch|compare|lemaitre|compare3&l=<fraction 0..1>&x3=…&y3=…&clock=t|s&speed=<multiplier>

import "../../viz/viz.css";
import "../../viz/page.css";
import {
  Dop853, fromLeviCivita, LemaitreThreeBody, LeviCivitaPair, NBodySystem, pairRatio, PhysicalTimeStepper, RegularizedKepler,
  RegularizedStepper, ThreeBodyShape, toLeviCivita, type OdeSystem, type Pair,
} from "../../src/index.ts";
import { LineChart } from "../../viz/line-chart.ts";
import { LiveOrbit } from "../../viz/live-orbit.ts";
import { OrbitView, type Bounds } from "../../viz/orbit-view.ts";
import { ShapeSphereView, shapeMarkers, type Marker } from "../../viz/shape-sphere-view.ts";
import { currentTheme, onThemeChange } from "../../viz/theme.ts";
import { Comparison, type Integrator } from "./compare.ts";

const TOLERANCE = 1e-12;
const TRAIL = 3000; // samples kept per body
const square = (h: number): Bounds => ({ xmin: -h, xmax: h, ymin: -h, ymax: h });

const params = new URLSearchParams(location.search);
const speed = Number(params.get("speed") ?? 1); // time units (t or s) per second
const $ = (id: string) => document.getElementById(id)!;

const theme = currentTheme();
const qView = new OrbitView($("q"), theme, { trailLength: TRAIL });
const zView = new OrbitView($("z"), theme, { trailLength: TRAIL });

// The integrators the comparison modes put side by side.
const PLAIN: Integrator = { name: "plain DOP853", create: (sys, tol) => new Dop853(sys, { rtol: tol, atol: tol }) };
const BINARY: Integrator = { name: "binary", create: (sys, tol) => new RegularizedStepper(sys, { rtol: tol, atol: tol }) };
const GLOBAL: Integrator = {
  name: "global",
  create: (sys, tol) => new PhysicalTimeStepper(sys, (energy) => new LemaitreThreeBody({ masses: [...sys.masses], energy }), { rtol: tol, atol: tol }),
};
const pane = (id: string) => ({ view: $(id), label: $(`${id}-label`) });
const comparison = new Comparison([pane("cmp-plain"), pane("cmp-reg")], $("diff-chart"), theme, {
  masses: [1, 1, 1], tolerance: TOLERANCE, integrators: [PLAIN, BINARY],
  differences: [{ a: 0, b: 1 }], yLabel: "|q_regularized − q_plain| (max over coordinates)",
});
const comparison3 = new Comparison([pane("cmp3-a"), pane("cmp3-b"), pane("cmp3-c")], $("diff3-chart"), theme, {
  masses: [1, 1, 1], tolerance: TOLERANCE, integrators: [PLAIN, BINARY, GLOBAL],
  differences: [
    { a: 0, b: 1, label: "plain vs binary", color: "var(--series-4)" },
    { a: 0, b: 2, label: "plain vs global", color: "var(--series-5)" },
    { a: 1, b: 2, label: "binary vs global", color: "var(--series-7)" },
  ],
  yLabel: "max |q_a − q_b| between two of the runs",
});

// The global mode: Lemaître's cover (the sphere of [x1 : x2]) over the shape sphere.
const EQUAL = [1, 1, 1], shapeOf = new ThreeBodyShape(EQUAL);
// The octahedron's vertices, over the binary collisions: ζ = x1/x2 = 0, ∞ (bodies 1, 2), ±1 (2, 3), ±i (1, 3).
const OCTAHEDRON: Marker[] = [
  { label: "B12", s: [0, 0, -1], kind: "collision" }, { label: "B12", s: [0, 0, 1], kind: "collision" },
  { label: "B23", s: [1, 0, 0], kind: "collision" }, { label: "B23", s: [-1, 0, 0], kind: "collision" },
  { label: "B13", s: [0, 1, 0], kind: "collision" }, { label: "B13", s: [0, -1, 0], kind: "collision" },
];
const coverView = new ShapeSphereView($("cover-sphere"), theme, { markers: OCTAHEDRON });
const shapeView = new ShapeSphereView($("shape-sphere"), theme, { markers: shapeMarkers(shapeOf) });
const tauChart = new LineChart($("tau-chart"), { scale: "log", xLabel: "t", yLabel: "τ = dt/ds (≤ 1/27, equilateral; 0 at a binary collision)", minXSpan: 10 });
onThemeChange((t) => {
  for (const v of [qView, zView, comparison, comparison3, coverView, shapeView]) v.applyTheme(t);
});
const Z_SIZES = [1, 0.35, 1, 0.35]; // z, −z, iz, −iz: the minus copies smaller
const Z_CAPTION = "z-plane of the pair 1–2: about the pair's center of mass, body 2 = (m₁/μ)(±z)², body 1 = (m₂/μ)(±iz)²";
const chart = new LineChart($("chart"), { scale: "linear", xLabel: "t", yLabel: "pair energy h", minXSpan: 10 });

/** Push ±z, ±iz to the z-plane. */
const zs = new Float64Array(8);
function drawZ(x: number, y: number): void {
  zs[0] = x; zs[1] = y; //    z
  zs[2] = -x; zs[3] = -y; //  −z
  zs[4] = -y; zs[5] = x; //   iz
  zs[6] = y; zs[7] = -x; //   −iz
  zView.push(zs);
}

/** One mode's run: a system integrated in s, where t is in its state, and how to draw a sample. */
interface Run {
  readonly system: OdeSystem;
  readonly w0: Float64Array;
  readonly masses: readonly number[];
  /** Index of t in the state. */
  readonly timeIndex: number;
  /** Spacing in s of the drawn samples. */
  readonly ds: number;
  /** The s-clock runs at this many units of s per clock unit (default 1). */
  readonly sRate?: number;
  readonly qBounds: Bounds;
  readonly zBounds: Bounds;
  /** Push the sample w to the views. */
  draw(w: Float64Array): void;
  readout(w: Float64Array): string;
}

/** Two bodies, starting at apocenter with ℓ = fraction · ℓ_circle. */
function twoBodyRun(fraction: number): Run {
  const masses = [1, 1], mu = 2, a = 1, energy = -mu / (2 * a);
  const l = fraction * Math.sqrt(mu * a), e = Math.sqrt(Math.max(0, 1 - (l * l) / (mu * a))), r = a * (1 + e);
  const system = new RegularizedKepler({ mu, energy }), w0 = new Float64Array(5);
  toLeviCivita(Float64Array.of(r, 0), Float64Array.of(0, l / r), w0);
  // About the center of mass, body 1 is at −(m2/μ) q and body 2 at (m1/μ) q.
  const q = new Float64Array(2), v = new Float64Array(2), bodies = new Float64Array(4), c1 = -masses[1]! / mu, c2 = masses[0]! / mu;
  return {
    system, w0, masses, timeIndex: 4,
    ds: Math.PI / Math.sqrt(-energy / 2) / 1000, // 1000 samples per orbit: q's period in s is π/ω, ω = √(−h/2)
    qBounds: square(1.25), //                       bodies stay within ½ a(1 + e) ≤ 1
    zBounds: square(1.6), //                        |z| = √|q| ≤ √2
    draw(w) {
      fromLeviCivita(w, q, v);
      bodies[0] = c1 * q[0]!; bodies[1] = c1 * q[1]!;
      bodies[2] = c2 * q[0]!; bodies[3] = c2 * q[1]!;
      qView.push(bodies);
      drawZ(w[0]!, w[1]!);
    },
    readout(w) {
      return `e = ${e.toFixed(4)} · |q| = ${(w[0]! ** 2 + w[1]! ** 2).toExponential(2)}`
        + ` · energy-level drift 2|z′|² − h|z|² − μ = ${system.constraint(w).toExponential(1)}`;
    },
  };
}

/** Three unit masses at rest: bodies 1, 2 at (∓1/2, 0), body 3 at (x3, y3). */
function threeBodyRun(x3: number, y3: number): Run {
  const masses = [1, 1, 1], nbody = new NBodySystem({ masses });
  const y = Float64Array.of(-0.5, 0, 0.5, 0, x3, y3, 0, 0, 0, 0, 0, 0);
  // Integrate in the center-of-mass frame, draw in the frame of the click (the center of mass doesn't move).
  const com = new Float64Array(2);
  nbody.centerOfMass(y.subarray(0, 6), com);
  nbody.toCenterOfMassFrame(y, y);
  const system = new LeviCivitaPair({ masses, pair: [0, 1], energy: nbody.energy(y.subarray(0, 6), y.subarray(6)) });
  const w0 = new Float64Array(9), bodies = new Float64Array(6);
  system.fromCartesian(y, 0, w0);
  const distance = (i: number, j: number) => Math.hypot(y[2 * j]! - y[2 * i]!, y[2 * j + 1]! - y[2 * i + 1]!);
  return {
    system, w0, masses, timeIndex: 8,
    ds: 0.005, qBounds: square(2.5), zBounds: square(2),
    draw(w) {
      system.toCartesian(w, y);
      for (let k = 0; k < 3; k++) { bodies[2 * k] = y[2 * k]! + com[0]!; bodies[2 * k + 1] = y[2 * k + 1]! + com[1]!; }
      qView.push(bodies);
      drawZ(w[0]!, w[1]!);
      chart.push(w[8]!, system.pairEnergy(w));
    },
    readout(w) {
      system.toCartesian(w, y);
      return `h = ${system.pairEnergy(w).toFixed(3)} · tidal ratio |F|/(μ/r₁₂²) = ${system.tidalRatio(w).toExponential(1)}`
        + ` · r₁₂ ${distance(0, 1).toExponential(1)}, r₁₃ ${distance(0, 2).toExponential(1)}, r₂₃ ${distance(1, 2).toExponential(1)}`
        + ` · constraint drift 2|z′|² − h|z|² − μ = ${system.constraint(w).toExponential(1)}`;
    },
  };
}

/**
 * The global regularization from the clicked start: bodies 1, 2 at rest at
 * (∓1/2, 0), body 3 at rest at (x3, y3), unit masses.
 */
function lemaitreRun(x3: number, y3: number): Run {
  const nbody = new NBodySystem({ masses: EQUAL }), y = Float64Array.of(-0.5, 0, 0.5, 0, x3, y3, 0, 0, 0, 0, 0, 0);
  // Integrate in the center-of-mass frame, draw in the frame of the click (the center of mass doesn't move).
  const com = new Float64Array(2);
  nbody.centerOfMass(y.subarray(0, 6), com);
  nbody.toCenterOfMassFrame(y, y);
  const system = new LemaitreThreeBody({ masses: EQUAL, energy: nbody.energy(y.subarray(0, 6), y.subarray(6)) });
  const w0 = new Float64Array(9), bodies = new Float64Array(6), up = new Float64Array(3), down = new Float64Array(3);
  system.fromCartesian(y, 0, w0);
  coverView.clear();
  shapeView.clear();
  tauChart.clear();
  const distance = (i: number, j: number) => Math.hypot(y[2 * j]! - y[2 * i]!, y[2 * j + 1]! - y[2 * i + 1]!);
  return {
    system, w0, masses: EQUAL, timeIndex: 8,
    // dt = τ ds with τ ≤ 1/27: samples every 0.2 in s are ≤ 0.0074 apart in t, closer near collisions.
    ds: 0.2, sRate: 27, qBounds: square(2.5), zBounds: square(1),
    draw(w) {
      system.toCartesian(w, y);
      for (let k = 0; k < 3; k++) { bodies[2 * k] = y[2 * k]! + com[0]!; bodies[2 * k + 1] = y[2 * k + 1]! + com[1]!; }
      qView.push(bodies);
      // Upstairs: [x1 : x2] on the Riemann sphere (the Hopf map). Downstairs: the shape.
      const a = w[0]!, b = w[1]!, c = w[2]!, d = w[3]!, n = a * a + b * b + c * c + d * d;
      up[0] = (2 * (a * c + b * d)) / n; up[1] = (2 * (b * c - a * d)) / n; up[2] = (a * a + b * b - c * c - d * d) / n;
      coverView.push(up);
      shapeOf.shape(y, down);
      shapeView.push(down);
      tauChart.push(w[8]!, system.timeRate(w));
    },
    readout(w) {
      system.toCartesian(w, y);
      return `τ = ${system.timeRate(w).toExponential(2)} · r₁₂ ${distance(0, 1).toExponential(1)}, r₁₃ ${distance(0, 2).toExponential(1)}, r₂₃ ${distance(1, 2).toExponential(1)}`
        + ` · K = τ(H − h) = ${system.constraint(w).toExponential(1)}`;
    },
  };
}

// The player: integrate the current run in s, drawing samples up to the clock.
type Clock = "t" | "s";
let clock: Clock = params.get("clock") === "s" ? "s" : "t";
let run: Run, stepper: Dop853, w = new Float64Array(0), next = new Float64Array(0);
let s = 0; //                  fictitious time of the latest sample w
let now = 0; //                the playback clock, in t or s
let stopped: string | null = null;

function play(r: Run): void {
  run = r;
  stepper = new Dop853(r.system, { rtol: TOLERANCE, atol: TOLERANCE });
  stepper.reset(0, r.w0);
  w = Float64Array.from(r.w0);
  next = new Float64Array(w.length);
  s = 0;
  now = 0;
  stopped = null;
  qView.setBodyCount(r.masses.length, r.masses);
  qView.setBounds(r.qBounds);
  zView.setBounds(r.zBounds);
  zView.clearTrails();
  chart.clear();
  r.draw(w);
}

/** Advance the clock by dt, drawing every sample (spaced ds in s) up to it. */
function advance(dt: number): void {
  if (stopped !== null) return;
  now += dt;
  for (;;) {
    const sNext = s + run.ds;
    while (stepper.t < sNext) {
      const status = stepper.step();
      if (status !== "ok") { stopped = `Stopped at t = ${w[run.timeIndex]!.toFixed(4)} (${status}). `; return; }
    }
    stepper.interpolate(sNext, next);
    if ((clock === "s" ? sNext / (run.sRate ?? 1) : next[run.timeIndex]!) > now) return;
    w.set(next);
    s = sNext;
    run.draw(w);
  }
}

// Switching mode: LiveOrbit integrates with RegularizedStepper in physical time.
const PAIRS: readonly Pair[] = [[0, 1], [0, 2], [1, 2]];
const badge = $("chart-badge"), switchLog = $("switch-log"), zCaption = $("z-caption");
const rhoChart = new LineChart($("rho-chart"), {
  scale: "log", xLabel: "t", yLabel: "closest pair: ρ = r_ij / (distance to the third body)", minXSpan: 10,
  guides: [{ y: 0.1, label: "below: enter Levi-Civita (0.1)" }, { y: 0.2, label: "above: back to Cartesian (0.2)" }],
});
const live = new LiveOrbit($("q-live"), $("live-overlay"), {
  speed, tolerance: TOLERANCE, trailLength: TRAIL, showSteps: true, regularize: true, onChart: showChart, onSample: onLiveSample,
});
const liveNBody = new NBodySystem({ masses: [1, 1, 1] }), liveY = new Float64Array(12);
let livePair: Pair | null = null, liveT = 0, liveE0 = 0, liveRho = 0, liveSwitches = 0;
// The drawn [z, z′] of the regularized pair (to follow the root through the branch cut).
let zPrev: Float64Array | null = null;
const zw = new Float64Array(4), zq = new Float64Array(2), zv = new Float64Array(2);
const pairName = (p: Pair) => `bodies ${p[0] + 1}–${p[1] + 1}`;

/** A new chart is drawn from time t on: badge, log, and the z-plane of the new pair. */
function showChart(pair: Pair | null, t: number): void {
  livePair = pair;
  const name = pair === null ? "Cartesian" : `Levi-Civita, ${pairName(pair)}`;
  badge.textContent = name;
  badge.classList.toggle("lc", pair !== null);
  // q = q_j − q_i: about the pair's center of mass body j is a multiple of (±z)², body i of (±iz)².
  zView.setBodyCount(4, Z_SIZES, pair === null ? [2, 2, 2, 2] : [pair[1], pair[1], pair[0], pair[0]]);
  zPrev = null;
  zCaption.textContent = pair === null
    ? "z-plane: in Cartesian coordinates now; no pair is regularized"
    : `z-plane of ${pairName(pair)}: z = √(q${pair[1] + 1} − q${pair[0] + 1}); ±z square to body ${pair[1] + 1}, ±iz to body ${pair[0] + 1}`;
  if (t === 0) return;
  liveSwitches += 1;
  const li = document.createElement("li");
  li.textContent = `t = ${t.toFixed(3)} → ${name}`;
  switchLog.append(li);
  while (switchLog.children.length > 8) switchLog.firstElementChild!.remove();
}

/** Each drawn sample: ρ of the closest pair, and z of the regularized pair (if any). */
function onLiveSample(y: Float64Array, t: number): void {
  liveY.set(y);
  liveT = t;
  liveRho = Math.min(...PAIRS.map((p) => pairRatio(y, p)));
  rhoChart.push(t, liveRho);
  if (livePair === null) return;
  const [i, j] = livePair;
  zq[0] = y[2 * j]! - y[2 * i]!; zq[1] = y[2 * j + 1]! - y[2 * i + 1]!;
  zv[0] = y[6 + 2 * j]! - y[6 + 2 * i]!; zv[1] = y[6 + 2 * j + 1]! - y[6 + 2 * i + 1]!;
  toLeviCivita(zq, zv, zw);
  // toLeviCivita takes the principal root, which jumps across the negative axis,
  // and at a collision the true z passes straight through 0 (where the nearer
  // root would bounce back). z′ is smooth and nonzero there (|z′|² = μ/2), so keep
  // the root whose z′ continues the last one; if z′ is ~0 (pair at rest), the
  // root nearer the last z.
  if (zPrev !== null) {
    const moving = Math.hypot(zw[2]!, zw[3]!) > 1e-3 && Math.hypot(zPrev[2]!, zPrev[3]!) > 1e-3;
    const flip = moving ? zw[2]! * zPrev[2]! + zw[3]! * zPrev[3]! < 0 : zw[0]! * zPrev[0]! + zw[1]! * zPrev[1]! < 0;
    if (flip) for (let k = 0; k < 4; k++) zw[k] = -zw[k]!;
  }
  zPrev = Float64Array.from(zw);
  drawZ(zw[0]!, zw[1]!);
}

function startSwitching(): void {
  const y0 = clickedStart();
  liveE0 = liveNBody.energy(y0.subarray(0, 6), y0.subarray(6));
  liveY.set(y0);
  liveT = 0;
  liveSwitches = 0;
  switchLog.replaceChildren();
  rhoChart.clear();
  zView.setBounds(square(1)); // regularized: r_ij < 0.2 × (distance to the third), so |z| = √r_ij stays small
  live.start([1, 1, 1], y0, square(2.5)); // calls showChart for the starting chart
}

/** Bodies 1, 2 at rest at (∓1/2, 0), body 3 at rest at the clicked point (the switching and comparison modes). */
const clickedStart = () => Float64Array.of(-0.5, 0, 0.5, 0, body3.x, body3.y, 0, 0, 0, 0, 0, 0);

/** Pane captions of the comparison modes. */
const CAPTIONS = {
  plain: "plain DOP853 (Cartesian coordinates)",
  binary: "binary: Levi-Civita for a close pair, switching",
  global: "global: Lemaître, all pairs at once, no switching",
};

/** Place body 3 at a clicked point (not on top of body 1 or 2) and start again. */
function placeBody3(p: { x: number; y: number }): void {
  if (Math.min(Math.hypot(p.x + 0.5, p.y), Math.hypot(p.x - 0.5, p.y)) < 0.05) return;
  body3 = p;
  restart();
}
for (const [id, k] of [["cmp-plain", 0], ["cmp-reg", 1]] as const) {
  $(id).addEventListener("click", (e) => { if (mode === "compare") placeBody3(comparison.pointAt(e.clientX, e.clientY, k)); });
}
for (const [id, k] of [["cmp3-a", 0], ["cmp3-b", 1], ["cmp3-c", 2]] as const) {
  $(id).addEventListener("click", (e) => { if (mode === "compare3") placeBody3(comparison3.pointAt(e.clientX, e.clientY, k)); });
}

const stepsBox = $("steps") as HTMLInputElement;
stepsBox.addEventListener("change", () => live.setShowSteps(stepsBox.checked));
$("q-live").addEventListener("click", (e) => {
  if (mode === "switch") placeBody3(live.pointAt(e.clientX, e.clientY));
});

// Which parts of the page each mode shows (everything else in ALL_PARTS is hidden).
const SHOWN: Record<string, readonly string[]> = {
  "2": ["two-controls", "clock-control", "q", "z"],
  "3": ["three-controls", "clock-control", "q", "z", "chart"],
  switch: ["three-controls", "q-live", "z", "switch-controls", "switch-log", "rho-chart"],
  compare: ["three-controls", "cmp-plain", "cmp-plain-label", "cmp-reg", "cmp-reg-label", "diff-chart"],
  lemaitre: ["three-controls", "clock-control", "q", "covers", "tau-chart"],
  compare3: ["three-controls", "cmp3-a", "cmp3-a-label", "cmp3-b", "cmp3-b-label", "third", "diff3-chart"],
};
const ALL_PARTS = [...new Set(Object.values(SHOWN).flat())];

// Controls.
const modeSelect = $("mode") as HTMLSelectElement, clockSelect = $("clock") as HTMLSelectElement;
const ell = $("ell") as HTMLInputElement, ellValue = $("ell-value");
let mode = Object.keys(SHOWN).includes(params.get("mode") ?? "") ? params.get("mode")! : "2";
let body3 = { x: Number(params.get("x3") ?? 0), y: Number(params.get("y3") ?? 2) };

function setUrl(): void {
  const url = new URL(location.href);
  url.searchParams.set("mode", mode);
  url.searchParams.set("clock", clock);
  for (const k of ["l", "x3", "y3"]) url.searchParams.delete(k);
  if (mode === "2") url.searchParams.set("l", ell.value);
  else { url.searchParams.set("x3", body3.x.toFixed(4)); url.searchParams.set("y3", body3.y.toFixed(4)); }
  history.replaceState(null, "", url);
}

function restart(): void {
  const shown = SHOWN[mode]!;
  for (const id of ALL_PARTS) $(id).hidden = !shown.includes(id);
  for (const m of Object.keys(SHOWN)) document.body.classList.toggle(`mode-${m}`, m === mode);
  if (mode !== "switch") { live.stop(); $("live-overlay").hidden = true; }
  if (mode !== "compare") comparison.stop();
  if (mode !== "compare3") comparison3.stop();
  const comparing = mode === "compare" || mode === "compare3";
  $("q-caption").textContent = comparing ? CAPTIONS.plain : "physical plane";
  $("third-caption").textContent = CAPTIONS.global;
  if (mode === "switch") { startSwitching(); setUrl(); return; }
  if (comparing) {
    zCaption.textContent = CAPTIONS.binary;
    (mode === "compare" ? comparison : comparison3).start(clickedStart(), square(2.5));
    setUrl();
    return;
  }
  zView.setBodyCount(4, Z_SIZES, [1, 1, 0, 0]); // z, −z in body 2's color; iz, −iz in body 1's
  zCaption.textContent = mode === "lemaitre"
    ? "upstairs: Lemaître's cover, the sphere of [x₁ : x₂]; 4:1 onto the shape sphere, branched at the octahedron (the six B points)"
    : Z_CAPTION;
  if (mode === "lemaitre") play(lemaitreRun(body3.x, body3.y));
  else if (mode === "3") play(threeBodyRun(body3.x, body3.y));
  else {
    ellValue.textContent = `ℓ/ℓ○ = ${Number(ell.value).toFixed(3)}`;
    play(twoBodyRun(Number(ell.value)));
  }
  setUrl();
}

ell.value = params.get("l") ?? "0.3";
ell.addEventListener("input", restart);
modeSelect.value = mode;
modeSelect.addEventListener("change", () => { mode = modeSelect.value; restart(); });
clockSelect.value = clock;
clockSelect.addEventListener("change", () => {
  clock = clockSelect.value as Clock;
  now = clock === "s" ? s / (run.sRate ?? 1) : w[run.timeIndex]!; // keep going from the latest sample
  setUrl();
});
$("q").addEventListener("click", (e) => {
  if (mode === "3" || mode === "lemaitre") placeBody3(qView.pointAt(e.clientX, e.clientY));
});
restart();

// Animation.
const readout = $("readout");
let lastFrame: number | null = null;
function frame(time: number): void {
  const dt = lastFrame === null ? 0 : Math.min(Math.max(0, (time - lastFrame) / 1000), 0.1);
  lastFrame = time;
  if (mode === "compare" || mode === "compare3") {
    const c = mode === "compare" ? comparison : comparison3;
    c.advance(speed * dt);
    c.render();
    readout.textContent = c.readout();
  } else if (mode === "switch") {
    zView.render();
    rhoChart.render();
    readout.textContent = `t = ${liveT.toFixed(3)} · ${badge.textContent} · closest-pair ρ = ${liveRho.toExponential(2)} · ${liveSwitches} switches`
      + ` · energy drift ${(liveNBody.energy(liveY.subarray(0, 6), liveY.subarray(6)) - liveE0).toExponential(1)}`;
  } else {
    advance(speed * dt);
    qView.render();
    if (mode === "lemaitre") { coverView.render(); shapeView.render(); tauChart.render(); }
    else zView.render();
    if (mode === "3") chart.render();
    readout.textContent = `${stopped ?? ""}t = ${w[run.timeIndex]!.toFixed(3)} · s = ${s.toFixed(3)} · ${run.readout(w)}`;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
